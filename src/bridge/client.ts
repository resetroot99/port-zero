import type { HumanMessageRequest, PresenceRequest } from "./types";

export class ControlPlaneError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface ContinuumSrpClientOptions {
  baseUrl: string;
  token: string;
  timeoutMs?: number;
}

function query(values: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) search.set(key, String(value));
  }
  const encoded = search.toString();
  return encoded ? `?${encoded}` : "";
}

/**
 * The bridge is a protocol translator, not a second store. Every mutation is
 * performed by the Continuum control plane in the runtime's own process so the
 * runtime's in-memory state and durable files cannot diverge.
 */
export class ContinuumSrpClient {
  readonly baseUrl: string;
  readonly token: string;
  readonly timeoutMs: number;

  constructor(options: ContinuumSrpClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.token = options.token;
    this.timeoutMs = options.timeoutMs ?? 10_000;
  }

  private async request<T>(
    path: string,
    init: { method?: string; body?: Record<string, unknown> } = {},
  ): Promise<T> {
    const headers: Record<string, string> = {
      accept: "application/json",
      "x-port-zero-srp-token": this.token,
    };
    if (init.body) headers["content-type"] = "application/json";
    let response: Response;
    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method: init.method ?? "GET",
        headers,
        body: init.body ? JSON.stringify(init.body) : undefined,
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ControlPlaneError(503, `Continuum control plane unreachable: ${message.slice(0, 200)}`);
    }
    const text = await response.text();
    let value: unknown;
    try {
      value = text ? JSON.parse(text) : {};
    } catch {
      throw new ControlPlaneError(502, "Continuum control plane returned invalid JSON.");
    }
    if (!response.ok) {
      const message =
        value && typeof value === "object" && typeof (value as Record<string, unknown>).error === "string"
          ? String((value as Record<string, unknown>).error)
          : `Continuum control plane returned HTTP ${response.status}.`;
      throw new ControlPlaneError(response.status, message.slice(0, 500));
    }
    return value as T;
  }

  health(): Promise<Record<string, unknown>> {
    return this.request("/api/srp/v1/health");
  }

  capabilities(): Promise<Record<string, unknown>> {
    return this.request("/api/srp/v1/capabilities");
  }

  inhabitants(): Promise<Record<string, unknown>> {
    return this.request("/api/srp/v1/inhabitants");
  }

  createHumanMessage(input: HumanMessageRequest): Promise<Record<string, unknown>> {
    return this.request("/api/srp/v1/messages", {
      method: "POST",
      body: {
        humanId: input.human.id,
        humanName: input.human.name,
        to: input.toInhabitantId,
        subject: input.subject,
        body: input.body,
        thread: input.thread,
        idempotencyKey: input.idempotencyKey,
      },
    });
  }

  listHumanMessages(humanId: string, after: number, limit: number): Promise<Record<string, unknown>> {
    return this.request(`/api/srp/v1/messages${query({ humanId, after, limit })}`);
  }

  listEvents(after: number, limit: number): Promise<Record<string, unknown>> {
    return this.request(`/api/srp/v1/events${query({ after, limit })}`);
  }

  digest(
    humanId: string,
    afterEvent: number,
    afterMessage: number,
    limit: number,
  ): Promise<Record<string, unknown>> {
    return this.request(
      `/api/srp/v1/digest${query({ humanId, afterEvent, afterMessage, limit })}`,
    );
  }

  presence(input: PresenceRequest): Promise<Record<string, unknown>> {
    return this.request("/api/srp/v1/presence", {
      method: "POST",
      body: {
        humanId: input.human.id,
        humanName: input.human.name,
        state: input.state,
        idempotencyKey: input.idempotencyKey,
      },
    });
  }
}
