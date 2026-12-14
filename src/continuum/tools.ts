import type { FrontierContinuumTools } from "../frontier/agent";
import type { ServiceRegistry } from "../frontier/services";
import type { CapabilityRequestStatus, PublicWorld } from "./types";
import type { ContinuumStore } from "./store";

export interface ContinuumToolsOptions {
  store: ContinuumStore;
  services?: ServiceRegistry;
  world: () => PublicWorld;
}

/**
 * The host-owned implementation of the tools exposed to a model. Each method
 * resolves the inhabitant from the host store; an inhabitant id supplied by a
 * model is never trusted as an authentication credential.
 */
export class ContinuumTools implements FrontierContinuumTools {
  readonly store: ContinuumStore;
  readonly services?: ServiceRegistry;
  private readonly worldProvider: () => PublicWorld;

  constructor(options: ContinuumToolsOptions) {
    this.store = options.store;
    this.services = options.services;
    this.worldProvider = options.world;
  }

  async sendMessage(input: {
    inhabitantId: string;
    to: string;
    subject: string;
    body: string;
    thread?: string;
  }): Promise<Record<string, unknown>> {
    const message = this.store.createMessage({
      from: input.inhabitantId,
      to: input.to,
      subject: input.subject,
      body: input.body,
      thread: input.thread,
    });
    return { ok: true, message };
  }

  async listMessages(input: { inhabitantId: string; unreadOnly?: boolean; limit?: number }): Promise<Record<string, unknown>> {
    const messages = this.store.listMessages(input.inhabitantId, {
      box: "inbox",
      unreadOnly: input.unreadOnly,
      limit: input.limit,
    });
    return { ok: true, messages };
  }

  async listHumanMessages(input: { inhabitantId: string; limit?: number }): Promise<{
    ok: true;
    messages: Array<{
      id: string;
      from: string;
      fromName?: string;
      subject: string;
      body: string;
      thread: string;
    }>;
  }> {
    const messages = this.store
      .listMessages(input.inhabitantId, { box: "inbox", limit: input.limit ?? 20 })
      .filter((message) => message.fromKind === "human")
      .map((message) => ({
        id: message.id,
        from: message.from,
        fromName: message.fromName,
        subject: message.subject,
        body: message.body,
        thread: message.thread,
      }));
    return { ok: true, messages };
  }

  async replyToHuman(input: {
    inhabitantId: string;
    humanId: string;
    humanName?: string;
    subject: string;
    body: string;
    thread?: string;
  }): Promise<Record<string, unknown>> {
    const message = this.store.createReplyToHuman({
      fromInhabitantId: input.inhabitantId,
      humanId: input.humanId,
      humanName: input.humanName,
      subject: input.subject,
      body: input.body,
      thread: input.thread,
    });
    return { ok: true, message };
  }

  async requestCapability(input: {
    inhabitantId: string;
    title: string;
    kind: "capability" | "resource" | "permission" | "integration";
    limitation: string;
    purpose: string;
    implementation: string;
    estimatedCost: string;
    permissions: string[];
    risks: string[];
    research: string[];
  }): Promise<Record<string, unknown>> {
    const request = this.store.createCapabilityRequest(input);
    return { ok: true, request };
  }

  async listCapabilities(input: { inhabitantId: string; status?: string }): Promise<Record<string, unknown>> {
    const allowed = new Set<CapabilityRequestStatus>(["proposed", "under_review", "approved", "rejected", "implemented"]);
    const status = input.status && allowed.has(input.status as CapabilityRequestStatus)
      ? (input.status as CapabilityRequestStatus)
      : undefined;
    return {
      ok: true,
      requests: this.store.listCapabilityRequests({ inhabitantId: input.inhabitantId, status }),
    };
  }

  async discoverServices(input: { inhabitantId: string }): Promise<Record<string, unknown>> {
    const inhabitant = this.store.getInhabitant(input.inhabitantId);
    const services = this.services?.publicList() ?? [];
    return {
      ok: true,
      habitatId: inhabitant.habitatId,
      services,
      dns: {
        suffix: "pz.internal",
        note: "A records resolve to the host-owned gateway; the gateway routes by Host header. Only registered services are reachable.",
      },
    };
  }

  async observeWorld(_input: { inhabitantId: string }): Promise<Record<string, unknown>> {
    return { ok: true, world: this.worldProvider() };
  }

  async budgetStatus(input: { inhabitantId: string }): Promise<Record<string, unknown>> {
    return { ok: true, budget: this.store.budgetStatus(input.inhabitantId) };
  }
}
