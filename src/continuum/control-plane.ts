import { createHash, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { ServiceRegistry } from "../frontier/services";
import { MessageConflictError, type ContinuumStore } from "./store";
import type { InhabitantRecord, InhabitantStatus, PublicWorld } from "./types";

export interface ControlPlaneOptions {
  store: ContinuumStore;
  world: () => PublicWorld;
  supervisorStatus: () => unknown;
  services?: ServiceRegistry;
  artifacts?: () => Record<string, unknown>[];
  host?: string;
  port?: number;
  adminToken?: string;
  /** Read-only operator credential for status/dashboard reads. */
  operatorReadToken?: string;
  srpToken?: string;
  corsOrigin?: string;
  rateLimitPerMinute?: number;
  bodyLimitBytes?: number;
  resumeProject?: (projectId: string) => Promise<unknown>;
  modelProviders?: () => unknown;
  setProviderWeight?: (providerId: string, weight: number) => unknown;
  resources?: () => unknown;
  wake?: (reason: string) => void;
  infinityTravelerId?: string;
  infinityInhabitantId?: string;
  readOnly?: boolean;
}

class HttpError extends Error {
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

function jsonSafe(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

function publicInhabitant(store: ContinuumStore, id: string): Record<string, unknown> {
  const inhabitant = store.getInhabitant(id);
  return {
    id: inhabitant.id,
    name: inhabitant.name,
    status: inhabitant.status,
    habitatId: inhabitant.habitatId,
    createdAt: inhabitant.createdAt,
    updatedAt: inhabitant.updatedAt,
    model: inhabitant.model,
    budgetId: inhabitant.budgetId,
    metadata: inhabitant.metadata,
  };
}

/**
 * The control plane is the boundary between the civilization and the public.
 * Public reads are deliberately narrow. Mutations require either an inhabitant
 * bearer token or the operator's admin token. It never exposes inhabitant
 * tokens, model keys, host paths, or raw process commands.
 */
export class ContinuumControlPlane {
  readonly store: ContinuumStore;
  readonly services?: ServiceRegistry;
  readonly host: string;
  port: number;
  readonly adminToken: string;
  readonly operatorReadToken: string;
  readonly srpToken: string;
  readonly corsOrigin: string;
  readonly rateLimitPerMinute: number;
  readonly bodyLimitBytes: number;
  private readonly worldProvider: () => PublicWorld;
  private readonly supervisorStatus: () => unknown;
  private readonly artifacts?: () => Record<string, unknown>[];
  private readonly resumeProject?: (projectId: string) => Promise<unknown>;
  private readonly modelProviders?: () => unknown;
  private readonly setProviderWeight?: (providerId: string, weight: number) => unknown;
  private readonly resources?: () => unknown;
  private readonly wake?: (reason: string) => void;
  private readonly infinityTravelerId?: string;
  private readonly infinityInhabitantId: string;
  private readonly readOnly: boolean;
  private server?: Server;
  private readonly buckets = new Map<string, Bucket>();
  private readonly startedAt = new Date().toISOString();

  constructor(options: ControlPlaneOptions) {
    this.store = options.store;
    this.services = options.services;
    this.host = options.host ?? "127.0.0.1";
    this.port = options.port ?? 8787;
    this.adminToken = options.adminToken ?? "";
    this.operatorReadToken = options.operatorReadToken ?? "";
    this.srpToken = options.srpToken ?? "";
    this.corsOrigin = options.corsOrigin ?? "*";
    this.rateLimitPerMinute = Math.max(1, options.rateLimitPerMinute ?? 180);
    this.bodyLimitBytes = Math.max(1_024, options.bodyLimitBytes ?? 64 * 1024);
    this.worldProvider = options.world;
    this.supervisorStatus = options.supervisorStatus;
    this.artifacts = options.artifacts;
    this.resumeProject = options.resumeProject;
    this.modelProviders = options.modelProviders;
    this.setProviderWeight = options.setProviderWeight;
    this.resources = options.resources;
    this.wake = options.wake;
    this.infinityTravelerId = options.infinityTravelerId || undefined;
    this.infinityInhabitantId = options.infinityInhabitantId || "I-001";
    this.readOnly = options.readOnly ?? false;
    if (this.infinityTravelerId === this.infinityInhabitantId) throw new Error("The INFINITY relay must have a separate identity.");
  }

  get running(): boolean {
    return Boolean(this.server);
  }

  get address(): { host: string; port: number } {
    if (!this.server) return { host: this.host, port: this.port };
    const address = this.server.address() as AddressInfo | null;
    return { host: this.host, port: address?.port ?? this.port };
  }

  async start(): Promise<{ host: string; port: number }> {
    if (this.server) return this.address;
    const server = createServer((request, response) => {
      this.handle(request, response).catch((error: unknown) => {
        const status = error instanceof HttpError ? error.status : error instanceof MessageConflictError ? 409 : 500;
        const message = error instanceof Error ? error.message.slice(0, 500) : "control plane error";
        this.send(response, status, { error: message }, request.method === "HEAD");
      });
    });
    await new Promise<void>((resolvePromise, reject) => {
      server.once("error", reject);
      server.listen(this.port, this.host, () => resolvePromise());
    });
    this.server = server;
    const address = this.address;
    this.port = address.port;
    return address;
  }

  async stop(): Promise<void> {
    const server = this.server;
    if (!server) return;
    this.server = undefined;
    await new Promise<void>((resolvePromise) => server.close(() => resolvePromise()));
  }

  private headers(): Record<string, string> {
    const origin = this.corsOrigin === "*" ? "*" : this.corsOrigin;
    return {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "Authorization, Content-Type, X-Port-Zero-Token",
      "access-control-max-age": "600",
      "vary": "Origin",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    };
  }

  private send(response: ServerResponse, status: number, value: unknown, head = false): void {
    const payload = `${JSON.stringify(jsonSafe(value), null, 2)}\n`;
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
    return bucket.count <= this.rateLimitPerMinute;
  }

  private bearer(request: IncomingMessage): string {
    const authorization = request.headers.authorization ?? "";
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (match) return match[1].trim();
    const header = request.headers["x-port-zero-token"];
    return Array.isArray(header) ? header[0] ?? "" : header ?? "";
  }

  private isAdmin(request: IncomingMessage): boolean {
    if (!this.adminToken) return false;
    const provided = this.bearer(request);
    const expected = Buffer.from(createHash("sha256").update(this.adminToken).digest("hex"), "hex");
    const actual = Buffer.from(createHash("sha256").update(provided).digest("hex"), "hex");
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }

  private requireAdmin(request: IncomingMessage): void {
    if (!this.adminToken) throw new HttpError(503, "Admin API is disabled. Set PORTZERO_ADMIN_TOKEN on the host.");
    if (!this.isAdmin(request)) throw new HttpError(401, "A valid operator bearer token is required.");
  }

  private isOperatorRead(request: IncomingMessage): boolean {
    if (this.isAdmin(request)) return true;
    if (!this.operatorReadToken) return false;
    const provided = this.bearer(request);
    const expected = Buffer.from(createHash("sha256").update(this.operatorReadToken).digest("hex"), "hex");
    const actual = Buffer.from(createHash("sha256").update(provided).digest("hex"), "hex");
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }

  private requireOperatorRead(request: IncomingMessage): void {
    if (!this.adminToken && !this.operatorReadToken) {
      throw new HttpError(503, "Operator API is disabled. Set PORTZERO_ADMIN_TOKEN or PORTZERO_OPERATOR_READ_TOKEN.");
    }
    if (!this.isOperatorRead(request)) throw new HttpError(401, "A valid operator read or admin bearer token is required.");
  }

  private isSrp(request: IncomingMessage): boolean {
    if (!this.srpToken) return false;
    const header = request.headers["x-port-zero-srp-token"];
    const provided = Array.isArray(header) ? header[0] ?? "" : header ?? "";
    const expected = Buffer.from(createHash("sha256").update(this.srpToken).digest("hex"), "hex");
    const actual = Buffer.from(createHash("sha256").update(provided).digest("hex"), "hex");
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }

  private requireSrp(request: IncomingMessage): void {
    if (!this.srpToken) throw new HttpError(503, "SRP API is disabled. Set PORTZERO_SRP_TOKEN on the host.");
    if (!this.isSrp(request)) throw new HttpError(401, "A valid SRP service credential is required.");
  }

  private requireInhabitant(request: IncomingMessage): InhabitantRecord {
    const inhabitant = this.store.authenticate(this.bearer(request));
    if (!inhabitant) throw new HttpError(401, "A valid inhabitant bearer token is required.");
    if (inhabitant.id === this.infinityTravelerId) throw new HttpError(403, "Relay credentials are scoped to the INFINITY endpoint.");
    return inhabitant;
  }

  private async infinity(request: IncomingMessage, response: ServerResponse, url: URL, method: string): Promise<void> {
    const relay = this.store.authenticate(this.bearer(request));
    if (!relay || relay.id !== this.infinityTravelerId || relay.status !== "paused") {
      throw new HttpError(401, "A paused INFINITY relay credential is required.");
    }
    const inhabitant = this.store.getInhabitant(this.infinityInhabitantId);
    const thread = "infinity-" + createHash("sha256").update(JSON.stringify([relay.id, inhabitant.id])).digest("hex").slice(0, 32);
    if (method === "POST") {
      const input = await this.body(request);
      if (input.inhabitantId !== inhabitant.id) throw new HttpError(409, "The destination does not match this pairing.");
      const requestId = this.string(input, "requestId", 36);
      if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(requestId) || Object.keys(input).length !== 3) {
        throw new HttpError(400, "A UUID request ID and message text are required.");
      }
      const message = this.store.createMessage({
        from: relay.id, to: inhabitant.id, thread, subject: "INFINITY conversation",
        body: this.string(input, "text", 500), requestId,
      });
      return this.send(response, 201, { message });
    }
    const text = url.searchParams.get("offset") ?? "0";
    const offset = Number(text);
    const hash = url.searchParams.get("hash") ?? "";
    if (!/^\d+$/.test(text) || !Number.isSafeInteger(offset) || (offset ? !/^[a-f0-9]{64}$/.test(hash) : hash !== "")) {
      throw new HttpError(400, "Invalid causal cursor.");
    }
    const window = this.store.eventWindow(offset, hash);
    if (!window) throw new HttpError(409, "The source history no longer matches this cursor.");
    const world = this.worldProvider();
    const messages = this.store.listMessages(relay.id, { box: "all", thread, limit: 100 }).filter(message =>
      (message.from === relay.id && message.to === inhabitant.id) || (message.from === inhabitant.id && message.to === relay.id),
    );
    return this.send(response, 200, {
      format: "portzero.infinity-link/1",
      relationship: { relayId: relay.id, inhabitantId: inhabitant.id, name: inhabitant.name, status: inhabitant.status, thread },
      supervisor: world.availability.supervisor,
      projects: world.projects.filter(project => project.inhabitantId === inhabitant.id),
      messages,
      cursor: { offset: window.offset, hash: window.hash },
      more: window.more,
      events: window.events.filter(event => event.actor === inhabitant.id &&
        ["project.stepped", "project.completed"].includes(event.type)).map(({ id, at, type, hash, data }) => ({
          id, at, type, hash, projectId: data.projectId, step: data.step ?? data.steps, status: data.status, digest: data.digest,
        })),
    }, method === "HEAD");
  }

  private async body(request: IncomingMessage): Promise<Record<string, unknown>> {
    const declared = Number.parseInt(String(request.headers["content-length"] ?? "0"), 10);
    if (Number.isFinite(declared) && declared > this.bodyLimitBytes) throw new HttpError(413, "Request body is too large.");
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of request) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buffer.length;
      if (total > this.bodyLimitBytes) throw new HttpError(413, "Request body is too large.");
      chunks.push(buffer);
    }
    if (total === 0) return {};
    let parsed: unknown;
    try {
      parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      throw new HttpError(400, "Request body must be valid JSON.");
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new HttpError(400, "Request body must be a JSON object.");
    return parsed as Record<string, unknown>;
  }

  private string(body: Record<string, unknown>, key: string, max = 8_000): string {
    const value = body[key];
    if (typeof value !== "string" || !value.trim()) throw new HttpError(400, `${key} is required.`);
    if (value.length > max) throw new HttpError(400, `${key} exceeds ${max} characters.`);
    return value;
  }

  private optionalString(body: Record<string, unknown>, key: string, max = 500): string | undefined {
    const value = body[key];
    if (value === undefined || value === null) return undefined;
    if (typeof value !== "string") throw new HttpError(400, `${key} must be a string.`);
    if (value.length > max) throw new HttpError(400, `${key} exceeds ${max} characters.`);
    return value;
  }

  private strings(body: Record<string, unknown>, key: string): string[] {
    const value = body[key];
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.some((entry) => typeof entry !== "string")) {
      throw new HttpError(400, `${key} must be an array of strings.`);
    }
    return value as string[];
  }

  private optionalNumber(body: Record<string, unknown>, key: string): number | undefined {
    const value = body[key];
    if (value === undefined || value === null) return undefined;
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      throw new HttpError(400, `${key} must be a non-negative finite number.`);
    }
    return value;
  }

  private capabilityDecision(status: string): "under_review" | "approved" | "rejected" | "implemented" {
    if (!["under_review", "approved", "rejected", "implemented"].includes(status)) {
      throw new HttpError(400, "status must be under_review, approved, rejected, or implemented.");
    }
    return status as "under_review" | "approved" | "rejected" | "implemented";
  }

  private queryInteger(url: URL, name: string, fallback: number): number {
    const raw = url.searchParams.get(name);
    if (raw === null || raw === "") return fallback;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < 0) throw new HttpError(400, `${name} must be a non-negative integer.`);
    return parsed;
  }

  /**
   * Internal SRP endpoints are called only by the separately supervised bridge
   * over loopback. The bridge authenticates INFINITY with HMAC; the control
   * plane authenticates the bridge with a distinct service credential. Neither
   * credential is exposed through Caddy.
   */
  private async handleSrp(
    request: IncomingMessage,
    response: ServerResponse,
    method: string,
    path: string,
    url: URL,
    head: boolean,
  ): Promise<void> {
    this.requireSrp(request);
    if (path === "/api/srp/v1/health" && (method === "GET" || method === "HEAD")) {
      return this.send(response, 200, {
        ok: true,
        format: "portzero.srp-control/1",
        version: "0.1.0",
        service: "portzero-continuum-srp",
        eventChain: this.store.verify(),
        cursors: { events: this.store.eventCursor, messages: this.store.messageCursor },
      }, head);
    }
    if (path === "/api/srp/v1/capabilities" && (method === "GET" || method === "HEAD")) {
      return this.send(response, 200, {
        ok: true,
        protocol: "portzero.srp-bridge/1",
        version: "0.1.0",
        authority: "portzero-continuum",
        endpoints: ["messages", "events", "digest", "presence", "inhabitants"],
        cursorSemantics: "append-only zero-based indices; a returned cursor is safe to persist",
      }, head);
    }
    if (path === "/api/srp/v1/inhabitants" && (method === "GET" || method === "HEAD")) {
      return this.send(response, 200, {
        inhabitants: this.store.listInhabitants().map((entry) => ({
          id: entry.id,
          name: entry.name,
          status: entry.status,
          habitatId: entry.habitatId,
          model: entry.model,
        })),
      }, head);
    }
    if (path === "/api/srp/v1/messages" && method === "POST") {
      const body = await this.body(request);
      const result = this.store.createHumanMessage({
        humanId: this.string(body, "humanId", 72),
        humanName: this.string(body, "humanName", 80),
        to: this.string(body, "to", 80),
        subject: this.string(body, "subject", 200),
        body: this.string(body, "body", 8_000),
        thread: this.optionalString(body, "thread", 80),
        idempotencyKey: this.string(body, "idempotencyKey", 128),
      });
      this.wake?.("srp.human.message");
      return this.send(response, result.duplicate ? 200 : 201, {
        ok: true,
        duplicate: result.duplicate,
        message: result.message,
      });
    }
    if (path === "/api/srp/v1/messages" && (method === "GET" || method === "HEAD")) {
      const humanId = url.searchParams.get("humanId") ?? "";
      if (!humanId) throw new HttpError(400, "humanId is required.");
      const page = this.store.listHumanMessages(humanId, {
        after: this.queryInteger(url, "after", 0),
        limit: this.queryInteger(url, "limit", 50),
      });
      return this.send(response, 200, {
        ok: true,
        humanId,
        messages: page.messages,
        cursor: page.cursor,
        total: page.total,
      }, head);
    }
    if (path === "/api/srp/v1/events" && (method === "GET" || method === "HEAD")) {
      const page = this.store.listEventsPage({
        after: this.queryInteger(url, "after", 0),
        limit: this.queryInteger(url, "limit", 100),
      });
      return this.send(response, 200, {
        ok: true,
        events: page.events,
        cursor: page.cursor,
        total: page.total,
      }, head);
    }
    if (path === "/api/srp/v1/digest" && (method === "GET" || method === "HEAD")) {
      const humanId = url.searchParams.get("humanId") ?? "";
      if (!humanId) throw new HttpError(400, "humanId is required.");
      const events = this.store.listEventsPage({
        after: this.queryInteger(url, "afterEvent", 0),
        limit: this.queryInteger(url, "limit", 100),
      });
      const messages = this.store.listHumanMessages(humanId, {
        after: this.queryInteger(url, "afterMessage", 0),
        limit: this.queryInteger(url, "limit", 50),
      });
      return this.send(response, 200, {
        ok: true,
        format: "portzero.srp-digest/1",
        generatedAt: new Date().toISOString(),
        humanId,
        world: this.worldProvider(),
        messages: messages.messages,
        events: events.events,
        cursors: { events: events.cursor, messages: messages.cursor },
      }, head);
    }
    if (path === "/api/srp/v1/presence" && method === "POST") {
      const body = await this.body(request);
      const state = this.string(body, "state", 20);
      if (!["entered", "left"].includes(state)) throw new HttpError(400, "state must be entered or left.");
      const event = this.store.recordHumanPresence({
        humanId: this.string(body, "humanId", 72),
        humanName: this.string(body, "humanName", 80),
        state: state as "entered" | "left",
      });
      this.wake?.("srp.human.presence");
      return this.send(response, 201, { ok: true, event });
    }
    throw new HttpError(404, "Unknown SRP route.");
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const method = (request.method ?? "GET").toUpperCase();
    if (method === "OPTIONS") {
      response.writeHead(204, this.headers());
      response.end();
      return;
    }
    if (!["GET", "HEAD", "POST"].includes(method)) throw new HttpError(405, "Method not allowed.");
    if (this.readOnly && method === "POST") throw new HttpError(405, "This Continuum is serving an observation-only snapshot.");
    if (!this.allow(request)) throw new HttpError(429, "Rate limit exceeded. Try again in a minute.");
    const url = new URL(request.url ?? "/", `http://${request.headers.host ?? `${this.host}:${this.port}`}`);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const head = method === "HEAD";
    if (path === "/api/integration/infinity/v1") return this.infinity(request, response, url, method);

    if (path.startsWith("/api/srp/")) {
      return this.handleSrp(request, response, method, path, url, head);
    }

    if (method === "GET" || method === "HEAD") {
      if (path === "/" || path === "/dashboard" || path === "/operator") {
        const html = path === "/operator" ? operatorHtml() : dashboardHtml();
        response.writeHead(200, {
          ...this.headers(),
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "content-security-policy": "default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'",
        });
        response.end(head ? undefined : html);
        return;
      }
      if (path === "/api/public/world") return this.send(response, 200, this.worldProvider(), head);
      if (path === "/api/public/projects") return this.send(response, 200, { projects: this.worldProvider().projects }, head);
      if (path === "/api/public/health") {
        return this.send(response, 200, {
          ok: true,
          format: "portzero.continuum-health/1",
          generatedAt: new Date().toISOString(),
          service: "portzero-continuum-control-plane",
          processStartedAt: this.startedAt,
          eventChain: this.store.verify(),
          supervisor: this.supervisorStatus(),
          experiment: this.store.experimentStatus(),
        }, head);
      }
      if (path === "/api/public/events") {
        const limit = Number.parseInt(url.searchParams.get("limit") ?? "50", 10);
        const type = url.searchParams.get("type") ?? undefined;
        const events = this.store
          .eventsSince(Number.isFinite(limit) ? limit : 50)
          .filter((event) => !type || event.type === type);
        return this.send(response, 200, {
          format: "portzero.continuum-events/1",
          generatedAt: new Date().toISOString(),
          events,
        }, head);
      }
      if (path === "/api/public/capabilities") {
        return this.send(response, 200, {
          format: "portzero.continuum-capabilities/1",
          generatedAt: new Date().toISOString(),
          requests: this.store.listCapabilityRequests(),
        }, head);
      }
      if (path === "/api/public/services") {
        return this.send(response, 200, {
          services: this.services?.publicList() ?? [],
          dns: this.services?.dnsRecords("10.200.0.1") ?? [],
        }, head);
      }
      if (path === "/api/public/artifacts") {
        return this.send(response, 200, {
          format: "portzero.continuum-artifacts/1",
          generatedAt: new Date().toISOString(),
          artifacts: this.artifacts?.() ?? [],
        }, head);
      }
      const inhabitantMatch = path.match(/^\/api\/public\/inhabitants\/([A-Za-z0-9._-]+)$/);
      if (inhabitantMatch) {
        const world = this.worldProvider();
        const inhabitant = world.inhabitants.find((entry) => entry.id === inhabitantMatch[1]);
        if (!inhabitant) throw new HttpError(404, "Inhabitant not found.");
        return this.send(response, 200, {
          inhabitant,
          projects: world.projects.filter((project) => project.inhabitantId === inhabitant.id),
          capabilities: this.store.listCapabilityRequests({ inhabitantId: inhabitant.id }),
        }, head);
      }
      if (path === "/api/me") {
        const inhabitant = this.requireInhabitant(request);
        return this.send(response, 200, {
          inhabitant: publicInhabitant(this.store, inhabitant.id),
          budget: this.store.budgetStatus(inhabitant.id),
          messages: this.store.listMessages(inhabitant.id, { box: "inbox", unreadOnly: true, limit: 20 }).length,
          capabilities: this.store.listCapabilityRequests({ inhabitantId: inhabitant.id }).length,
        }, head);
      }
      if (path === "/api/me/messages") {
        const inhabitant = this.requireInhabitant(request);
        const box = url.searchParams.get("box") ?? "inbox";
        if (!["inbox", "sent", "all"].includes(box)) throw new HttpError(400, "box must be inbox, sent, or all.");
        return this.send(response, 200, {
          messages: this.store.listMessages(inhabitant.id, {
            box: box as "inbox" | "sent" | "all",
            unreadOnly: url.searchParams.get("unread") === "true",
            limit: Number.parseInt(url.searchParams.get("limit") ?? "20", 10) || 20,
          }),
        }, head);
      }
      if (path === "/api/me/capabilities") {
        const inhabitant = this.requireInhabitant(request);
        return this.send(response, 200, { requests: this.store.listCapabilityRequests({ inhabitantId: inhabitant.id }) }, head);
      }
      if (path === "/api/me/budget") {
        const inhabitant = this.requireInhabitant(request);
        return this.send(response, 200, { budget: this.store.budgetStatus(inhabitant.id) }, head);
      }
      if (path === "/api/me/services") {
        const inhabitant = this.requireInhabitant(request);
        return this.send(response, 200, { services: this.services?.publicList(inhabitant.habitatId) ?? [] }, head);
      }
      if (path === "/api/me/world") {
        this.requireInhabitant(request);
        return this.send(response, 200, this.worldProvider(), head);
      }
      if (path === "/api/admin/inhabitants") {
        this.requireOperatorRead(request);
        return this.send(response, 200, {
          inhabitants: this.store.listInhabitants().map((entry) => publicInhabitant(this.store, entry.id)),
        }, head);
      }
      if (path === "/api/admin/capabilities") {
        this.requireOperatorRead(request);
        return this.send(response, 200, { requests: this.store.listCapabilityRequests() }, head);
      }
      if (path === "/api/admin/providers") {
        this.requireOperatorRead(request);
        return this.send(response, 200, { providers: this.modelProviders?.() ?? [] }, head);
      }
      if (path === "/api/admin/resources") {
        this.requireOperatorRead(request);
        return this.send(response, 200, { resources: this.resources?.() ?? {} }, head);
      }
      if (path === "/api/admin/experiment") {
        this.requireOperatorRead(request);
        return this.send(response, 200, { experiment: this.store.experimentStatus() }, head);
      }
      if (path === "/api/admin/status") {
        this.requireOperatorRead(request);
        return this.send(response, 200, {
          supervisor: this.supervisorStatus(),
          eventChain: this.store.verify(),
          state: this.store.stateView,
          budgets: this.store.listInhabitants().map((entry) => this.store.budgetStatus(entry.id)),
          experiment: this.store.experimentStatus(),
          providers: this.modelProviders?.() ?? [],
          resources: this.resources?.() ?? {},
        }, head);
      }
      throw new HttpError(404, "Unknown route.");
    }

    if (path === "/api/me/messages") {
      const inhabitant = this.requireInhabitant(request);
      const body = await this.body(request);
      const message = this.store.createMessage({
        from: inhabitant.id,
        to: this.string(body, "to", 80),
        subject: this.string(body, "subject", 200),
        body: this.string(body, "body", 8_000),
        thread: this.optionalString(body, "thread", 80),
        requestId: this.optionalString(body, "requestId", 80),
      });
      return this.send(response, 201, { message });
    }
    const readMatch = path.match(/^\/api\/me\/messages\/(msg-[A-Za-z0-9]+)\/read$/);
    if (readMatch) {
      const inhabitant = this.requireInhabitant(request);
      return this.send(response, 200, { message: this.store.markMessageRead(inhabitant.id, readMatch[1]) });
    }
    if (path === "/api/me/capabilities") {
      const inhabitant = this.requireInhabitant(request);
      const body = await this.body(request);
      const kind = this.optionalString(body, "kind", 20) ?? "capability";
      const requestRecord = this.store.createCapabilityRequest({
        inhabitantId: inhabitant.id,
        title: this.string(body, "title", 160),
        kind: kind as "capability" | "resource" | "permission" | "integration",
        limitation: this.string(body, "limitation", 2_000),
        purpose: this.string(body, "purpose", 2_000),
        implementation: this.string(body, "implementation", 4_000),
        estimatedCost: this.optionalString(body, "estimatedCost", 500) ?? "not estimated",
        permissions: this.strings(body, "permissions"),
        risks: this.strings(body, "risks"),
        research: this.strings(body, "research"),
      });
      return this.send(response, 201, { request: requestRecord });
    }
    if (path === "/api/admin/experiment/start") {
      this.requireAdmin(request);
      const body = await this.body(request);
      const durationHours = this.optionalNumber(body, "durationHours");
      const hardUsdLimit = this.optionalNumber(body, "hardUsdLimit");
      const experiment = this.store.startExperiment({
        durationHours: durationHours === undefined ? undefined : Math.trunc(durationHours),
        hardUsdLimit,
      });
      this.wake?.("operator.experiment.started");
      return this.send(response, 201, {
        ok: true,
        experiment,
        status: this.store.experimentStatus(),
      });
    }
    if (path === "/api/admin/experiment/stop") {
      this.requireAdmin(request);
      const body = await this.body(request);
      const reason = this.optionalString(body, "reason", 500) ?? "operator stopped the experiment";
      const experiment = this.store.stopExperiment(reason, "operator", false);
      this.wake?.("operator.experiment.stopped");
      return this.send(response, 200, {
        ok: true,
        experiment,
        status: this.store.experimentStatus(),
      });
    }
    const budgetMatch = path.match(/^\/api\/admin\/budgets\/([A-Za-z0-9._-]+)$/);
    if (budgetMatch) {
      this.requireAdmin(request);
      const body = await this.body(request);
      const budget = this.store.setBudgetLimits(budgetMatch[1], {
        tokenLimit: this.optionalNumber(body, "tokenLimit"),
        usdLimit: this.optionalNumber(body, "usdLimit"),
        activate: body.activate === true,
      });
      return this.send(response, 200, { budget, status: this.store.budgetStatus(budget.inhabitantId) });
    }
    const providerMatch = path.match(/^\/api\/admin\/providers\/([A-Za-z0-9._-]+)\/weight$/);
    if (providerMatch) {
      this.requireAdmin(request);
      if (!this.setProviderWeight) throw new HttpError(503, "No model gateway is attached to this control plane.");
      const body = await this.body(request);
      const weight = this.optionalNumber(body, "weight");
      if (weight === undefined) throw new HttpError(400, "weight is required.");
      return this.send(response, 200, {
        provider: this.setProviderWeight(providerMatch[1], weight),
        providers: this.modelProviders?.() ?? [],
      });
    }
    if (path === "/api/admin/inhabitants") {
      this.requireAdmin(request);
      const body = await this.body(request);
      const model = body.model && typeof body.model === "object" ? body.model as Record<string, unknown> : undefined;
      const result = this.store.createInhabitant({
        id: this.optionalString(body, "id", 80),
        name: this.string(body, "name", 80),
        habitatId: this.string(body, "habitatId", 80),
        model: model ? {
          provider: typeof model.provider === "string" ? model.provider : "openai-compatible",
          model: typeof model.model === "string" ? model.model : "unspecified",
          effort: typeof model.effort === "string" ? model.effort : "low",
        } : undefined,
        metadata: body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata)
          ? Object.fromEntries(Object.entries(body.metadata as Record<string, unknown>).filter(([, value]) => typeof value === "string")) as Record<string, string>
          : undefined,
      });
      return this.send(response, 201, {
        inhabitant: publicInhabitant(this.store, result.inhabitant.id),
        token: result.token,
        warning: "This token is shown once. Store it in the external agent's secret manager.",
      });
    }
    if (path === "/api/admin/runtime/suspend") {
      this.requireAdmin(request);
      const changed = this.store
        .listInhabitants()
        .filter((entry) => entry.status === "active")
        .map((entry) => this.store.setInhabitantStatus(entry.id, "paused"));
      this.store.appendEvent("runtime.suspended", "operator", {
        reason: "operator emergency suspension",
        inhabitants: changed.map((entry) => entry.id),
      });
      this.wake?.("operator.suspended");
      return this.send(response, 200, {
        ok: true,
        suspended: changed.map((entry) => entry.id),
        note: "No new project steps will be selected while inhabitants are paused. Existing durable state is preserved.",
      });
    }
    if (path === "/api/admin/runtime/resume") {
      this.requireAdmin(request);
      const changed = this.store
        .listInhabitants()
        .filter((entry) => entry.status === "paused")
        .map((entry) => this.store.setInhabitantStatus(entry.id, "active"));
      this.store.appendEvent("runtime.resumed", "operator", {
        reason: "operator resumed paused inhabitants",
        inhabitants: changed.map((entry) => entry.id),
      });
      this.wake?.("operator.resumed");
      return this.send(response, 200, {
        ok: true,
        resumed: changed.map((entry) => entry.id),
        note: "The supervisor will select these inhabitants on a later cycle, subject to budgets.",
      });
    }
    const statusMatch = path.match(/^\/api\/admin\/inhabitants\/([A-Za-z0-9._-]+)\/status$/);
    if (statusMatch) {
      this.requireAdmin(request);
      const body = await this.body(request);
      const status = this.string(body, "status", 20);
      if (!["active", "paused", "retired"].includes(status)) throw new HttpError(400, "status must be active, paused, or retired.");
      const inhabitant = this.store.setInhabitantStatus(statusMatch[1], status as InhabitantStatus);
      this.wake?.("operator.inhabitant.status");
      return this.send(response, 200, { inhabitant: publicInhabitant(this.store, inhabitant.id) });
    }
    const capabilityMatch = path.match(/^\/api\/admin\/capabilities\/(cap-[A-Za-z0-9]+)\/decide$/);
    if (capabilityMatch) {
      this.requireAdmin(request);
      const body = await this.body(request);
      const status = this.capabilityDecision(this.string(body, "status", 30));
      const reviewer = this.string(body, "reviewer", 80);
      const note = this.string(body, "note", 2_000);
      const decided = this.store.decideCapabilityRequest(capabilityMatch[1], {
          reviewer,
          status,
          note,
        });
      this.wake?.("operator.capability.decision");
      return this.send(response, 200, { request: decided });
    }
    const resumeMatch = path.match(/^\/api\/admin\/projects\/([A-Za-z0-9._-]+)\/resume$/);
    if (resumeMatch) {
      this.requireAdmin(request);
      if (!this.resumeProject) throw new HttpError(503, "No supervisor is attached to this control plane.");
      const project = await this.resumeProject(resumeMatch[1]);
      this.wake?.("operator.project.resume");
      return this.send(response, 200, { project });
    }
    if (path === "/api/admin/runtime/recover") {
      this.requireAdmin(request);
      this.store.markRecovery();
      this.wake?.("operator.recovery");
      return this.send(response, 200, { ok: true, eventChain: this.store.verify(), state: this.store.stateView });
    }
    throw new HttpError(404, "Unknown route.");
  }
}

export function operatorHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Port Zero — private operator console</title>
  <style>
    :root { color-scheme: dark; --bg:#0d0d0c; --paper:#181716; --ink:#eee9de; --muted:#9c9588; --amber:#d6a34a; --red:#d46a5d; --green:#7fb685; --line:#35312b; }
    body { margin:0; background:var(--bg); color:var(--ink); font:13px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; }
    main { max-width:1280px; margin:0 auto; padding:1.6rem 1rem 4rem; }
    h1 { font:400 clamp(1.8rem,4vw,3.2rem)/1 Georgia,serif; margin:.2rem 0 .5rem; }
    h2 { font:400 1.35rem/1.2 Georgia,serif; margin:2rem 0 .6rem; color:var(--amber); }
    .row { display:flex; gap:.6rem; flex-wrap:wrap; align-items:center; }
    input { background:#111; color:var(--ink); border:1px solid var(--line); padding:.55rem .65rem; min-width:min(420px,100%); }
    button { background:#211f1b; color:var(--ink); border:1px solid var(--line); padding:.5rem .7rem; cursor:pointer; }
    button:hover { border-color:var(--amber); }
    button.danger { border-color:#6b332e; color:#f0b1a8; }
    .badge { display:inline-block; border:1px solid var(--line); padding:.2rem .55rem; color:var(--amber); text-transform:uppercase; letter-spacing:.1em; font-size:.7rem; }
    .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:1px; background:var(--line); border:1px solid var(--line); margin:1rem 0; }
    .card { background:var(--paper); padding:.8rem; min-height:78px; }
    .card strong { display:block; color:var(--amber); font:400 1.55rem/1.15 Georgia,serif; overflow-wrap:anywhere; }
    .muted { color:var(--muted); }
    .notice { border-left:2px solid var(--amber); padding:.5rem .8rem; background:var(--paper); margin:1rem 0; }
    table { width:100%; border-collapse:collapse; background:var(--paper); border:1px solid var(--line); }
    th, td { text-align:left; padding:.5rem; border-bottom:1px solid var(--line); vertical-align:top; }
    th { color:var(--muted); font-weight:400; }
    pre { white-space:pre-wrap; overflow-wrap:anywhere; background:var(--paper); border:1px solid var(--line); padding:.8rem; max-height:22rem; overflow:auto; }
    .ok { color:var(--green); } .bad { color:var(--red); }
  </style>
</head>
<body>
<main>
  <p class="badge" id="state">operator token required</p>
  <h1>Private operator console</h1>
  <p class="muted">Not part of the public Observatory. The admin token can mutate state; the read-only token can inspect it. Tokens stay in this browser tab's session storage and are never written to the server.</p>
  <div class="row">
    <input id="token" type="password" autocomplete="off" placeholder="PORTZERO_ADMIN_TOKEN or PORTZERO_OPERATOR_READ_TOKEN">
    <button onclick="connect()">Connect</button>
    <button onclick="refresh()">Refresh</button>
    <button class="danger" onclick="suspendAll()">Suspend all inhabitants</button>
    <button onclick="resumeAll()">Resume paused inhabitants</button>
  </div>
  <div class="grid" id="metrics"></div>
  <h2>Bounded experiment</h2>
  <div class="notice" id="experiment">Connect to inspect the experiment ledger.</div>
  <div class="row">
    <button onclick="startExperiment()">Start bounded experiment</button>
    <button class="danger" onclick="stopExperiment()">Stop experiment</button>
  </div>
  <h2>Model providers</h2>
  <table><thead><tr><th>id</th><th>model</th><th>weight</th><th>input $/M</th><th>output $/M</th><th>action</th></tr></thead><tbody id="providers"></tbody></table>
  <h2>Inhabitants</h2>
  <div class="row"><button onclick="createInhabitant()">Create inhabitant</button></div>
  <table><thead><tr><th>id</th><th>name</th><th>status</th><th>habitat</th><th>model</th><th>action</th></tr></thead><tbody id="inhabitants"></tbody></table>
  <h2>Projects</h2>
  <table><thead><tr><th>id</th><th>inhabitant</th><th>status</th><th>steps</th><th>objective</th><th>action</th></tr></thead><tbody id="projects"></tbody></table>
  <h2>Budgets</h2>
  <table><thead><tr><th>inhabitant</th><th>tokens</th><th>USD</th><th>status</th><th>action</th></tr></thead><tbody id="budgets"></tbody></table>
  <h2>Capability requests</h2>
  <table><thead><tr><th>id</th><th>inhabitant</th><th>title</th><th>kind</th><th>status</th><th>action</th></tr></thead><tbody id="capabilities"></tbody></table>
  <h2>Runtime resources</h2>
  <pre id="resources">Connect to inspect resources.</pre>
  <h2>Raw status</h2>
  <pre id="raw">Connect with an operator token.</pre>
</main>
<script>
let token = sessionStorage.getItem('pz-admin-token') || '';
document.getElementById('token').value = token;
const state = document.getElementById('state');
const raw = document.getElementById('raw');
const esc = (value) => String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(path, options) {
  const init = Object.assign({}, options || {});
  init.headers = Object.assign({'accept':'application/json'}, init.headers || {}, {authorization:'Bearer ' + token});
  if (init.body) init.headers['content-type'] = 'application/json';
  const response = await fetch(path, init);
  const text = await response.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch (error) { throw new Error('Invalid JSON from ' + path); }
  if (!response.ok) throw new Error(data.error || ('HTTP ' + response.status));
  return data;
}
function connect() {
  token = document.getElementById('token').value.trim();
  sessionStorage.setItem('pz-admin-token', token);
  refresh();
}
function row(cells) {
  const tr = document.createElement('tr');
  for (const cell of cells) {
    const td = document.createElement('td');
    if (cell instanceof Node) td.append(cell); else td.innerHTML = cell;
    tr.append(td);
  }
  return tr;
}
function actionButton(label, handler, danger) {
  const button = document.createElement('button');
  button.textContent = label;
  if (danger) button.className = 'danger';
  button.onclick = handler;
  return button;
}
function metric(label, value) {
  const card = document.createElement('div');
  card.className = 'card';
  const strong = document.createElement('strong');
  strong.textContent = String(value);
  const span = document.createElement('span');
  span.className = 'muted';
  span.textContent = label;
  card.append(strong, span);
  return card;
}
async function refresh() {
  if (!token) { state.textContent = 'operator token required'; return; }
  try {
    const [status, inhabitants, capabilities, providers, experiment, resources] = await Promise.all([
      api('/api/admin/status'),
      api('/api/admin/inhabitants'),
      api('/api/admin/capabilities'),
      api('/api/admin/providers'),
      api('/api/admin/experiment'),
      api('/api/admin/resources')
    ]);
    state.textContent = 'operator connected';
    state.className = 'badge ok';
    const supervisor = status.supervisor || {};
    const chain = status.eventChain || {};
    const exp = experiment.experiment || {};
    const expView = experiment || {};
    const metricsBox = document.getElementById('metrics');
    metricsBox.replaceChildren(
      metric('supervisor', supervisor.running ? 'running' : 'stopped'),
      metric('experiment', exp.status || 'not started'),
      metric('experiment USD', '$' + Number(expView.spentUsd || 0).toFixed(4) + ' / $' + Number(exp.hardUsdLimit || experiment.configuredUsdLimit || 0).toFixed(2)),
      metric('global USD', '$' + Number(status.state && status.state.globalUsdUsed || 0).toFixed(4) + ' / $' + Number(status.state && status.state.globalUsdLimit || 0).toFixed(2)),
      metric('inhabitants', inhabitants.inhabitants.length),
      metric('active', inhabitants.inhabitants.filter((item) => item.status === 'active').length),
      metric('projects', (supervisor.projects || []).length),
      metric('wakeups', supervisor.wakeCount || 0),
      metric('events', chain.eventCount || 0),
      metric('chain', chain.ok ? 'verified' : 'BROKEN')
    );
    const experimentBox = document.getElementById('experiment');
    experimentBox.textContent = exp.status
      ? 'Experiment ' + exp.id + ' is ' + exp.status + '. Spent $' + Number(expView.spentUsd || 0).toFixed(4) + ' of $' + Number(exp.hardUsdLimit || 0).toFixed(2) + '; ' + Math.floor(Number(expView.remainingSeconds || 0) / 3600) + ' hours remain. ' + (exp.stopReason || '')
      : 'No experiment has been started. The configured defaults are ' + experiment.configuredHours + ' hours and $' + Number(experiment.configuredUsdLimit).toFixed(2) + '.';
    const providerRows = document.getElementById('providers');
    providerRows.replaceChildren();
    for (const provider of providers.providers || []) {
      const button = actionButton('Set weight', async () => {
        const next = prompt('Weight for ' + provider.id + ' (0 disables, max 20)', provider.weight);
        if (next === null) return;
        await api('/api/admin/providers/' + encodeURIComponent(provider.id) + '/weight', {method:'POST', body:JSON.stringify({weight:Number(next)})});
        refresh();
      });
      providerRows.append(row([esc(provider.id), esc(provider.model), esc(provider.weight), esc(provider.inputUsdPerMillion), esc(provider.outputUsdPerMillion), button]));
    }
    const inhabitantRows = document.getElementById('inhabitants');
    inhabitantRows.replaceChildren();
    for (const item of inhabitants.inhabitants) {
      const next = item.status === 'active' ? 'paused' : 'active';
      const button = actionButton(next === 'paused' ? 'Pause' : 'Activate', async () => {
        if (!confirm('Set ' + item.id + ' to ' + next + '?')) return;
        await api('/api/admin/inhabitants/' + encodeURIComponent(item.id) + '/status', {method:'POST', body:JSON.stringify({status:next})});
        refresh();
      }, next === 'paused');
      inhabitantRows.append(row([esc(item.id), esc(item.name), esc(item.status), esc(item.habitatId), esc((item.model||{}).model), button]));
    }
    const projectRows = document.getElementById('projects');
    projectRows.replaceChildren();
    for (const project of supervisor.projects || []) {
      const button = actionButton('Resume', async () => {
        await api('/api/admin/projects/' + encodeURIComponent(project.id) + '/resume', {method:'POST'});
        refresh();
      });
      projectRows.append(row([esc(project.id), esc(project.inhabitantId), esc(project.status), esc(project.steps), esc(project.objective || ''), button]));
    }
    const budgetRows = document.getElementById('budgets');
    budgetRows.replaceChildren();
    for (const budget of status.budgets || []) {
      const button = actionButton('Edit limits', async () => {
        const usd = prompt('USD limit for ' + budget.inhabitantId, budget.usdLimit);
        if (usd === null) return;
        const tokens = prompt('Token limit for ' + budget.inhabitantId, budget.tokenLimit);
        if (tokens === null) return;
        await api('/api/admin/budgets/' + encodeURIComponent(budget.inhabitantId), {method:'POST', body:JSON.stringify({usdLimit:Number(usd), tokenLimit:Number(tokens), activate:true})});
        refresh();
      });
      budgetRows.append(row([esc(budget.inhabitantId), esc(budget.tokensUsed + ' / ' + budget.tokenLimit), esc('$' + Number(budget.usdUsed).toFixed(4) + ' / $' + Number(budget.usdLimit).toFixed(2)), esc(budget.status), button]));
    }
    const capabilityRows = document.getElementById('capabilities');
    capabilityRows.replaceChildren();
    for (const request of capabilities.requests || []) {
      const actions = document.createElement('span');
      if (request.status === 'proposed' || request.status === 'under_review') {
        actions.append(actionButton('Approve', async () => {
          const note = prompt('Independent approval note for ' + request.id);
          if (!note) return;
          await api('/api/admin/capabilities/' + encodeURIComponent(request.id) + '/decide', {method:'POST', body:JSON.stringify({status:'approved', reviewer:'operator', note:note})});
          refresh();
        }));
        actions.append(actionButton('Reject', async () => {
          const note = prompt('Rejection note for ' + request.id);
          if (!note) return;
          await api('/api/admin/capabilities/' + encodeURIComponent(request.id) + '/decide', {method:'POST', body:JSON.stringify({status:'rejected', reviewer:'operator', note:note})});
          refresh();
        }, true));
      }
      capabilityRows.append(row([esc(request.id), esc(request.inhabitantId), esc(request.title), esc(request.kind), esc(request.status), actions]));
    }
    document.getElementById('resources').textContent = JSON.stringify(resources.resources || {}, null, 2);
    raw.textContent = JSON.stringify({status, inhabitants, capabilities, providers, experiment, resources}, null, 2);
  } catch (error) {
    state.textContent = 'operator error';
    state.className = 'badge bad';
    raw.textContent = String(error);
  }
}
async function startExperiment() {
  const hours = prompt('Experiment duration in hours', '168');
  if (hours === null) return;
  const usd = prompt('Hard experiment spending cap in USD', '3');
  if (usd === null) return;
  try { await api('/api/admin/experiment/start', {method:'POST', body:JSON.stringify({durationHours:Number(hours), hardUsdLimit:Number(usd)})}); refresh(); } catch (error) { alert(String(error)); }
}
async function stopExperiment() {
  const reason = prompt('Reason for stopping the experiment');
  if (!reason) return;
  if (!confirm('Stop the bounded experiment? No new model calls will be admitted while the requirement is enabled.')) return;
  try { await api('/api/admin/experiment/stop', {method:'POST', body:JSON.stringify({reason:reason})}); refresh(); } catch (error) { alert(String(error)); }
}
async function createInhabitant() {
  const id = prompt('Inhabitant id (for example I-001)');
  if (!id) return;
  const name = prompt('Display name');
  if (!name) return;
  const habitatId = prompt('Habitat id (for example i-001)');
  if (!habitatId) return;
  try {
    const result = await api('/api/admin/inhabitants', {method:'POST', body:JSON.stringify({id:id, name:name, habitatId:habitatId})});
    alert('Inhabitant ' + result.inhabitant.id + ' created. Token shown once:\n' + result.token);
    refresh();
  } catch (error) { alert(String(error)); }
}
async function suspendAll() {
  if (!confirm('Emergency suspension: pause every active inhabitant? Durable state is preserved.')) return;
  try { await api('/api/admin/runtime/suspend', {method:'POST'}); refresh(); } catch (error) { alert(String(error)); }
}
async function resumeAll() {
  if (!confirm('Resume every paused inhabitant subject to the configured budgets?')) return;
  try { await api('/api/admin/runtime/resume', {method:'POST'}); refresh(); } catch (error) { alert(String(error)); }
}
if (token) refresh();
</script>
</body>
</html>`;
}
export function dashboardHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Port Zero Continuum — operator dashboard</title>
  <style>
    :root { color-scheme: dark; --bg:#10100f; --paper:#191817; --ink:#ece7dc; --muted:#9d978b; --amber:#d6a34a; --line:#34312c; }
    body { margin:0; background:var(--bg); color:var(--ink); font:14px/1.55 ui-monospace, SFMono-Regular, Menlo, monospace; }
    main { max-width:1100px; margin:0 auto; padding:2rem 1.2rem 4rem; }
    h1 { font:400 clamp(2rem,5vw,4rem)/1 Georgia,serif; margin:.2rem 0 1rem; }
    .badge { display:inline-block; border:1px solid var(--line); padding:.25rem .6rem; color:var(--amber); text-transform:uppercase; letter-spacing:.12em; font-size:.72rem; }
    .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:1px; background:var(--line); border:1px solid var(--line); margin:1.5rem 0; }
    .card { background:var(--paper); padding:1rem; min-height:100px; }
    .card strong { display:block; color:var(--amber); font:400 2rem/1 Georgia,serif; }
    pre { white-space:pre-wrap; overflow-wrap:anywhere; background:var(--paper); border:1px solid var(--line); padding:1rem; }
    .muted { color:var(--muted); }
  </style>
</head>
<body>
<main>
  <p class="badge" id="state">connecting</p>
  <h1>Port Zero Continuum</h1>
  <p class="muted">This dashboard reads the live control plane at this origin. It is not a static simulation record.</p>
  <div class="grid" id="metrics"></div>
  <h2>World snapshot</h2>
  <pre id="world">Loading…</pre>
  <p class="muted" id="foot"></p>
</main>
<script>
(async () => {
  const state = document.getElementById('state');
  const metrics = document.getElementById('metrics');
  const world = document.getElementById('world');
  const foot = document.getElementById('foot');
  try {
    const response = await fetch('/api/public/world', { headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const data = await response.json();
    state.textContent = data.availability.supervisor === 'running' ? 'live supervisor' : 'control plane online · supervisor stopped';
    const cards = [
      ['inhabitants', data.counts.inhabitants],
      ['active projects', data.counts.activeProjects],
      ['services', data.counts.services],
      ['messages', data.counts.messages],
      ['capability requests', data.counts.capabilityRequests],
      ['uptime seconds', data.availability.uptimeSeconds]
    ];
    for (const [label, value] of cards) {
      const card = document.createElement('div');
      card.className = 'card';
      const strong = document.createElement('strong');
      strong.textContent = String(value);
      const span = document.createElement('span');
      span.className = 'muted';
      span.textContent = label;
      card.append(strong, span);
      metrics.append(card);
    }
    world.textContent = JSON.stringify(data, null, 2);
    foot.textContent = 'Generated ' + data.generatedAt + ' · host ' + data.availability.host;
  } catch (error) {
    state.textContent = 'control plane unreachable';
    world.textContent = String(error);
    foot.textContent = 'The public site may be static while the runtime is offline. No live data is being fabricated.';
  }
})();
</script>
</body>
</html>`;
}
