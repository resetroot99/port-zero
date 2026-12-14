import { createHash, randomBytes } from "node:crypto";
import { appendFileSync, mkdirSync } from "node:fs";
import { createServer as createHttpServer, request as httpRequest, type IncomingMessage, type ServerResponse } from "node:http";
import { createConnection as createNetConnection, isIP } from "node:net";
import { resolve as resolvePath } from "node:path";
import { lookup } from "node:dns/promises";
import type { Duplex } from "node:stream";

export interface EgressPolicy {
  /** Optional suffix allowlist. An empty list means public internet is allowed. */
  allowlist?: string[];
  /** Public HTTP(S) is permitted only when this is true. Private destinations are never permitted. */
  allowPublicInternet?: boolean;
  /** Methods permitted through the gateway. Defaults to read-only research methods. */
  allowedMethods?: string[];
  /** Maximum request body accepted by the HTTP proxy path. */
  maxBodyBytes?: number;
  /** Maximum concurrent tunnels/requests. */
  maxConcurrent?: number;
}

export interface EgressEvent {
  at: string;
  kind: "http" | "connect";
  method: string;
  host: string;
  port: number;
  allowed: boolean;
  reason: string;
  status?: number;
  bytes?: number;
}

export interface EgressGatewayOptions {
  host: string;
  port: number;
  policy: EgressPolicy;
  logPath?: string;
}

const PRIVATE_HOST_SUFFIXES = [
  "localhost",
  ".localhost",
  ".local",
  ".internal",
  ".home",
  ".lan",
  ".test",
  "metadata.google.internal",
];

const READ_ONLY_METHODS = ["GET", "HEAD", "OPTIONS"];

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function isPrivateAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const parts = address.split(".").map((part) => Number.parseInt(part, 10));
    if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part) || part < 0 || part > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a >= 224) return true;
    return false;
  }
  if (version === 6) {
    const normalized = address.toLowerCase();
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true;
    if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) return true;
    if (normalized.startsWith("::ffff:")) {
      const mapped = normalized.slice("::ffff:".length);
      return isIP(mapped) !== 0 ? isPrivateAddress(mapped) : true;
    }
    return false;
  }
  return true;
}

export function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/\.$/, "");
}

export function destinationAllowed(host: string, policy: EgressPolicy): { allowed: boolean; reason: string } {
  const normalized = normalizeHost(host);
  if (!normalized) return { allowed: false, reason: "empty-host" };
  if (PRIVATE_HOST_SUFFIXES.some((suffix) => normalized === suffix || normalized.endsWith(suffix))) {
    return { allowed: false, reason: "private-hostname" };
  }
  if (isIP(normalized) !== 0) {
    return isPrivateAddress(normalized)
      ? { allowed: false, reason: "private-address" }
      : { allowed: true, reason: "public-address" };
  }
  if (policy.allowlist && policy.allowlist.length > 0) {
    const listed = policy.allowlist.some((domain) => {
      const normalizedDomain = normalizeHost(domain);
      return normalized === normalizedDomain || normalized.endsWith(`.${normalizedDomain}`);
    });
    if (!listed) return { allowed: false, reason: "not-in-allowlist" };
  } else if (policy.allowPublicInternet === false) {
    return { allowed: false, reason: "public-internet-disabled" };
  }
  return { allowed: true, reason: "public-internet" };
}

export function methodAllowed(method: string, policy: EgressPolicy): boolean {
  const allowed = (policy.allowedMethods ?? READ_ONLY_METHODS).map((item) => item.toUpperCase());
  return allowed.includes(method.toUpperCase());
}

function parseConnectTarget(target: string): { host: string; port: number } {
  const trimmed = target.trim();
  if (trimmed.startsWith("[")) {
    const end = trimmed.indexOf("]");
    if (end === -1) throw new Error("Malformed IPv6 CONNECT target.");
    const host = trimmed.slice(1, end);
    const port = Number.parseInt(trimmed.slice(end + 1).replace(/^:/, ""), 10) || 443;
    return { host, port };
  }
  const lastColon = trimmed.lastIndexOf(":");
  if (lastColon === -1) return { host: trimmed, port: 443 };
  return { host: trimmed.slice(0, lastColon), port: Number.parseInt(trimmed.slice(lastColon + 1), 10) || 443 };
}

function safeLog(logPath: string | undefined, event: EgressEvent): void {
  if (!logPath) return;
  mkdirSync(resolvePath(logPath, ".."), { recursive: true });
  appendFileSync(logPath, `${JSON.stringify(event)}\n`, "utf8");
}

/**
 * A read-only public-research gateway. The proxy never exposes the host's
 * credentials, refuses private and link-local destinations, and permits only
 * GET, HEAD, and OPTIONS by default. It is a network boundary, not a content
 * filter; callers must still treat external content as untrusted.
 */
export class EgressGateway {
  readonly host: string;
  readonly port: number;
  readonly policy: EgressPolicy;
  private readonly logPath?: string;
  private server?: ReturnType<typeof createHttpServer>;
  private active = 0;
  private readonly maxConcurrent: number;

  constructor(options: EgressGatewayOptions) {
    this.host = options.host;
    this.port = options.port;
    this.policy = options.policy;
    this.logPath = options.logPath;
    this.maxConcurrent = options.policy.maxConcurrent ?? 24;
  }

  get url(): string {
    return `http://${this.host}:${this.port}`;
  }

  async start(): Promise<void> {
    if (this.server) return;
    const server = createHttpServer((request, response) => {
      this.handleHttp(request, response).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : "unknown proxy error";
        if (!response.headersSent) response.writeHead(502, { "content-type": "text/plain" });
        response.end(`Port Zero egress gateway error: ${message.slice(0, 200)}\n`);
      });
    });
    server.on("connect", (request, clientSocket, head) => {
      this.handleConnect(request, clientSocket, head).catch(() => {
        clientSocket.destroy();
      });
    });
    server.on("clientError", (_error, socket) => {
      socket.end("HTTP/1.1 400 Bad Request\r\n\r\n");
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(this.port, this.host, () => resolve());
    });
    this.server = server;
  }

  async stop(): Promise<void> {
    const server = this.server;
    if (!server) return;
    this.server = undefined;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  private event(event: EgressEvent): void {
    safeLog(this.logPath, event);
  }

  private async resolvePublic(host: string): Promise<{ addresses: string[]; reason: string }> {
    const direct = isIP(host) !== 0;
    if (direct) {
      return isPrivateAddress(host)
        ? { addresses: [], reason: "private-address" }
        : { addresses: [host], reason: "public-address" };
    }
    const records = await lookup(host, { all: true, verbatim: true });
    const addresses = records.map((record) => record.address);
    if (addresses.length === 0) return { addresses: [], reason: "dns-empty" };
    if (addresses.some((address) => isPrivateAddress(address))) {
      return { addresses, reason: "dns-private-address" };
    }
    return { addresses, reason: "dns-public-address" };
  }

  private async handleHttp(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const method = request.method ?? "GET";
    const target = request.url ?? "";
    let parsed: URL;
    try {
      parsed = new URL(target);
    } catch {
      response.writeHead(400, { "content-type": "text/plain" });
      response.end("The gateway requires an absolute HTTP URL.\n");
      return;
    }
    const host = parsed.hostname;
    const port = Number.parseInt(parsed.port, 10) || (parsed.protocol === "https:" ? 443 : 80);
    const policy = destinationAllowed(host, this.policy);
    if (!methodAllowed(method, this.policy)) {
      this.event({ at: new Date().toISOString(), kind: "http", method, host, port, allowed: false, reason: "method-not-allowed", status: 405 });
      response.writeHead(405, { "content-type": "text/plain" });
      response.end("This gateway is read-only. Only GET, HEAD, and OPTIONS are permitted.\n");
      return;
    }
    if (!policy.allowed) {
      this.event({ at: new Date().toISOString(), kind: "http", method, host, port, allowed: false, reason: policy.reason, status: 403 });
      response.writeHead(403, { "content-type": "text/plain" });
      response.end(`Destination denied: ${policy.reason}.\n`);
      return;
    }
    if (this.active >= this.maxConcurrent) {
      this.event({ at: new Date().toISOString(), kind: "http", method, host, port, allowed: false, reason: "concurrency-limit", status: 429 });
      response.writeHead(429, { "content-type": "text/plain" });
      response.end("The egress gateway is at its concurrency limit.\n");
      return;
    }
    const resolved = await this.resolvePublic(host);
    if (resolved.addresses.length === 0) {
      this.event({ at: new Date().toISOString(), kind: "http", method, host, port, allowed: false, reason: resolved.reason, status: 403 });
      response.writeHead(403, { "content-type": "text/plain" });
      response.end(`Destination denied: ${resolved.reason}.\n`);
      return;
    }
    this.active += 1;
    try {
      const upstream = httpRequest({
        host: resolved.addresses[0],
        port,
        method,
        path: `${parsed.pathname}${parsed.search}`,
        headers: {
          ...request.headers,
          host: parsed.host,
          "user-agent": request.headers["user-agent"] ?? "PortZero-Egress/0.1",
        },
        timeout: 30_000,
      }, (upstreamResponse) => {
        response.writeHead(upstreamResponse.statusCode ?? 502, upstreamResponse.headers);
        upstreamResponse.pipe(response);
        upstreamResponse.on("end", () => {
          this.event({
            at: new Date().toISOString(),
            kind: "http",
            method,
            host,
            port,
            allowed: true,
            reason: policy.reason,
            status: upstreamResponse.statusCode,
          });
        });
      });
      upstream.on("timeout", () => upstream.destroy(new Error("upstream timeout")));
      upstream.on("error", (error) => {
        this.event({ at: new Date().toISOString(), kind: "http", method, host, port, allowed: true, reason: policy.reason, status: 502 });
        if (!response.headersSent) response.writeHead(502, { "content-type": "text/plain" });
        response.end(`Upstream error: ${error.message.slice(0, 200)}\n`);
      });
      request.pipe(upstream);
    } finally {
      this.active -= 1;
    }
  }

  private async handleConnect(request: IncomingMessage, clientSocket: Duplex, head: Buffer): Promise<void> {
    const target = request.url ?? "";
    let parsed: { host: string; port: number };
    try {
      parsed = parseConnectTarget(target);
    } catch {
      clientSocket.destroy();
      return;
    }
    const policy = destinationAllowed(parsed.host, this.policy);
    if (!policy.allowed) {
      this.event({ at: new Date().toISOString(), kind: "connect", method: "CONNECT", host: parsed.host, port: parsed.port, allowed: false, reason: policy.reason, status: 403 });
      clientSocket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
      return;
    }
    if (this.active >= this.maxConcurrent) {
      this.event({ at: new Date().toISOString(), kind: "connect", method: "CONNECT", host: parsed.host, port: parsed.port, allowed: false, reason: "concurrency-limit", status: 429 });
      clientSocket.end("HTTP/1.1 429 Too Many Requests\r\n\r\n");
      return;
    }
    const resolved = await this.resolvePublic(parsed.host);
    if (resolved.addresses.length === 0) {
      this.event({ at: new Date().toISOString(), kind: "connect", method: "CONNECT", host: parsed.host, port: parsed.port, allowed: false, reason: resolved.reason, status: 403 });
      clientSocket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
      return;
    }
    this.active += 1;
    const upstream = createNetConnection({ host: resolved.addresses[0], port: parsed.port });
    upstream.once("connect", () => {
      clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      if (head.length > 0) upstream.write(head);
      upstream.pipe(clientSocket);
      clientSocket.pipe(upstream);
      this.event({ at: new Date().toISOString(), kind: "connect", method: "CONNECT", host: parsed.host, port: parsed.port, allowed: true, reason: policy.reason, status: 200 });
    });
    upstream.once("error", (error) => {
      this.event({ at: new Date().toISOString(), kind: "connect", method: "CONNECT", host: parsed.host, port: parsed.port, allowed: true, reason: policy.reason, status: 502 });
      if (!clientSocket.destroyed) clientSocket.end(`HTTP/1.1 502 Bad Gateway\r\n\r\n${error.message.slice(0, 120)}\n`);
    });
    clientSocket.once("error", () => upstream.destroy());
    clientSocket.once("close", () => upstream.destroy());
    upstream.once("close", () => {
      this.active -= 1;
      if (!clientSocket.destroyed) clientSocket.end();
    });
  }
}

export function egressPolicyFromEnv(env: NodeJS.ProcessEnv = process.env): EgressPolicy {
  const allowlist = (env.PORTZERO_EGRESS_ALLOWLIST ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  const methods = (env.PORTZERO_EGRESS_METHODS ?? "GET,HEAD,OPTIONS")
    .split(",")
    .map((item) => item.trim().toUpperCase())
    .filter(Boolean);
  return {
    allowlist: allowlist.length > 0 ? allowlist : undefined,
    allowPublicInternet: env.PORTZERO_EGRESS_PUBLIC !== "false",
    allowedMethods: methods,
    maxConcurrent: Number.parseInt(env.PORTZERO_EGRESS_CONCURRENCY ?? "24", 10) || 24,
  };
}

export function egressEventHash(event: EgressEvent): string {
  return sha256(JSON.stringify(event));
}

export function egressToken(): string {
  return randomBytes(18).toString("hex");
}
