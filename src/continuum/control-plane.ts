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
  corsOrigin?: string;
  rateLimitPerMinute?: number;
  bodyLimitBytes?: number;
  resumeProject?: (projectId: string) => Promise<unknown>;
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
  readonly corsOrigin: string;
  readonly rateLimitPerMinute: number;
  readonly bodyLimitBytes: number;
  private readonly worldProvider: () => PublicWorld;
  private readonly supervisorStatus: () => unknown;
  private readonly artifacts?: () => Record<string, unknown>[];
  private readonly resumeProject?: (projectId: string) => Promise<unknown>;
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
    this.corsOrigin = options.corsOrigin ?? "*";
    this.rateLimitPerMinute = Math.max(1, options.rateLimitPerMinute ?? 180);
    this.bodyLimitBytes = Math.max(1_024, options.bodyLimitBytes ?? 64 * 1024);
    this.worldProvider = options.world;
    this.supervisorStatus = options.supervisorStatus;
    this.artifacts = options.artifacts;
    this.resumeProject = options.resumeProject;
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

  private capabilityDecision(status: string): "under_review" | "approved" | "rejected" | "implemented" {
    if (!["under_review", "approved", "rejected", "implemented"].includes(status)) {
      throw new HttpError(400, "status must be under_review, approved, rejected, or implemented.");
    }
    return status as "under_review" | "approved" | "rejected" | "implemented";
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

    if (method === "GET" || method === "HEAD") {
      if (path === "/" || path === "/dashboard") {
        const html = dashboardHtml();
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
        this.requireAdmin(request);
        return this.send(response, 200, {
          inhabitants: this.store.listInhabitants().map((entry) => publicInhabitant(this.store, entry.id)),
        }, head);
      }
      if (path === "/api/admin/capabilities") {
        this.requireAdmin(request);
        return this.send(response, 200, { requests: this.store.listCapabilityRequests() }, head);
      }
      if (path === "/api/admin/status") {
        this.requireAdmin(request);
        return this.send(response, 200, {
          supervisor: this.supervisorStatus(),
          eventChain: this.store.verify(),
          state: this.store.stateView,
          budgets: this.store.listInhabitants().map((entry) => this.store.budgetStatus(entry.id)),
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
    const statusMatch = path.match(/^\/api\/admin\/inhabitants\/([A-Za-z0-9._-]+)\/status$/);
    if (statusMatch) {
      this.requireAdmin(request);
      const body = await this.body(request);
      const status = this.string(body, "status", 20);
      if (!["active", "paused", "retired"].includes(status)) throw new HttpError(400, "status must be active, paused, or retired.");
      return this.send(response, 200, { inhabitant: publicInhabitant(this.store, this.store.setInhabitantStatus(statusMatch[1], status as InhabitantStatus).id) });
    }
    const capabilityMatch = path.match(/^\/api\/admin\/capabilities\/(cap-[A-Za-z0-9]+)\/decide$/);
    if (capabilityMatch) {
      this.requireAdmin(request);
      const body = await this.body(request);
      const status = this.capabilityDecision(this.string(body, "status", 30));
      const reviewer = this.string(body, "reviewer", 80);
      const note = this.string(body, "note", 2_000);
      return this.send(response, 200, {
        request: this.store.decideCapabilityRequest(capabilityMatch[1], {
          reviewer,
          status,
          note,
        }),
      });
    }
    const resumeMatch = path.match(/^\/api\/admin\/projects\/([A-Za-z0-9._-]+)\/resume$/);
    if (resumeMatch) {
      this.requireAdmin(request);
      if (!this.resumeProject) throw new HttpError(503, "No supervisor is attached to this control plane.");
      return this.send(response, 200, { project: await this.resumeProject(resumeMatch[1]) });
    }
    if (path === "/api/admin/runtime/recover") {
      this.requireAdmin(request);
      this.store.markRecovery();
      return this.send(response, 200, { ok: true, eventChain: this.store.verify(), state: this.store.stateView });
    }
    throw new HttpError(404, "Unknown route.");
  }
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
