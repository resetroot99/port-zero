import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import {
  CONTINUUM_CAPABILITY_PROTOCOL,
  CONTINUUM_EVENT_PROTOCOL,
  CONTINUUM_INHABITANT_PROTOCOL,
  CONTINUUM_MESSAGE_PROTOCOL,
  CONTINUUM_BUDGET_PROTOCOL,
  CONTINUUM_VERSION,
  type BudgetAccount,
  type CapabilityRequest,
  type CapabilityRequestKind,
  type CapabilityRequestStatus,
  type ContinuumEvent,
  type ContinuumMessage,
  type ContinuumState,
  type InhabitantRecord,
  type InhabitantStatus,
  type PublicProject,
  type PublicWorld,
} from "./types";

export class BudgetExceededError extends Error {
  readonly code = "budget_exceeded";
}

export interface ContinuumStoreOptions {
  root?: string;
  globalTokenLimit?: number;
  globalUsdLimit?: number;
  inhabitantTokenLimit?: number;
  inhabitantUsdLimit?: number;
  periodDays?: number;
}

export interface CreateInhabitantInput {
  id?: string;
  name: string;
  habitatId: string;
  model?: { provider: string; model: string; effort: string };
  metadata?: Record<string, string>;
  paused?: boolean;
}

export interface CreateInhabitantResult {
  inhabitant: InhabitantRecord;
  token: string;
}

export interface MessageInput {
  from: string;
  to: string;
  subject: string;
  body: string;
  thread?: string;
  requestId?: string;
}

export class MessageConflictError extends Error {}

function requestMessageId(from: string, requestId: string): string {
  return `msg-${sha256(JSON.stringify([from, validId(requestId, "Request ID")]))}`;
}

export interface CapabilityRequestInput {
  inhabitantId: string;
  title: string;
  kind: CapabilityRequestKind;
  limitation: string;
  purpose: string;
  implementation: string;
  estimatedCost: string;
  permissions: string[];
  risks: string[];
  research: string[];
}

export interface BudgetReservation {
  inhabitantId: string;
  estimatedTokens: number;
  estimatedUsd: number;
}

export interface WorldExtras {
  host: string;
  processStartedAt: string;
  supervisor: "running" | "stopped";
  projects: PublicProject[];
  services: number;
  artifacts: number;
  externalActions: number;
  externalAuthorized: number;
  activeLeases: number;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function atomicWrite(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${process.pid}`;
  writeFileSync(temporary, content, "utf8");
  renameSync(temporary, path);
}

function readJson<T>(path: string, fallback: T): T {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function writeJson(path: string, value: unknown): void {
  atomicWrite(path, `${JSON.stringify(value, null, 2)}\n`);
}

function appendLine(path: string, line: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const descriptor = openSync(path, "a");
  try {
    writeSync(descriptor, `${line}\n`);
    fsyncSync(descriptor);
  } finally {
    closeSync(descriptor);
  }
}

function eventHash(event: Omit<ContinuumEvent, "hash">): string {
  return sha256(JSON.stringify(event));
}

function validText(value: string, field: string, max: number): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error(`${field} is required.`);
  if (trimmed.length > max) throw new Error(`${field} exceeds ${max} characters.`);
  return trimmed;
}

function validId(value: string, field: string): string {
  const trimmed = value.trim();
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,79}$/.test(trimmed)) {
    throw new Error(`${field} must be 1-80 letters, digits, dots, underscores, or hyphens.`);
  }
  return trimmed;
}

function validStringList(values: string[], field: string, maxItems = 20): string[] {
  if (values.length > maxItems) throw new Error(`${field} exceeds ${maxItems} entries.`);
  return values.map((value) => validText(value, field, 200));
}

export class ContinuumStore {
  readonly root: string;
  readonly eventsPath: string;
  readonly statePath: string;
  readonly inhabitantsPath: string;
  readonly messagesPath: string;
  readonly capabilityRequestsPath: string;
  readonly budgetsPath: string;
  readonly globalTokenLimit: number;
  readonly globalUsdLimit: number;
  readonly inhabitantTokenLimit: number;
  readonly inhabitantUsdLimit: number;
  readonly periodDays: number;
  private state: ContinuumState;
  private inhabitants: InhabitantRecord[];
  private messages: ContinuumMessage[];
  private capabilityRequests: CapabilityRequest[];
  private budgets: BudgetAccount[];
  private events: ContinuumEvent[];

  constructor(options: ContinuumStoreOptions = {}) {
    this.root = resolve(options.root ?? ".portzero-continuum");
    this.eventsPath = resolve(this.root, "events.jsonl");
    this.statePath = resolve(this.root, "state.json");
    this.inhabitantsPath = resolve(this.root, "inhabitants.json");
    this.messagesPath = resolve(this.root, "messages.json");
    this.capabilityRequestsPath = resolve(this.root, "capability-requests.json");
    this.budgetsPath = resolve(this.root, "budgets.json");
    this.globalTokenLimit = options.globalTokenLimit ?? 5_000_000;
    this.globalUsdLimit = options.globalUsdLimit ?? 100;
    this.inhabitantTokenLimit = options.inhabitantTokenLimit ?? 1_000_000;
    this.inhabitantUsdLimit = options.inhabitantUsdLimit ?? 25;
    this.periodDays = options.periodDays ?? 30;
    mkdirSync(this.root, { recursive: true });
    this.events = this.loadEvents();
    this.state = this.loadState();
    this.inhabitants = readJson<InhabitantRecord[]>(this.inhabitantsPath, []);
    this.messages = readJson<ContinuumMessage[]>(this.messagesPath, []);
    this.capabilityRequests = readJson<CapabilityRequest[]>(this.capabilityRequestsPath, []);
    this.budgets = readJson<BudgetAccount[]>(this.budgetsPath, []);
    this.persistDerived();
  }

  private loadEvents(): ContinuumEvent[] {
    if (!existsSync(this.eventsPath)) return [];
    const lines = readFileSync(this.eventsPath, "utf8").trim().split("\n").filter(Boolean);
    const events: ContinuumEvent[] = [];
    let previous = "";
    for (const [index, line] of lines.entries()) {
      const event = JSON.parse(line) as ContinuumEvent;
      if (event.format !== CONTINUUM_EVENT_PROTOCOL) throw new Error(`Event ${index + 1} has an unknown format.`);
      if (event.prevHash !== previous) throw new Error(`Event ${index + 1} breaks the causal chain.`);
      const expected = eventHash({ ...event, hash: undefined } as Omit<ContinuumEvent, "hash">);
      if (event.hash !== expected) throw new Error(`Event ${index + 1} failed its hash check.`);
      previous = event.hash;
      events.push(event);
    }
    return events;
  }

  private loadState(): ContinuumState {
    const existing = readJson<ContinuumState | undefined>(this.statePath, undefined);
    if (existing) {
      // The event log is authoritative. A crash between appending an event and
      // writing state.json must not make a valid chain look corrupt on restart.
      if (existing.eventCount !== this.events.length || existing.lastEventHash !== (this.events.at(-1)?.hash ?? "")) {
        existing.eventCount = this.events.length;
        existing.lastEventHash = this.events.at(-1)?.hash ?? "";
        existing.recoveryCount += 1;
        existing.restartCount += 1;
        existing.updatedAt = new Date().toISOString();
        writeJson(this.statePath, existing);
      }
      return existing;
    }
    const now = new Date().toISOString();
    return {
      format: "portzero.continuum/1",
      version: CONTINUUM_VERSION,
      createdAt: now,
      updatedAt: now,
      eventCount: this.events.length,
      lastEventHash: this.events.at(-1)?.hash ?? "",
      globalTokenLimit: this.globalTokenLimit,
      globalTokensUsed: 0,
      globalUsdLimit: this.globalUsdLimit,
      globalUsdUsed: 0,
      recoveryCount: 0,
      restartCount: 0,
    };
  }

  private persistDerived(): void {
    writeJson(this.statePath, this.state);
    writeJson(this.inhabitantsPath, this.inhabitants);
    writeJson(this.messagesPath, this.messages);
    writeJson(this.capabilityRequestsPath, this.capabilityRequests);
    writeJson(this.budgetsPath, this.budgets);
  }

  appendEvent(type: string, actor: string, data: Record<string, unknown>, subject?: string): ContinuumEvent {
    const now = new Date().toISOString();
    const base = {
      format: CONTINUUM_EVENT_PROTOCOL as typeof CONTINUUM_EVENT_PROTOCOL,
      version: CONTINUUM_VERSION,
      id: `evt-${randomBytes(8).toString("hex")}`,
      at: now,
      type,
      actor,
      subject,
      data,
      prevHash: this.state.lastEventHash,
    };
    const event: ContinuumEvent = { ...base, hash: eventHash(base) };
    appendLine(this.eventsPath, JSON.stringify(event));
    this.events.push(event);
    this.state.eventCount += 1;
    this.state.lastEventHash = event.hash;
    this.state.updatedAt = now;
    writeJson(this.statePath, this.state);
    return event;
  }

  private record(type: string, actor: string, data: Record<string, unknown>, subject?: string): ContinuumEvent {
    return this.appendEvent(type, actor, data, subject);
  }

  verify(): { ok: boolean; eventCount: number; lastEventHash: string } {
    let previous = "";
    for (const event of this.events) {
      if (event.prevHash !== previous) return { ok: false, eventCount: this.events.length, lastEventHash: this.state.lastEventHash };
      const expected = eventHash({ ...event, hash: undefined } as Omit<ContinuumEvent, "hash">);
      if (event.hash !== expected) return { ok: false, eventCount: this.events.length, lastEventHash: this.state.lastEventHash };
      previous = event.hash;
    }
    return {
      ok: previous === this.state.lastEventHash && this.events.length === this.state.eventCount,
      eventCount: this.events.length,
      lastEventHash: this.state.lastEventHash,
    };
  }

  eventWindow(offset: number, hash: string) {
    if (offset > this.events.length || (offset ? this.events[offset - 1]?.hash : "") !== hash) return undefined;
    const events = this.events.slice(offset, offset + 250);
    const next = offset + events.length;
    return { events, offset: next, hash: events.at(-1)?.hash ?? hash, more: next < this.events.length };
  }

  eventsSince(limit = 100): ContinuumEvent[] {
    return this.events.slice(-Math.min(Math.max(limit, 1), 1_000));
  }

  eventCount(type?: string, subject?: string): number {
    return this.events.filter((event) => (!type || event.type === type) && (!subject || event.subject === subject)).length;
  }

  get stateView(): ContinuumState {
    return this.state;
  }

  listInhabitants(): InhabitantRecord[] {
    return this.inhabitants.slice();
  }

  getInhabitant(id: string): InhabitantRecord {
    const inhabitant = this.inhabitants.find((entry) => entry.id === id);
    if (!inhabitant) throw new Error(`Inhabitant ${id} does not exist.`);
    return inhabitant;
  }

  authenticate(token: string): InhabitantRecord | undefined {
    if (!token) return undefined;
    const digest = Buffer.from(sha256(token), "hex");
    for (const inhabitant of this.inhabitants) {
      if (inhabitant.status === "retired") continue;
      const expected = Buffer.from(inhabitant.tokenHash, "hex");
      if (expected.length === digest.length && timingSafeEqual(expected, digest)) return inhabitant;
    }
    return undefined;
  }

  createInhabitant(input: CreateInhabitantInput): CreateInhabitantResult {
    const id = validId(input.id ?? `I-${String(this.inhabitants.length + 1).padStart(3, "0")}`, "Inhabitant id");
    if (this.inhabitants.some((entry) => entry.id === id)) throw new Error(`Inhabitant ${id} already exists.`);
    const name = validText(input.name, "Name", 80);
    const habitatId = validId(input.habitatId, "Habitat id");
    const token = `pz_${randomBytes(24).toString("hex")}`;
    const now = new Date().toISOString();
    const budget: BudgetAccount = {
      format: CONTINUUM_BUDGET_PROTOCOL,
      version: CONTINUUM_VERSION,
      id: `budget-${id}`,
      inhabitantId: id,
      periodStart: now,
      periodEnd: new Date(Date.now() + this.periodDays * 86_400_000).toISOString(),
      tokenLimit: this.inhabitantTokenLimit,
      tokensUsed: 0,
      usdLimit: this.inhabitantUsdLimit,
      usdUsed: 0,
      status: "active",
      updatedAt: now,
    };
    const inhabitant: InhabitantRecord = {
      format: CONTINUUM_INHABITANT_PROTOCOL,
      version: CONTINUUM_VERSION,
      id,
      name,
      createdAt: now,
      updatedAt: now,
      status: input.paused ? "paused" : "active",
      habitatId,
      tokenHash: sha256(token),
      model: input.model ?? {
        provider: process.env.PORTZERO_MODEL_PROVIDER ?? "openai-compatible",
        model: process.env.PORTZERO_MODEL_ID ?? "unspecified",
        effort: process.env.PORTZERO_MODEL_EFFORT ?? "low",
      },
      budgetId: budget.id,
      metadata: input.metadata ?? {},
    };
    this.inhabitants.push(inhabitant);
    this.budgets.push(budget);
    writeJson(this.inhabitantsPath, this.inhabitants);
    writeJson(this.budgetsPath, this.budgets);
    this.record("inhabitant.created", "operator", {
      inhabitantId: id,
      name,
      habitatId,
      model: { provider: inhabitant.model.provider, model: inhabitant.model.model },
    }, id);
    return { inhabitant, token };
  }

  setInhabitantStatus(id: string, status: InhabitantStatus): InhabitantRecord {
    const inhabitant = this.getInhabitant(id);
    inhabitant.status = status;
    inhabitant.updatedAt = new Date().toISOString();
    writeJson(this.inhabitantsPath, this.inhabitants);
    this.record("inhabitant.status", "operator", { inhabitantId: id, status }, id);
    return inhabitant;
  }

  createMessage(input: MessageInput): ContinuumMessage {
    const from = this.getInhabitant(input.from).id;
    const to = input.to === "all" ? "all" : this.getInhabitant(input.to).id;
    if (from === to) throw new Error("An inhabitant cannot send a message to itself.");
    const subject = validText(input.subject, "Subject", 200);
    const body = validText(input.body, "Message body", 8_000);
    const messageId = input.requestId === undefined ? `msg-${randomBytes(8).toString("hex")}` :
      requestMessageId(from, input.requestId);
    const prior = input.requestId === undefined ? undefined : this.messages.find((item) => item.id === messageId);
    if (prior && (prior.to !== to || prior.subject !== subject || prior.body !== body ||
      (input.thread !== undefined && prior.thread !== input.thread))) throw new MessageConflictError("Message request ID already used for different content.");
    if (prior?.causalEventId) return prior;
    const message: ContinuumMessage = prior ?? {
      format: CONTINUUM_MESSAGE_PROTOCOL,
      version: CONTINUUM_VERSION,
      id: messageId,
      at: new Date().toISOString(),
      from,
      to,
      thread: validId(input.thread ?? `thread-${randomBytes(4).toString("hex")}`, "Thread"),
      subject,
      body,
      readBy: [],
    };
    if (!prior) {
      this.messages.push(message);
      writeJson(this.messagesPath, this.messages);
    }
    const recorded = prior && this.events.find((event) => event.type === "message.sent" && event.data.messageId === messageId);
    const event = recorded || this.record("message.sent", from, {
      messageId: message.id,
      to,
      subject,
      thread: message.thread,
    }, to);
    message.causalEventId = event.id;
    writeJson(this.messagesPath, this.messages);
    return message;
  }

  listMessages(inhabitantId: string, options: { box?: "inbox" | "sent" | "all"; unreadOnly?: boolean; limit?: number; thread?: string } = {}): ContinuumMessage[] {
    const id = this.getInhabitant(inhabitantId).id;
    const box = options.box ?? "inbox";
    return this.messages
      .filter((message) => (box === "all" ? message.from === id || message.to === id || message.to === "all" : box === "sent" ? message.from === id : message.to === id || message.to === "all"))
      .filter((message) => !options.unreadOnly || !message.readBy.includes(id))
      .filter((message) => options.thread === undefined || message.thread === options.thread)
      .slice(-Math.min(Math.max(options.limit ?? 20, 1), 100));
  }

  messageForRequest(from: string, requestId: string): ContinuumMessage | undefined {
    const id = requestMessageId(from, requestId);
    return this.messages.find((message) => message.id === id);
  }

  markMessageRead(inhabitantId: string, messageId: string): ContinuumMessage {
    const id = this.getInhabitant(inhabitantId).id;
    const message = this.messages.find((entry) => entry.id === messageId);
    if (!message) throw new Error(`Message ${messageId} does not exist.`);
    if (message.to !== id && message.to !== "all") throw new Error("Only a recipient can mark a message read.");
    if (!message.readBy.includes(id)) {
      message.readBy.push(id);
      writeJson(this.messagesPath, this.messages);
      this.record("message.read", id, { messageId, thread: message.thread }, id);
    }
    return message;
  }

  createCapabilityRequest(input: CapabilityRequestInput): CapabilityRequest {
    const inhabitantId = this.getInhabitant(input.inhabitantId).id;
    if (!["capability", "resource", "permission", "integration"].includes(input.kind)) {
      throw new Error("Capability request kind must be capability, resource, permission, or integration.");
    }
    const now = new Date().toISOString();
    const request: CapabilityRequest = {
      format: CONTINUUM_CAPABILITY_PROTOCOL,
      version: CONTINUUM_VERSION,
      id: `cap-${randomBytes(8).toString("hex")}`,
      at: now,
      updatedAt: now,
      inhabitantId,
      title: validText(input.title, "Title", 160),
      kind: input.kind,
      limitation: validText(input.limitation, "Limitation", 2_000),
      purpose: validText(input.purpose, "Purpose", 2_000),
      implementation: validText(input.implementation, "Implementation", 4_000),
      estimatedCost: validText(input.estimatedCost, "Estimated cost", 500),
      permissions: validStringList(input.permissions, "Permissions"),
      risks: validStringList(input.risks, "Risks"),
      research: validStringList(input.research, "Research"),
      status: "proposed",
      eventId: "",
    };
    this.capabilityRequests.push(request);
    writeJson(this.capabilityRequestsPath, this.capabilityRequests);
    const event = this.record("capability.requested", inhabitantId, {
      requestId: request.id,
      title: request.title,
      kind: request.kind,
      estimatedCost: request.estimatedCost,
    }, inhabitantId);
    request.eventId = event.id;
    writeJson(this.capabilityRequestsPath, this.capabilityRequests);
    return request;
  }

  listCapabilityRequests(options: { inhabitantId?: string; status?: CapabilityRequestStatus } = {}): CapabilityRequest[] {
    return this.capabilityRequests
      .filter((request) => !options.inhabitantId || request.inhabitantId === options.inhabitantId)
      .filter((request) => !options.status || request.status === options.status)
      .slice();
  }

  getCapabilityRequest(id: string): CapabilityRequest {
    const request = this.capabilityRequests.find((entry) => entry.id === id);
    if (!request) throw new Error(`Capability request ${id} does not exist.`);
    return request;
  }

  decideCapabilityRequest(
    id: string,
    decision: { reviewer: string; status: "under_review" | "approved" | "rejected" | "implemented"; note: string },
  ): CapabilityRequest {
    const request = this.capabilityRequests.find((entry) => entry.id === id);
    if (!request) throw new Error(`Capability request ${id} does not exist.`);
    if (request.status === "implemented") throw new Error("Implemented requests are closed.");
    if (decision.status === "under_review" && request.status !== "proposed") throw new Error("Only proposed requests can be reviewed.");
    if ((decision.status === "approved" || decision.status === "rejected") && request.status !== "proposed" && request.status !== "under_review") {
      throw new Error("Only proposed or under-review requests can be decided.");
    }
    if (decision.status === "implemented" && request.status !== "approved") throw new Error("Only approved requests can be implemented.");
    const reviewer = validText(decision.reviewer, "Reviewer", 80);
    const independent = reviewer !== request.inhabitantId;
    if ((decision.status === "approved" || decision.status === "implemented") && !independent) {
      throw new Error("An inhabitant cannot independently approve or implement its own capability request.");
    }
    if ((decision.status === "approved" || decision.status === "rejected" || decision.status === "implemented") && decision.note.trim().length < 8) {
      throw new Error("A decision note of at least 8 characters is required.");
    }
    request.status = decision.status;
    request.updatedAt = new Date().toISOString();
    request.decision =
      decision.status === "under_review"
        ? undefined
        : {
            at: request.updatedAt,
            reviewer,
            status: decision.status,
            note: validText(decision.note, "Decision note", 2_000),
            independent,
          };
    writeJson(this.capabilityRequestsPath, this.capabilityRequests);
    this.record("capability.decided", "operator", {
      requestId: request.id,
      inhabitantId: request.inhabitantId,
      status: request.status,
      reviewer: request.decision?.reviewer ?? decision.reviewer,
      note: request.decision?.note ?? decision.note,
      independent,
    }, request.inhabitantId);
    return request;
  }

  getBudget(inhabitantId: string): BudgetAccount {
    const id = this.getInhabitant(inhabitantId).id;
    const budget = this.budgets.find((entry) => entry.inhabitantId === id);
    if (!budget) throw new Error(`Budget for ${id} does not exist.`);
    return budget;
  }

  budgetStatus(inhabitantId: string): {
    inhabitantId: string;
    tokenLimit: number;
    tokensUsed: number;
    tokenRemaining: number;
    usdLimit: number;
    usdUsed: number;
    usdRemaining: number;
    globalTokenLimit: number;
    globalTokensUsed: number;
    globalTokenRemaining: number;
    status: BudgetAccount["status"];
  } {
    const budget = this.getBudget(inhabitantId);
    return {
      inhabitantId,
      tokenLimit: budget.tokenLimit,
      tokensUsed: budget.tokensUsed,
      tokenRemaining: Math.max(0, budget.tokenLimit - budget.tokensUsed),
      usdLimit: budget.usdLimit,
      usdUsed: budget.usdUsed,
      usdRemaining: Math.max(0, budget.usdLimit - budget.usdUsed),
      globalTokenLimit: this.state.globalTokenLimit,
      globalTokensUsed: this.state.globalTokensUsed,
      globalTokenRemaining: Math.max(0, this.state.globalTokenLimit - this.state.globalTokensUsed),
      status: budget.status,
    };
  }

  hasBudget(inhabitantId: string, estimatedTokens: number): boolean {
    const status = this.budgetStatus(inhabitantId);
    return status.status === "active" && status.tokenRemaining >= estimatedTokens && status.globalTokenRemaining >= estimatedTokens;
  }

  reserveBudget(inhabitantId: string, estimatedTokens: number, estimatedUsd = 0): BudgetReservation {
    const budget = this.getBudget(inhabitantId);
    if (budget.status !== "active") throw new BudgetExceededError(`Budget for ${inhabitantId} is ${budget.status}.`);
    if (estimatedTokens < 0 || estimatedUsd < 0) throw new Error("Budget estimates cannot be negative.");
    if (this.state.globalTokensUsed + estimatedTokens > this.state.globalTokenLimit) {
      throw new BudgetExceededError("Global token budget exhausted.");
    }
    if (this.state.globalUsdUsed + estimatedUsd > this.state.globalUsdLimit) {
      throw new BudgetExceededError("Global spending budget exhausted.");
    }
    if (budget.tokensUsed + estimatedTokens > budget.tokenLimit) {
      throw new BudgetExceededError(`Token budget for ${inhabitantId} exhausted.`);
    }
    if (budget.usdUsed + estimatedUsd > budget.usdLimit) {
      throw new BudgetExceededError(`Spending budget for ${inhabitantId} exhausted.`);
    }
    this.state.globalTokensUsed += estimatedTokens;
    this.state.globalUsdUsed += estimatedUsd;
    budget.tokensUsed += estimatedTokens;
    budget.usdUsed += estimatedUsd;
    budget.updatedAt = new Date().toISOString();
    writeJson(this.budgetsPath, this.budgets);
    writeJson(this.statePath, this.state);
    return { inhabitantId, estimatedTokens, estimatedUsd };
  }

  settleBudget(reservation: BudgetReservation, actualTokens: number, actualUsd = 0): BudgetAccount {
    const budget = this.getBudget(reservation.inhabitantId);
    this.state.globalTokensUsed += actualTokens - reservation.estimatedTokens;
    this.state.globalUsdUsed += actualUsd - reservation.estimatedUsd;
    budget.tokensUsed += actualTokens - reservation.estimatedTokens;
    budget.usdUsed += actualUsd - reservation.estimatedUsd;
    this.state.globalTokensUsed = Math.max(0, this.state.globalTokensUsed);
    this.state.globalUsdUsed = Math.max(0, this.state.globalUsdUsed);
    budget.tokensUsed = Math.max(0, budget.tokensUsed);
    budget.usdUsed = Math.max(0, budget.usdUsed);
    budget.updatedAt = new Date().toISOString();
    if (budget.tokensUsed > budget.tokenLimit || budget.usdUsed > budget.usdLimit) {
      budget.status = "suspended";
    }
    writeJson(this.budgetsPath, this.budgets);
    writeJson(this.statePath, this.state);
    return budget;
  }

  publicWorld(extras: WorldExtras): PublicWorld {
    const now = Date.now();
    const activeInhabitants = this.inhabitants.filter((entry) => entry.status === "active").length;
    const openCapabilityRequests = this.capabilityRequests.filter((entry) => entry.status === "proposed" || entry.status === "under_review").length;
    const activeProjects = extras.projects.filter((entry) => entry.status === "active").length;
    return {
      format: "portzero.world/1",
      version: CONTINUUM_VERSION,
      generatedAt: new Date().toISOString(),
      availability: {
        mode: extras.supervisor === "running" ? "continuous" : "bounded",
        supervisor: extras.supervisor,
        processStartedAt: extras.processStartedAt,
        uptimeSeconds: Math.max(0, Math.floor((now - new Date(extras.processStartedAt).getTime()) / 1_000)),
        host: extras.host,
        recoveryCount: this.state.recoveryCount,
        restartCount: this.state.restartCount,
      },
      inhabitants: this.inhabitants.map((entry) => ({
        id: entry.id,
        name: entry.name,
        status: entry.status,
        habitatId: entry.habitatId,
        createdAt: entry.createdAt,
        model: { provider: entry.model.provider, model: entry.model.model },
      })),
      counts: {
        inhabitants: this.inhabitants.length,
        activeInhabitants,
        projects: extras.projects.length,
        activeProjects,
        services: extras.services,
        artifacts: extras.artifacts,
        messages: this.messages.length,
        capabilityRequests: this.capabilityRequests.length,
        openCapabilityRequests,
      },
      projects: extras.projects.slice().sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
      budgets: {
        global: {
          tokenLimit: this.state.globalTokenLimit,
          tokensUsed: this.state.globalTokensUsed,
          usdLimit: this.state.globalUsdLimit,
          usdUsed: this.state.globalUsdUsed,
        },
        inhabitants: this.budgets.map((entry) => ({
          id: entry.inhabitantId,
          tokenLimit: entry.tokenLimit,
          tokensUsed: entry.tokensUsed,
          usdLimit: entry.usdLimit,
          usdUsed: entry.usdUsed,
        })),
      },
      capabilityRequests: this.capabilityRequests.map((entry) => ({
        id: entry.id,
        inhabitantId: entry.inhabitantId,
        title: entry.title,
        kind: entry.kind,
        status: entry.status,
        at: entry.at,
      })),
      recentEvents: this.events.slice(-20).map((entry) => ({
        id: entry.id,
        at: entry.at,
        type: entry.type,
        actor: entry.actor,
        subject: entry.subject,
      })),
      boundaries: {
        externalActions: extras.externalActions,
        externalAuthorized: extras.externalAuthorized,
        activeLeases: extras.activeLeases,
        publicReadOnly: true,
        modelAuthority: "none",
      },
    };
  }

  markRecovery(): void {
    this.state.recoveryCount += 1;
    this.state.restartCount += 1;
    this.state.updatedAt = new Date().toISOString();
    writeJson(this.statePath, this.state);
    this.record("runtime.recovered", "host", { recoveryCount: this.state.recoveryCount });
  }

  markStarted(): void {
    this.state.restartCount += 1;
    this.state.updatedAt = new Date().toISOString();
    writeJson(this.statePath, this.state);
    this.record("runtime.started", "host", { restartCount: this.state.restartCount });
  }
}
