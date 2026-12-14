import { randomBytes } from "node:crypto";
import { signRequest } from "./auth";

export interface SrpConformanceOptions {
  baseUrl: string;
  secret: string;
  keyId: string;
  inhabitantId?: string;
  humanId?: string;
  /** Exercise presence and message writes. Disabled by default. */
  write?: boolean;
  timeoutMs?: number;
}

export interface SrpConformanceCheck {
  id: string;
  ok: boolean;
  status?: number;
  detail: string;
}

export interface SrpConformanceReport {
  format: "portzero.srp-conformance/1";
  version: "0.1.0";
  generatedAt: string;
  baseUrl: string;
  keyId: string;
  write: boolean;
  passed: number;
  failed: number;
  ok: boolean;
  checks: SrpConformanceCheck[];
}

interface SignedResponse {
  status: number;
  body: Record<string, unknown>;
}

function check(
  checks: SrpConformanceCheck[],
  id: string,
  ok: boolean,
  detail: string,
  status?: number,
): void {
  checks.push({ id, ok, detail, ...(status === undefined ? {} : { status }) });
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  if (!text) return {};
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" ? value as Record<string, unknown> : {};
  } catch {
    return { error: "response was not valid JSON" };
  }
}

async function signedRequest(
  baseUrl: string,
  secret: string,
  keyId: string,
  path: string,
  options: { method?: string; body?: Record<string, unknown>; timeoutMs?: number } = {},
): Promise<SignedResponse> {
  const method = options.method ?? (options.body ? "POST" : "GET");
  const payload = options.body ? JSON.stringify(options.body) : "";
  const timestamp = String(Math.floor(Date.now() / 1_000));
  const nonce = randomBytes(12).toString("hex");
  const headers = signRequest(secret, {
    keyId,
    timestamp,
    nonce,
    method,
    pathWithQuery: path,
    body: payload,
  });
  const response = await fetch(`${baseUrl.replace(/\/+$/, "")}${path}`, {
    method,
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "x-srp-key-id": headers.keyId,
      "x-srp-timestamp": headers.timestamp,
      "x-srp-nonce": headers.nonce,
      "x-srp-signature": headers.signature,
    },
    body: options.body ? payload : undefined,
    signal: AbortSignal.timeout(options.timeoutMs ?? 10_000),
  });
  return { status: response.status, body: await readJson(response) };
}

/**
 * A black-box contract test for the Codex-owned INFINITY adapter. It signs
 * every protected request itself and never imports the Port Zero bridge
 * server. Run it against a staging bridge before declaring an integration
 * compatible.
 */
export async function runSrpConformance(options: SrpConformanceOptions): Promise<SrpConformanceReport> {
  const baseUrl = options.baseUrl.replace(/\/+$/, "");
  const checks: SrpConformanceCheck[] = [];
  const timeoutMs = options.timeoutMs ?? 10_000;

  try {
    const health = await fetch(`${baseUrl}/healthz`, { signal: AbortSignal.timeout(timeoutMs) });
    const body = await readJson(health);
    check(
      checks,
      "bridge-health",
      health.status === 200 && body.ok !== false && body.format === "portzero.srp-bridge-health/1",
      "Unsigned bridge health endpoint returns the expected format and upstream status.",
      health.status,
    );
  } catch (error) {
    check(checks, "bridge-health", false, `Bridge health request failed: ${String(error).slice(0, 200)}`);
  }

  try {
    const capabilities = await signedRequest(baseUrl, options.secret, options.keyId, "/srp/v1/capabilities", { timeoutMs });
    check(
      checks,
      "signed-capabilities",
      capabilities.status === 200 && capabilities.body.protocol === "portzero.srp-bridge/1",
      "A fresh HMAC-signed capabilities request is accepted.",
      capabilities.status,
    );
  } catch (error) {
    check(checks, "signed-capabilities", false, `Signed capabilities request failed: ${String(error).slice(0, 200)}`);
  }

  try {
    const inhabitants = await signedRequest(baseUrl, options.secret, options.keyId, "/srp/v1/inhabitants", { timeoutMs });
    check(
      checks,
      "signed-inhabitants",
      inhabitants.status === 200 && Array.isArray(inhabitants.body.inhabitants),
      "A signed inhabitant discovery request returns an inhabitant array.",
      inhabitants.status,
    );
  } catch (error) {
    check(checks, "signed-inhabitants", false, `Signed inhabitants request failed: ${String(error).slice(0, 200)}`);
  }

  const humanId = options.humanId ?? `conformance-${randomBytes(4).toString("hex")}`;
  try {
    const digest = await signedRequest(
      baseUrl,
      options.secret,
      options.keyId,
      `/srp/v1/digest?humanId=${encodeURIComponent(humanId)}&afterEvent=0&afterMessage=0&limit=10`,
      { timeoutMs },
    );
    check(
      checks,
      "signed-digest",
      digest.status === 200 && digest.body.format === "portzero.srp-digest/1" && typeof digest.body.cursors === "object",
      "A signed digest returns the world, messages, events, and persistable cursors.",
      digest.status,
    );
  } catch (error) {
    check(checks, "signed-digest", false, `Signed digest request failed: ${String(error).slice(0, 200)}`);
  }

  if (options.write) {
    const inhabitantId = options.inhabitantId ?? "I-001";
    const suffix = randomBytes(4).toString("hex");
    try {
      const entered = await signedRequest(baseUrl, options.secret, options.keyId, "/srp/v1/presence", {
        method: "POST",
        body: {
          idempotencyKey: `conformance-presence-entered-${suffix}`,
          human: { id: humanId, name: "Conformance Tester" },
          state: "entered",
        },
        timeoutMs,
      });
      check(
        checks,
        "signed-presence-entered",
        entered.status === 201 && entered.body.ok === true,
        "A signed presence entry is accepted and recorded.",
        entered.status,
      );
    } catch (error) {
      check(checks, "signed-presence-entered", false, `Signed presence request failed: ${String(error).slice(0, 200)}`);
    }

    const messageBody = {
      idempotencyKey: `conformance-message-${suffix}`,
      human: { id: humanId, name: "Conformance Tester" },
      toInhabitantId: inhabitantId,
      subject: "SRP conformance",
      body: "This is a bounded integration test, not a claim of embodiment.",
    };
    try {
      const first = await signedRequest(baseUrl, options.secret, options.keyId, "/srp/v1/messages", {
        method: "POST",
        body: messageBody,
        timeoutMs,
      });
      const second = await signedRequest(baseUrl, options.secret, options.keyId, "/srp/v1/messages", {
        method: "POST",
        body: messageBody,
        timeoutMs,
      });
      check(
        checks,
        "signed-message-idempotency",
        first.status === 201 && second.status === 200 && second.body.replayed === true,
        "The first signed message creates a durable record; the retry returns the original without a second record.",
        second.status,
      );
    } catch (error) {
      check(checks, "signed-message-idempotency", false, `Signed message request failed: ${String(error).slice(0, 200)}`);
    }

    try {
      const left = await signedRequest(baseUrl, options.secret, options.keyId, "/srp/v1/presence", {
        method: "POST",
        body: {
          idempotencyKey: `conformance-presence-left-${suffix}`,
          human: { id: humanId, name: "Conformance Tester" },
          state: "left",
        },
        timeoutMs,
      });
      check(
        checks,
        "signed-presence-left",
        left.status === 201 && left.body.ok === true,
        "A signed presence exit is accepted; cursors remain durable for the return path.",
        left.status,
      );
    } catch (error) {
      check(checks, "signed-presence-left", false, `Signed presence exit failed: ${String(error).slice(0, 200)}`);
    }
  }

  const passed = checks.filter((entry) => entry.ok).length;
  const failed = checks.length - passed;
  return {
    format: "portzero.srp-conformance/1",
    version: "0.1.0",
    generatedAt: new Date().toISOString(),
    baseUrl,
    keyId: options.keyId,
    write: options.write === true,
    passed,
    failed,
    ok: failed === 0,
    checks,
  };
}
