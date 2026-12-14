import { chromium, type Browser, type BrowserContext, type CDPSession, type Page } from "playwright-core";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { HabitatManager, HabitatProcess } from "./habitat";

export interface BrowserSnapshot {
  url: string;
  title: string;
  status: number | null;
  aria: string;
  text: string;
  truncated: boolean;
}

export interface BrowserScreenshot {
  path: string;
  bytes: number;
  url: string;
  title: string;
}

export interface HabitatBrowserOptions {
  manager: HabitatManager;
  habitatId: string;
  maxAriaChars?: number;
  maxTextChars?: number;
  navigationTimeoutMs?: number;
}

const READ_ONLY_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * The browser runs inside the habitat network namespace. Chromium's debugging
 * socket is reachable only from the habitat's own host veth or the gateway;
 * other habitats are blocked by the namespace firewall. Playwright connects
 * over CDP from the host and enforces a read-only request policy before any
 * page navigation.
 */
export class HabitatBrowser {
  readonly manager: HabitatManager;
  readonly habitatId: string;
  private readonly maxAriaChars: number;
  private readonly maxTextChars: number;
  private readonly navigationTimeoutMs: number;
  private process?: HabitatProcess;
  private browser?: Browser;
  private context?: BrowserContext;
  private cdp?: CDPSession;
  private page?: Page;
  private readonly screenshotDir: string;
  private readonly cdpUrl: string;

  constructor(options: HabitatBrowserOptions) {
    this.manager = options.manager;
    this.habitatId = options.habitatId;
    this.maxAriaChars = options.maxAriaChars ?? 24_000;
    this.maxTextChars = options.maxTextChars ?? 16_000;
    this.navigationTimeoutMs = options.navigationTimeoutMs ?? 30_000;
    const record = this.manager.get(this.habitatId);
    this.screenshotDir = resolve(record.workspace, "..", "evidence", "browser");
    this.cdpUrl = `http://${record.guestAddress}:${record.browserPort}`;
    mkdirSync(this.screenshotDir, { recursive: true });
  }

  get endpoint(): string {
    return this.cdpUrl;
  }

  get running(): boolean {
    return Boolean(this.process && this.browser);
  }

  private async waitForCdp(timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    let lastError = "";
    while (Date.now() < deadline) {
      try {
        const response = await fetch(`${this.cdpUrl}/json/version`, { signal: AbortSignal.timeout(2_000) });
        if (response.ok) return;
        lastError = `HTTP ${response.status}`;
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
      }
      await new Promise((resolvePromise) => setTimeout(resolvePromise, 500));
    }
    throw new Error(`Chromium CDP endpoint ${this.cdpUrl} did not become ready: ${lastError.slice(0, 200)}`);
  }

  async launch(): Promise<void> {
    if (this.browser) return;
    const record = this.manager.get(this.habitatId);
    if (record.status !== "ready") throw new Error(`Habitat ${this.habitatId} is not ready.`);
    const chromiumPort = record.browserPort + 1;
    const command = [
      "mkdir -p /workspace/.browser;",
      `${this.manager.chromiumPath}`,
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-sync",
      "--disable-default-apps",
      "--disable-extensions",
      "--disable-features=ServiceWorker",
      "--no-first-run",
      "--no-default-browser-check",
      "--metrics-recording-only",
      "--mute-audio",
      "--remote-debugging-address=127.0.0.1",
      `--remote-debugging-port=${chromiumPort}`,
      "'--remote-allow-origins=*'",
      "--user-data-dir=/workspace/.browser",
      `--proxy-server=http://${record.gatewayAddress}:3128`,
      "--window-size=1440,900",
      "about:blank",
      ">/workspace/.browser/chromium.log 2>&1 &",
      "CHROME_PID=$!;",
      `socat TCP-LISTEN:${record.browserPort},bind=${record.guestAddress},reuseaddr,fork TCP:127.0.0.1:${chromiumPort} >/workspace/.browser/socat.log 2>&1 &`,
      "SOCAT_PID=$!;",
      "trap 'kill $CHROME_PID $SOCAT_PID 2>/dev/null' EXIT;",
      "wait $CHROME_PID",
    ].join(" ");
    this.process = this.manager.startProcess(this.habitatId, command, { logName: "browser.log" });
    try {
      await this.waitForCdp(this.manager.limits.browserTimeoutMs);
      this.browser = await chromium.connectOverCDP(this.cdpUrl, { timeout: this.manager.limits.browserTimeoutMs });
      this.context = await this.browser.newContext({
        viewport: { width: 1440, height: 900 },
        acceptDownloads: false,
        javaScriptEnabled: true,
      });
      this.page = this.context.pages()[0] ?? await this.context.newPage();
      // Playwright's high-level routing path is unreliable with Chromium's
      // HTTPS proxy tunnel. CDP Fetch gives the same read-only enforcement at
      // the browser network layer without changing the proxy connection.
      this.cdp = await this.context.newCDPSession(this.page);
      await this.cdp.send("Network.enable");
      await this.cdp.send("Network.setBlockedURLs", { urls: ["ws://*", "wss://*"] });
      await this.cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Request" }] });
      this.cdp.on("Fetch.requestPaused", (event) => {
        const method = event.request.method.toUpperCase();
        const requestId = event.requestId;
        if (READ_ONLY_METHODS.has(method)) {
          this.cdp?.send("Fetch.continueRequest", { requestId }).catch(() => undefined);
        } else {
          this.cdp?.send("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" }).catch(() => undefined);
        }
      });
      await this.page.addInitScript(() => {
        if (navigator.serviceWorker) {
          Object.defineProperty(navigator, "serviceWorker", { configurable: false, value: undefined });
        }
      });
    } catch (error) {
      this.manager.killPid(this.process?.pid);
      this.process = undefined;
      throw error;
    }
  }

  private validateUrl(value: string): string {
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      throw new Error("Browser URL must be absolute.");
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("Browser URL must use http or https.");
    }
    return parsed.toString();
  }

  async open(url: string): Promise<BrowserSnapshot> {
    await this.launch();
    if (!this.page) throw new Error("Browser page is unavailable.");
    const target = this.validateUrl(url);
    const response = await this.page.goto(target, {
      waitUntil: "domcontentloaded",
      timeout: this.navigationTimeoutMs,
    });
    await this.page.waitForTimeout(250);
    return this.snapshot(response?.status() ?? null);
  }

  async snapshot(status: number | null = null): Promise<BrowserSnapshot> {
    if (!this.page) throw new Error("Browser page is unavailable. Call open() first.");
    const url = this.page.url();
    const title = await this.page.title().catch(() => "");
    const aria = await this.page.locator("body").ariaSnapshot({ timeout: 10_000 }).catch(() => "");
    const text = await this.page.locator("body").innerText({ timeout: 10_000 }).catch(() => "");
    const ariaTruncated = aria.length > this.maxAriaChars;
    const textTruncated = text.length > this.maxTextChars;
    return {
      url,
      title,
      status,
      aria: aria.slice(0, this.maxAriaChars),
      text: text.slice(0, this.maxTextChars),
      truncated: ariaTruncated || textTruncated,
    };
  }

  async screenshot(label = "page"): Promise<BrowserScreenshot> {
    if (!this.page) throw new Error("Browser page is unavailable. Call open() first.");
    const safeLabel = label.replace(/[^a-z0-9_-]+/gi, "-").slice(0, 60) || "page";
    const path = resolve(this.screenshotDir, `${Date.now()}-${safeLabel}.png`);
    await this.page.screenshot({ path, fullPage: false });
    const info = await this.page.evaluate(() => ({
      url: window.location.href,
      title: document.title,
    }));
    const bytes = (await import("node:fs")).statSync(path).size;
    return { path, bytes, url: info.url, title: info.title };
  }

  async close(): Promise<void> {
    const browser = this.browser;
    this.browser = undefined;
    this.context = undefined;
    this.page = undefined;
    if (browser) {
      await browser.close().catch(() => undefined);
    }
    if (this.process) {
      this.manager.killPid(this.process.pid);
      this.process = undefined;
    }
  }
}
