import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { verifyRequest, headerValue } from "./auth";
import { ContinuumSrpClient, ControlPlaneError } from "./client";
import {
  SRP_BRIDGE_PROTOCOL,
  SRP_BRIDGE_VERSION,
  type BridgeState,
  type HumanIdentity,
  type HumanRecord,
  type IdempotentRecord,
  type SrpBridgeConfig,
} from "./types";

class BridgeError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

interface Bucket {
  count: number;
  resetAt: number;
}

const MAX_IDEMPOTENCY = 5_000;
const MAX_NONCES = 20_000;

function nowIso(): string {
  return new Date().toISOString();
}

function isLoopbackHostname(hostname: string): boolean {
  const normalized = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return normalized === "127.0.0.1" || normalized === "::1" || normalized === "localhost";
}

/**
 * Bridge-owned replay and human-session state. It never holds canonical world
 * or inhabitant state; those remain in INFINITY and the Continuum respectively.
 */
export class BridgeStateStore {
  readonly path: string;
  private state: BridgeState;

  constructor(path: string) {
    this.path = path;
    this.state = this.load();
  }

  private load(): BridgeState {
    if (!existsSync(this.path)) {
      const now = nowIso();
      return {
        format: "portzero.srp-bridge-state/1",
        version: SRP_BRIDGE_VERSION,
        createdAt: now,
        updatedAt: now,
        nonces: {},
        idempotency: {},
        humans: {},
      };
    }
    const parsed = JSON.parse(readFileSync(this.path, "utf8")) as BridgeState;
    if (parsed.format !== "portzero.srp-bridge-state/1") {
      throw new Error(`Bridge state ${this.path} has an unknown format.`);
    }
    return parsed;
  }

  private persist(): void {
    this.state.updatedAt = nowIso();
    mkdirSync(dirname(this.path), { recursive: true });
    const temporary = `${this.path}.tmp-${process.pid}`;
    writeFileSync(temporary, `${JSON.stringify(this.state, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
    renameSync(temporary, this.path);
  }

  private prune(now = Date.now()): void {
    for (const [key, expiresAt] of Object.entries(this.state.nonces)) {
      if (expiresAt <= now) delete this.state.nonces[key];
    }
    const cutoff = now - 7 * 86_400_000;
    const entries = Object.entries(this.state.idempotency)
      .filter(([, value]) => new Date(value.at).getTime() >= cutoff)
      .sort((left, right) => right[1].at.localeCompare(left[1].at))
      .slice(0, MAX_IDEMPOTENCY);
    this.state.idempotency = Object.fromEntries(entries);
    const nonceEntries = Object.entries(this.state.nonces).slice(-MAX_NONCES);
    this.state.nonces = Object.fromEntries(nonceEntries);
  }

  rememberNonce(nonceKey: string, expiresAt: number, now = Date.now()): boolean {
    this.prune(now);
    const existing = this.state.nonces[nonceKey];
    if (existing && existing > now) return false;
    this.state.nonces[nonceKey] = expiresAt;
    this.persist();
    return true;
  }

  getIdempotency(key: string): IdempotentRecord | undefined {
    return this.state.idempotency[key];
  }

  putIdempotency(key: string, status: number, response: Record<string, unknown>): void {
    this.prune();
    this.state.idempotency[key] = { at: nowIso(), status, response };
    this.persist();
  }

  touchHuman(human: HumanIdentity, presence?: "entered" | "left"): HumanRecord {
    const now = nowIso();
    const existing = this.state.humans[human.id];
    const record: HumanRecord = {
      id: human.id,
      name: human.name,
      firstSeenAt: existing?.firstSeenAt ?? now,
      lastSeenAt: now,
      presence: presence ?? existing?.presence ?? "unknown",
    };
    this.state.humans[human.id] = record;
    this.persist();
    return record;
  }

  human(humanId: string): HumanRecord | undefined {
    return this.state.humans[humanId];
  }

  get cursor(): { humans: number; idempotencyRecords: number } {
    return {
      humans: Object.keys(this.state.humans).length,
      idempotencyRecords: Object.keys(this.state.idempotency).length,
    };
  }
}

export class SrpBridge {
  readonly config: SrpBridgeConfig;
  readonly client: ContinuumSrpClient;
  readonly state: BridgeStateStore;
  readonly startedAt = nowIso();
  private server?: Server;
  private readonly buckets = new Map<string, Bucket>();
  private readonly inflight = new Map<string, Promise<{ value: Record<string, unknown>; replayed: boolean }>>();

  constructor(config: SrpBridgeConfig) {
    this.config = config;
    this.client = new ContinuumSrpClient({
      baseUrl: config.upstreamUrl,
      token: config.upstreamToken,
      timeoutMs: config.requestTimeoutMs,
    });
    this.state = new BridgeStateStore(config.statePath);
  }

  get address(): { host: string; port: number } {
    if (!this.server) return { host: this.config.host, port: this.config.port };
    const address = this.server.address() as AddressInfo | null;
    return { host: this.config.host, port: address?.port ?? this.config.port };
  }

  async start(): Promise<{ host: string; port: number }> {
    if (this.server) return this.address;
    if (!isLoopbackHostname(this.config.host)) {
      throw new Error("The SRP bridge must bind a loopback address, never a public interface.");
    }
    const upstream = new URL(this.config.upstreamUrl);
    if (!isLoopbackHostname(upstream.hostname)) {
      throw new Error("The SRP bridge upstream must be a loopback Continuum control plane.");
    }
    if (this.config.secret.length < 32) throw new Error("The SRP bridge secret must be at least 32 characters.");
    if (this.config.upstreamToken.length < 16) throw new Error("The Continuum SRP token must be at least 16 characters.");
    const server = createServer((request, response) => {
      this.handle(request, response).catch((error: unknown) => {
        const status = error instanceof BridgeError || error instanceof ControlPlaneError ? error.status : 500;
        const message = error instanceof Error ? error.message.slice(0, 500) : "bridge error";
        this.send(response, status, { ok: false, error: message }, request.method === "HEAD");
      });
    });
    await new Promise<void>((resolvePromise, reject) => {
      server.once("error", reject);
      server.listen(this.config.port, this.config.host, () => resolvePromise());
    });
    this.server = server;
    this.config.port = this.address.port;
    return this.address;
  }

  async stop(): Promise<void> {
    const server = this.server;
    if (!server) return;
    this.server = undefined;
    await new Promise<void>((resolvePromise) => server.close(() => resolvePromise()));
  }

  private headers(): Record<string, string> {
    return {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    };
  }

  private send(response: ServerResponse, status: number, value: unknown, head = false): void {
    const payload = `${JSON.stringify(value, null, 2)}\n`;
    response.writeHead(status, {
      ...this.headers(),
      "content-length": Buffer.byteLength(payload),
    });
    response.end(head ? undefined : payload);
  }

  private allow(request: IncomingMessage): boolean {
    const key = request.socket.remoteAddress ?? "unknown";
    const now = Date.now();
    const bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    bucket.count += 1;
    return bucket.count <= this.config.rateLimitPerMinute;
  }

  private async readBody(request: IncomingMessage): Promise<Buffer> {
    const declared = Number.parseInt(String(request.headers["content-length"] ?? "0"), 10);
    if (Number.isFinite(declared) && declared > this.config.bodyLimitBytes) {
      throw new BridgeError(413, "Request body is too large.");
    }
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of request) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buffer.length;
      if (total > this.config.bodyLimitBytes) throw new BridgeError(413, "Request body is too large.");
      chunks.push(buffer);
    }
    return Buffer.concat(chunks);
  }

  private parseObject(body: Buffer): Record<string, unknown> {
    if (body.length === 0) return {};
    let parsed: unknown;
    try {
      parsed = JSON.parse(body.toString("utf8"));
    } catch {
      throw new BridgeError(400, "Request body must be valid JSON.");
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new BridgeError(400, "Request body must be a JSON object.");
    }
    return parsed as Record<string, unknown>;
  }

  private string(body: Record<string, unknown>, key: string, max: number): string {
    const value = body[key];
    if (typeof value !== "string" || !value.trim()) throw new BridgeError(400, `${key} is required.`);
    if (value.length > max) throw new BridgeError(400, `${key} exceeds ${max} characters.`);
    return value.trim();
  }

  private optionalString(body: Record<string, unknown>, key: string, max: number): string | undefined {
    const value = body[key];
    if (value === undefined || value === null) return undefined;
    if (typeof value !== "string") throw new BridgeError(400, `${key} must be a string.`);
    if (value.length > max) throw new BridgeError(400, `${key} exceeds ${max} characters.`);
    return value.trim() || undefined;
  }

  private human(body: Record<string, unknown>): HumanIdentity {
    const nested = body.human;
    if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      const value = nested as Record<string, unknown>;
      return {
        id: this.string(value, "id", 72),
        name: this.string(value, "name", 80),
      };
    }
    return {
      id: this.string(body, "humanId", 72),
      name: this.string(body, "humanName", 80),
    };
  }

  private async idempotent(
    key: string,
    operation: () => Promise<Record<string, unknown>>,
  ): Promise<{ value: Record<string, unknown>; replayed: boolean }> {
    const cached = this.state.getIdempotency(key);
    if (cached) return { value: cached.response, replayed: true };
    const existing = this.inflight.get(key);
    if (existing) {
      const result = await existing;
      return { value: result.value, replayed: true };
    }
    const promise = operation()
      .then((value) => {
        this.state.putIdempotency(key, 201, value);
        return { value, replayed: false };
      })
      .finally(() => {
        this.inflight.delete(key);
      });
    this.inflight.set(key, promise);
    return promise;
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const method = (request.method ?? "GET").toUpperCase();
    if (!["GET", "HEAD", "POST"].includes(method)) throw new BridgeError(405, "Method not allowed.");
    if (!this.allow(request)) throw new BridgeError(429, "Rate limit exceeded. Try again in a minute.");
    const url = new URL(request.url ?? "/", "http://srp-bridge.local");
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const head = method === "HEAD";
    const body = await this.readBody(request);

    if (path === "/healthz" && (method === "GET" || method === "HEAD")) {
      let upstream: Record<string, unknown>;
      let ok = false;
      try {
        upstream = await this.client.health();
        ok = true;
      } catch (error) {
        upstream = { ok: false, error: error instanceof Error ? error.message.slice(0, 300) : String(error) };
      }
      return this.send(response, 200, {
        ok,
        format: "portzero.srp-bridge-health/1",
        version: SRP_BRIDGE_VERSION,
        service: "portzero-srp-bridge",
        processStartedAt: this.startedAt,
        upstream,
        cursors: this.state.cursor,
      }, head);
    }

    if (!path.startsWith("/srp/v1/")) throw new BridgeError(404, "Unknown route.");
    const keyId = headerValue(request.headers, "x-srp-key-id");
    const timestamp = headerValue(request.headers, "x-srp-timestamp");
    const nonce = headerValue(request.headers, "x-srp-nonce");
    const signature = headerValue(request.headers, "x-srp-signature");
    const verification = verifyRequest({
      keyId,
      timestamp,
      nonce,
      signature,
      method,
      pathWithQuery: `${url.pathname}${url.search}`,
      body,
      secret: this.config.secret,
      clockSkewSeconds: this.config.clockSkewSeconds,
    });
    if (!verification.ok) throw new BridgeError(401, `SRP authentication failed: ${verification.reason}.`);
    if (keyId !== this.config.keyId) throw new BridgeError(401, "SRP authentication failed: unknown key id.");
    const nonceKey = `${keyId}:${nonce}`;
    if (!this.state.rememberNonce(nonceKey, Date.now() + this.config.clockSkewSeconds * 1_000)) {
      throw new BridgeError(401, "SRP authentication failed: nonce replay.");
    }

    if (path === "/srp/v1/capabilities" && (method === "GET" || method === "HEAD")) {
      return this.send(response, 200, {
        ok: true,
        protocol: SRP_BRIDGE_PROTOCOL,
        version: SRP_BRIDGE_VERSION,
        authority: "portzero-continuum",
        authentication: {
          type: "hmac-sha256",
          canonical: "v1\nkeyId\ntimestamp\nnonce\nMETHOD\npath?query\nsha256(body)",
          headers: ["x-srp-key-id", "x-srp-timestamp", "x-srp-nonce", "x-srp-signature"],
          clockSkewSeconds: this.config.clockSkewSeconds,
        },
        endpoints: [
          "POST /srp/v1/messages",
          "GET /srp/v1/messages?humanId=&after=&limit=",
          "GET /srp/v1/events?after=&limit=",
          "GET /srp/v1/digest?humanId=&afterEvent=&afterMessage=&limit=",
          "POST /srp/v1/presence",
          "GET /srp/v1/inhabitants",
        ],
        cursorSemantics: "append-only zero-based indices; a returned cursor is safe to persist",
      }, head);
    }

    if (path === "/srp/v1/inhabitants" && (method === "GET" || method === "HEAD")) {
      return this.send(response, 200, await this.client.inhabitants(), head);
    }

    if (path === "/srp/v1/messages" && method === "POST") {
      const payload = this.parseObject(body);
      const human = this.human(payload);
      const idempotencyKey = this.string(payload, "idempotencyKey", 128);
      const toInhabitantId = this.string(payload, "toInhabitantId", 80);
      const subject = this.string(payload, "subject", 200);
      const messageBody = this.string(payload, "body", 8_000);
      const thread = this.optionalString(payload, "thread", 80);
      this.state.touchHuman(human);
      const result = await this.idempotent(`human:${human.id}:message:${idempotencyKey}`, () =>
        this.client.createHumanMessage({
          idempotencyKey,
          human,
          toInhabitantId,
          subject,
          body: messageBody,
          thread,
        }),
      );
      const duplicate = result.replayed || result.value.duplicate === true;
      return this.send(response, duplicate ? 200 : 201, {
        ok: true,
        replayed: result.replayed,
        ...result.value,
      });
    }

    if (path === "/srp/v1/messages" && (method === "GET" || method === "HEAD")) {
      const humanId = url.searchParams.get("humanId") ?? "";
      if (!humanId) throw new BridgeError(400, "humanId is required.");
      const after = Number.parseInt(url.searchParams.get("after") ?? "0", 10);
      const limit = Number.parseInt(url.searchParams.get("limit") ?? "50", 10);
      if (!Number.isFinite(after) || after < 0) throw new BridgeError(400, "after must be a non-negative integer.");
      if (!Number.isFinite(limit) || limit < 1) throw new BridgeError(400, "limit must be a positive integer.");
      return this.send(response, 200, await this.client.listHumanMessages(humanId, after, Math.min(limit, 200)), head);
    }

    if (path === "/srp/v1/events" && (method === "GET" || method === "HEAD")) {
      const after = Number.parseInt(url.searchParams.get("after") ?? "0", 10);
      const limit = Number.parseInt(url.searchParams.get("limit") ?? "100", 10);
      if (!Number.isFinite(after) || after < 0) throw new BridgeError(400, "after must be a non-negative integer.");
      if (!Number.isFinite(limit) || limit < 1) throw new BridgeError(400, "limit must be a positive integer.");
      return this.send(response, 200, await this.client.listEvents(after, Math.min(limit, 500)), head);
    }

    if (path === "/srp/v1/digest" && (method === "GET" || method === "HEAD")) {
      const humanId = url.searchParams.get("humanId") ?? "";
      if (!humanId) throw new BridgeError(400, "humanId is required.");
      const afterEvent = Number.parseInt(url.searchParams.get("afterEvent") ?? "0", 10);
      const afterMessage = Number.parseInt(url.searchParams.get("afterMessage") ?? "0", 10);
      const limit = Number.parseInt(url.searchParams.get("limit") ?? "100", 10);
      if (!Number.isFinite(afterEvent) || afterEvent < 0) throw new BridgeError(400, "afterEvent must be a non-negative integer.");
      if (!Number.isFinite(afterMessage) || afterMessage < 0) throw new BridgeError(400, "afterMessage must be a non-negative integer.");
      if (!Number.isFinite(limit) || limit < 1) throw new BridgeError(400, "limit must be a positive integer.");
      return this.send(
        response,
        200,
        await this.client.digest(humanId, afterEvent, afterMessage, Math.min(limit, 200)),
        head,
      );
    }

    if (path === "/srp/v1/presence" && method === "POST") {
      const payload = this.parseObject(body);
      const human = this.human(payload);
      const state = this.string(payload, "state", 20);
      if (!["entered", "left"].includes(state)) throw new BridgeError(400, "state must be entered or left.");
      const idempotencyKey = this.string(payload, "idempotencyKey", 128);
      this.state.touchHuman(human, state as "entered" | "left");
      const result = await this.idempotent(`human:${human.id}:presence:${idempotencyKey}`, () =>
        this.client.presence({
          idempotencyKey,
          human,
          state: state as "entered" | "left",
        }),
      );
      return this.send(response, result.replayed ? 200 : 201, {
        ok: true,
        replayed: result.replayed,
        ...result.value,
      });
    }

    throw new BridgeError(404, "Unknown SRP route.");
  }
}
