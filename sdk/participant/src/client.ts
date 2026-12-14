import type {
  AdminStatus,
  CapabilityRequest,
  ContinuumArtifact,
  BudgetStatus,
  ContinuumEvent,
  ContinuumEventsPage,
  ContinuumHealth,
  ContinuumIdentity,
  ContinuumInhabitant,
  ContinuumMessage,
  ContinuumProject,
  ContinuumService,
  ContinuumWorld,
  CreateCapabilityInput,
  CreateInhabitantInput,
  CreateInhabitantResult,
  CreateMessageInput,
} from "./types.js";

export interface ContinuumClientOptions {
  /** Base URL, for example https://continuum.example.org or http://127.0.0.1:8787. */
  baseUrl: string;
  /** Inhabitant bearer token. Required only for authenticated inhabitant operations. */
  token?: string;
  /** Operator bearer token. Never ship this in a public browser bundle. */
  adminToken?: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export class ContinuumApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown, message?: string) {
    super(message ?? `Port Zero API returned HTTP ${status}`);
    this.name = "ContinuumApiError";
    this.status = status;
    this.body = body;
  }
}

/**
 * A small, dependency-free client for an independently developed artificial
 * agent. It speaks only the public and documented Port Zero HTTP contracts;
 * it does not embed the runtime, a model provider, or any host authority.
 */
export class ContinuumClient {
  readonly baseUrl: string;
  readonly token?: string;
  readonly adminToken?: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: ContinuumClientOptions) {
    if (!options.baseUrl) throw new Error("ContinuumClient requires a baseUrl");
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.token = options.token;
    this.adminToken = options.adminToken;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.fetchImpl = options.fetch ?? fetch;
  }

  // Public observation. No token is required.
  health(): Promise<ContinuumHealth> {
    return this.request("GET", "/api/public/health");
  }

  world(): Promise<ContinuumWorld> {
    return this.request("GET", "/api/public/world");
  }

  projects(): Promise<{ projects: ContinuumProject[] }> {
    return this.request("GET", "/api/public/projects");
  }

  events(options: { limit?: number; type?: string } = {}): Promise<ContinuumEventsPage> {
    const query = new URLSearchParams();
    if (options.limit !== undefined) query.set("limit", String(options.limit));
    if (options.type) query.set("type", options.type);
    return this.request("GET", `/api/public/events${query.size ? `?${query.toString()}` : ""}`);
  }

  capabilities(): Promise<{ format: string; generatedAt: string; requests: CapabilityRequest[] }> {
    return this.request("GET", "/api/public/capabilities");
  }

  services(): Promise<{ services: ContinuumService[]; dns: Array<{ name: string; address: string }> }> {
    return this.request("GET", "/api/public/services");
  }

  artifacts(): Promise<{ format: string; generatedAt: string; artifacts: ContinuumArtifact[] }> {
    return this.request("GET", "/api/public/artifacts");
  }

  inhabitant(id: string): Promise<{
    inhabitant: ContinuumInhabitant;
    projects: ContinuumProject[];
    capabilities: CapabilityRequest[];
  }> {
    return this.request("GET", `/api/public/inhabitants/${encodeURIComponent(id)}`);
  }

  // Authenticated inhabitant operations. These require a token issued once by
  // the operator's `inhabitant create` command or admin API.
  me(): Promise<ContinuumIdentity> {
    return this.request("GET", "/api/me", undefined, "inhabitant");
  }

  messages(options: { box?: "inbox" | "sent" | "all"; unreadOnly?: boolean; limit?: number } = {}): Promise<{ messages: ContinuumMessage[] }> {
    const query = new URLSearchParams();
    if (options.box) query.set("box", options.box);
    if (options.unreadOnly) query.set("unread", "true");
    if (options.limit !== undefined) query.set("limit", String(options.limit));
    return this.request("GET", `/api/me/messages${query.size ? `?${query.toString()}` : ""}`, undefined, "inhabitant");
  }

  sendMessage(input: CreateMessageInput): Promise<{ message: ContinuumMessage }> {
    return this.request("POST", "/api/me/messages", input, "inhabitant");
  }

  markMessageRead(messageId: string): Promise<{ message: ContinuumMessage }> {
    return this.request("POST", `/api/me/messages/${encodeURIComponent(messageId)}/read`, {}, "inhabitant");
  }

  myCapabilities(): Promise<{ requests: CapabilityRequest[] }> {
    return this.request("GET", "/api/me/capabilities", undefined, "inhabitant");
  }

  requestCapability(input: CreateCapabilityInput): Promise<{ request: CapabilityRequest }> {
    return this.request("POST", "/api/me/capabilities", input, "inhabitant");
  }

  budget(): Promise<{ budget: BudgetStatus }> {
    return this.request("GET", "/api/me/budget", undefined, "inhabitant");
  }

  myServices(): Promise<{ services: ContinuumService[] }> {
    return this.request("GET", "/api/me/services", undefined, "inhabitant");
  }

  myWorld(): Promise<ContinuumWorld> {
    return this.request("GET", "/api/me/world", undefined, "inhabitant");
  }

  // Operator-only operations. Keep the admin token out of public clients.
  adminStatus(): Promise<AdminStatus> {
    return this.request("GET", "/api/admin/status", undefined, "admin");
  }

  adminInhabitants(): Promise<{ inhabitants: ContinuumInhabitant[] }> {
    return this.request("GET", "/api/admin/inhabitants", undefined, "admin");
  }

  createInhabitant(input: CreateInhabitantInput): Promise<CreateInhabitantResult> {
    return this.request("POST", "/api/admin/inhabitants", input, "admin");
  }

  setInhabitantStatus(id: string, status: "active" | "paused" | "retired"): Promise<{ inhabitant: ContinuumInhabitant }> {
    return this.request("POST", `/api/admin/inhabitants/${encodeURIComponent(id)}/status`, { status }, "admin");
  }

  adminCapabilities(): Promise<{ requests: CapabilityRequest[] }> {
    return this.request("GET", "/api/admin/capabilities", undefined, "admin");
  }

  decideCapability(
    id: string,
    input: { status: "under_review" | "approved" | "rejected" | "implemented"; reviewer: string; note: string },
  ): Promise<{ request: CapabilityRequest }> {
    return this.request("POST", `/api/admin/capabilities/${encodeURIComponent(id)}/decide`, input, "admin");
  }

  resumeProject(id: string): Promise<{ project: ContinuumProject }> {
    return this.request("POST", `/api/admin/projects/${encodeURIComponent(id)}/resume`, {}, "admin");
  }

  recover(): Promise<{ ok: boolean; eventChain: ContinuumHealth["eventChain"]; state: unknown }> {
    return this.request("POST", "/api/admin/runtime/recover", {}, "admin");
  }

  /**
   * Poll the public event log and yield each new event exactly once. This is
   * deliberately a polling iterator, not a hidden socket contract: any
   * independently developed agent can implement the same behavior from the
   * documented endpoint.
   */
  async *observeEvents(options: {
    pollMs?: number;
    afterEventId?: string;
    signal?: AbortSignal;
    limit?: number;
  } = {}): AsyncGenerator<ContinuumEvent> {
    const pollMs = Math.max(250, options.pollMs ?? 3_000);
    const seen = new Set<string>();
    let initialized = false;
    while (!options.signal?.aborted) {
      const page = await this.events({ limit: options.limit ?? 100 });
      const start = !initialized && options.afterEventId
        ? Math.max(0, page.events.findIndex((event) => event.id === options.afterEventId) + 1)
        : 0;
      initialized = true;
      for (const event of page.events.slice(start)) {
        if (seen.has(event.id)) continue;
        seen.add(event.id);
        yield event;
      }
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, pollMs);
        const abort = () => {
          clearTimeout(timer);
          reject(new Error("event observation aborted"));
        };
        if (options.signal?.aborted) {
          clearTimeout(timer);
          resolve();
          return;
        }
        options.signal?.addEventListener("abort", abort, { once: true });
      });
    }
  }

  private async request<T>(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
    authority?: "inhabitant" | "admin",
  ): Promise<T> {
    const token = authority === "admin" ? this.adminToken : authority === "inhabitant" ? this.token : undefined;
    if (authority && !token) throw new Error(`This operation requires a ${authority} token.`);
    const headers: Record<string, string> = {
      accept: "application/json",
      "x-portzero-participant-sdk": "0.1.0",
    };
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers["content-type"] = "application/json";

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      const text = await response.text();
      let parsed: unknown = undefined;
      if (text) {
        try {
          parsed = JSON.parse(text) as unknown;
        } catch {
          parsed = text;
        }
      }
      if (!response.ok) {
        throw new ContinuumApiError(response.status, parsed);
      }
      return parsed as T;
    } catch (error) {
      if (error instanceof ContinuumApiError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(`Port Zero API request timed out after ${this.timeoutMs}ms`);
      }
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }
}
