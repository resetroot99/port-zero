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
import { CAPABILITY_PERMISSION_POLICY, assertCapabilityPermissions, assertGrantedWithinRequested } from "./capability-policy";
import {
  CONTINUUM_CAPABILITY_PROTOCOL,
  CONTINUUM_EVENT_PROTOCOL,
  CONTINUUM_INHABITANT_PROTOCOL,
  CONTINUUM_MESSAGE_PROTOCOL,
  CONTINUUM_BUDGET_PROTOCOL,
  CONTINUUM_EXPERIMENT_PROTOCOL,
  CONTINUUM_VERSION,
  type BudgetAccount,
  type CapabilityRequest,
  type CapabilityRequestKind,
  type CapabilityRequestStatus,
  type ContinuumExperiment,
  type ContinuumEvent,
  type ContinuumMessage,
  type ContinuumState,
  type ExperimentView,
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
  /** When true, no model call is allowed unless an experiment is running. */
  requireExperiment?: boolean;
  /** Default duration used by the operator console if none is supplied. */
  experimentHours?: number;
  /** Default hard cap used by the operator console if none is supplied. */
  experimentUsdLimit?: number;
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

export interface HumanMessageInput {
  humanId: string;
  humanName: string;
  to: string;
  subject: string;
  body: string;
  thread?: string;
  idempotencyKey: string;
}

export interface HumanReplyInput {
  fromInhabitantId: string;
  humanId: string;
  humanName?: string;
  subject: string;
  body: string;
  thread?: string;
  requestId?: string;
}

export interface HumanPresenceInput {
  humanId: string;
  humanName: string;
  state: "entered" | "left";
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

const HUMAN_PREFIX = "human.";

function validHumanId(value: string): string {
  const trimmed = value.trim();
  // The full address must fit the 80-character portzero.message/1 identifier
  // limit: "human." is six characters.
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,71}$/.test(trimmed)) {
    throw new Error("Human id must be 1-72 letters, digits, dots, underscores, or hyphens.");
  }
  return trimmed;
}

function humanAddress(id: string): string {
  return `${HUMAN_PREFIX}${validHumanId(id)}`;
}

function validIdempotencyKey(value: string): string {
  const trimmed = value.trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$/.test(trimmed)) {
    throw new Error("Idempotency key must be 16-128 URL-safe characters.");
  }
  return trimmed;
}

export class ContinuumStore {
  readonly root: string;
  readonly eventsPath: string;
  readonly statePath: string;
  readonly inhabitantsPath: string;
  readonly messagesPath: string;
  readonly capabilityRequestsPath: string;
  readonly budgetsPath: string;
  readonly experimentPath: string;
  readonly globalTokenLimit: number;
  readonly globalUsdLimit: number;
  readonly inhabitantTokenLimit: number;
  readonly inhabitantUsdLimit: number;
  readonly periodDays: number;
  readonly requireExperiment: boolean;
  readonly experimentHours: number;
  readonly experimentUsdLimit: number;
  private state: ContinuumState;
  private inhabitants: InhabitantRecord[];
  private messages: ContinuumMessage[];
  private capabilityRequests: CapabilityRequest[];
  private budgets: BudgetAccount[];
  private experiment?: ContinuumExperiment;
  private events: ContinuumEvent[];

  constructor(options: ContinuumStoreOptions = {}) {
    this.root = resolve(options.root ?? ".portzero-continuum");
    this.eventsPath = resolve(this.root, "events.jsonl");
    this.statePath = resolve(this.root, "state.json");
    this.inhabitantsPath = resolve(this.root, "inhabitants.json");
    this.messagesPath = resolve(this.root, "messages.json");
    this.capabilityRequestsPath = resolve(this.root, "capability-requests.json");
    this.budgetsPath = resolve(this.root, "budgets.json");
    this.experimentPath = resolve(this.root, "experiment.json");
    this.globalTokenLimit = options.globalTokenLimit ?? 5_000_000;
    this.globalUsdLimit = options.globalUsdLimit ?? 100;
    this.inhabitantTokenLimit = options.inhabitantTokenLimit ?? 1_000_000;
    this.inhabitantUsdLimit = options.inhabitantUsdLimit ?? 25;
    this.periodDays = options.periodDays ?? 30;
    this.requireExperiment = options.requireExperiment ?? false;
    this.experimentHours = Math.min(Math.max(options.experimentHours ?? 168, 1), 720);
    this.experimentUsdLimit = Math.max(0.01, options.experimentUsdLimit ?? 3);
    mkdirSync(this.root, { recursive: true });
    this.events = this.loadEvents();
    this.state = this.loadState();
    this.inhabitants = readJson<InhabitantRecord[]>(this.inhabitantsPath, []);
    this.messages = readJson<ContinuumMessage[]>(this.messagesPath, []);
    this.capabilityRequests = readJson<CapabilityRequest[]>(this.capabilityRequestsPath, []);
    this.budgets = readJson<BudgetAccount[]>(this.budgetsPath, []);
    this.experiment = readJson<ContinuumExperiment | undefined>(this.experimentPath, undefined);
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
    if (this.experiment) writeJson(this.experimentPath, this.experiment);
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

  providerWeight(id: string): number | undefined {
    const weight = this.state.providerWeights?.[id];
    return typeof weight === "number" && Number.isFinite(weight) ? weight : undefined;
  }

  setProviderWeight(id: string, weight: number): void {
    this.state.providerWeights = { ...(this.state.providerWeights ?? {}), [id]: weight };
    this.record("provider.weight_changed", "operator", { providerId: id, weight });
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

  /**
   * Replace only the credential digest for an existing identity. The id,
   * name, creation time, habitat, model, budget and metadata are unchanged.
   * This is recovery from a lost token, not creation of a replacement person.
   * The plaintext token is returned once and is never persisted.
   */
  rotateInhabitantToken(id: string): { inhabitant: InhabitantRecord; token: string; eventId: string } {
    const inhabitant = this.getInhabitant(id);
    if (inhabitant.status === "retired") throw new Error(`Inhabitant ${id} is retired and cannot receive a new credential.`);
    const token = `pz_${randomBytes(24).toString("hex")}`;
    inhabitant.tokenHash = sha256(token);
    inhabitant.updatedAt = new Date().toISOString();
    writeJson(this.inhabitantsPath, this.inhabitants);
    const event = this.record("inhabitant.credential_rotated", "operator", {
      inhabitantId: id,
      credentialFingerprint: sha256(inhabitant.tokenHash).slice(0, 16),
      reason: "operator recovery; identity preserved",
    }, id);
    return { inhabitant, token, eventId: event.id };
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

  /**
   * Record a message from an authenticated human. The SRP bridge authenticates
   * the human upstream; this method only enforces the durable store contract
   * and replay safety. The `human.` namespace is not a bearer credential.
   */
  createHumanMessage(input: HumanMessageInput): { message: ContinuumMessage; duplicate: boolean } {
    const from = humanAddress(input.humanId);
    const to = input.to === "all" ? "all" : this.getInhabitant(input.to).id;
    const subject = validText(input.subject, "Subject", 200);
    const body = validText(input.body, "Message body", 8_000);
    const idempotencyKey = validIdempotencyKey(input.idempotencyKey);
    const duplicate = this.messages.find(
      (message) => message.from === from && message.idempotencyKey === idempotencyKey,
    );
    if (duplicate) return { message: duplicate, duplicate: true };
    const message: ContinuumMessage = {
      format: CONTINUUM_MESSAGE_PROTOCOL,
      version: CONTINUUM_VERSION,
      id: `msg-${randomBytes(8).toString("hex")}`,
      at: new Date().toISOString(),
      from,
      to,
      thread: validId(input.thread ?? `thread-${randomBytes(4).toString("hex")}`, "Thread"),
      subject,
      body,
      readBy: [],
      fromKind: "human",
      toKind: to === "all" ? "all" : "inhabitant",
      fromName: validText(input.humanName, "Human name", 80),
      idempotencyKey,
    };
    this.messages.push(message);
    writeJson(this.messagesPath, this.messages);
    const event = this.record("human.message_received", from, {
      messageId: message.id,
      to,
      subject,
      thread: message.thread,
      humanId: validHumanId(input.humanId),
    }, to === "all" ? undefined : to);
    message.causalEventId = event.id;
    writeJson(this.messagesPath, this.messages);
    return { message, duplicate: false };
  }

  /**
   * An inhabitant may reply to a human only after that human has initiated
   * contact. This is a host-enforced consent boundary, not a model policy.
   */
  createReplyToHuman(input: HumanReplyInput): ContinuumMessage {
    const from = this.getInhabitant(input.fromInhabitantId).id;
    const humanId = validHumanId(input.humanId);
    const to = humanAddress(humanId);
    const prior = this.messages.find(
      (message) => message.from === to && (message.to === from || message.to === "all"),
    );
    if (!prior) throw new Error("An inhabitant can reply only to a human who has initiated contact.");
    const subject = validText(input.subject, "Subject", 200);
    const body = validText(input.body, "Message body", 8_000);
    const messageId = input.requestId === undefined ? `msg-${randomBytes(8).toString("hex")}` : requestMessageId(from, input.requestId);
    const existing = input.requestId === undefined ? undefined : this.messages.find(message => message.id === messageId);
    if (existing && (existing.to !== to || existing.subject !== subject || existing.body !== body ||
        (input.thread !== undefined && existing.thread !== input.thread))) throw new MessageConflictError("Message request ID already used for different content.");
    if (existing?.causalEventId) return existing;
    const message: ContinuumMessage = existing ?? {
      format: CONTINUUM_MESSAGE_PROTOCOL,
      version: CONTINUUM_VERSION,
      id: messageId,
      at: new Date().toISOString(),
      from,
      to,
      thread: validId(input.thread ?? prior.thread, "Thread"),
      subject,
      body,
      readBy: [],
      fromKind: "inhabitant",
      toKind: "human",
      toName: input.humanName ? validText(input.humanName, "Human name", 80) : prior.fromName,
    };
    if (!existing) { this.messages.push(message); writeJson(this.messagesPath, this.messages); }
    const recorded = existing && this.events.find(event => event.type === "message.sent" && event.data.messageId === messageId);
    const event = recorded || this.record("message.sent", from, {
      messageId: message.id,
      to,
      subject,
      thread: message.thread,
      humanId,
    }, from);
    message.causalEventId = event.id;
    writeJson(this.messagesPath, this.messages);
    return message;
  }

  listHumanMessages(humanId: string, options: { after?: number; limit?: number } = {}): {
    messages: ContinuumMessage[];
    cursor: number;
    total: number;
  } {
    const address = humanAddress(humanId);
    const after = Math.min(Math.max(Math.trunc(options.after ?? 0), 0), this.messages.length);
    const limit = Math.min(Math.max(Math.trunc(options.limit ?? 50), 1), 200);
    const messages: ContinuumMessage[] = [];
    let cursor = after;
    while (cursor < this.messages.length && messages.length < limit) {
      const message = this.messages[cursor];
      cursor += 1;
      if (message.from === address || message.to === address) messages.push(message);
    }
    return { messages, cursor, total: this.messages.length };
  }

  /**
   * Returns human messages addressed to an inhabitant that the inhabitant's
   * project has not injected yet. The supervisor uses this to wake a resting
   * project immediately instead of waiting for the next continuation timer.
   */
  listUnseenHumanMessages(inhabitantId: string, seen: string[] = [], limit = 20): ContinuumMessage[] {
    const id = this.getInhabitant(inhabitantId).id;
    const known = new Set(seen);
    return this.messages
      .filter((message) => message.fromKind === "human" && (message.to === id || message.to === "all") && !known.has(message.id))
      .slice(-Math.min(Math.max(limit, 1), 100));
  }

  listEventsPage(options: { after?: number; limit?: number } = {}): {
    events: ContinuumEvent[];
    cursor: number;
    total: number;
  } {
    const after = Math.min(Math.max(Math.trunc(options.after ?? 0), 0), this.events.length);
    const limit = Math.min(Math.max(Math.trunc(options.limit ?? 100), 1), 500);
    return {
      events: this.events.slice(after, after + limit),
      cursor: after + Math.min(limit, this.events.length - after),
      total: this.events.length,
    };
  }

  get messageCursor(): number {
    return this.messages.length;
  }

  get eventCursor(): number {
    return this.events.length;
  }

  recordHumanPresence(input: HumanPresenceInput): ContinuumEvent {
    const humanId = validHumanId(input.humanId);
    const name = validText(input.humanName, "Human name", 80);
    if (!["entered", "left"].includes(input.state)) throw new Error("Presence state must be entered or left.");
    return this.record(`human.${input.state}`, humanAddress(humanId), {
      humanId,
      name,
    });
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
      permissions: assertCapabilityPermissions(validStringList(input.permissions, "Permissions")),
      permissionPolicy: CAPABILITY_PERMISSION_POLICY,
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
    decision: {
      reviewer: string;
      status: "under_review" | "approved" | "rejected" | "implemented";
      note: string;
      grantedPermissions?: string[];
    },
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
    const grantedPermissions = decision.status === "approved" || decision.status === "implemented"
      ? assertGrantedWithinRequested(request.permissions, decision.grantedPermissions ?? request.permissions)
      : undefined;
    request.status = decision.status;
    request.updatedAt = new Date().toISOString();
    if (grantedPermissions) request.grantedPermissions = grantedPermissions;
    request.decision =
      decision.status === "under_review"
        ? undefined
        : {
            at: request.updatedAt,
            reviewer,
            status: decision.status,
            note: validText(decision.note, "Decision note", 2_000),
            independent,
            ...(grantedPermissions ? { grantedPermissions } : {}),
          };
    writeJson(this.capabilityRequestsPath, this.capabilityRequests);
    this.record("capability.decided", "operator", {
      requestId: request.id,
      inhabitantId: request.inhabitantId,
      status: request.status,
      reviewer: request.decision?.reviewer ?? decision.reviewer,
      note: request.decision?.note ?? decision.note,
      independent,
      grantedPermissions: request.decision?.grantedPermissions ?? [],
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
    globalUsdLimit: number;
    globalUsdUsed: number;
    globalUsdRemaining: number;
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
      globalUsdLimit: this.state.globalUsdLimit,
      globalUsdUsed: this.state.globalUsdUsed,
      globalUsdRemaining: Math.max(0, this.state.globalUsdLimit - this.state.globalUsdUsed),
      status: budget.status,
    };
  }

  private experimentSpentUsd(): number {
    if (!this.experiment) return 0;
    return Math.max(0, this.state.globalUsdUsed - this.experiment.startGlobalUsdUsed);
  }

  /**
   * Refresh the experiment's time and spending gates. This is called before
   * every reservation and by the status endpoint, so a completed experiment
   * cannot keep spending merely because no model call happened at the exact
   * expiry instant.
   */
  refreshExperiment(): void {
    if (!this.experiment || this.experiment.status !== "running") return;
    const spent = this.experimentSpentUsd();
    if (spent >= this.experiment.hardUsdLimit) {
      this.stopExperiment("hard spending cap reached", "host", true);
      return;
    }
    if (Date.now() >= new Date(this.experiment.endsAt).getTime()) {
      this.stopExperiment("duration elapsed", "host", false);
    }
  }

  experimentStatus(): ExperimentView {
    this.refreshExperiment();
    const experiment = this.experiment;
    const spentUsd = this.experimentSpentUsd();
    const remainingUsd = experiment
      ? Math.max(0, experiment.hardUsdLimit - spentUsd)
      : this.experimentUsdLimit;
    const now = Date.now();
    const elapsedSeconds = experiment
      ? Math.max(0, Math.floor((now - new Date(experiment.startedAt).getTime()) / 1_000))
      : 0;
    const remainingSeconds = experiment
      ? Math.max(0, Math.floor((new Date(experiment.endsAt).getTime() - now) / 1_000))
      : this.experimentHours * 3_600;
    return {
      format: CONTINUUM_EXPERIMENT_PROTOCOL,
      version: CONTINUUM_VERSION,
      configuredHours: this.experimentHours,
      configuredUsdLimit: this.experimentUsdLimit,
      requireExperiment: this.requireExperiment,
      active: experiment?.status === "running",
      experiment,
      spentUsd,
      remainingUsd,
      elapsedSeconds,
      remainingSeconds,
      globalUsdUsed: this.state.globalUsdUsed,
      globalUsdLimit: this.state.globalUsdLimit,
    };
  }

  startExperiment(input: { durationHours?: number; hardUsdLimit?: number } = {}): ContinuumExperiment {
    if (this.experiment?.status === "running") throw new Error("An experiment is already running. Stop it before starting another.");
    const durationHours = Math.trunc(input.durationHours ?? this.experimentHours);
    const hardUsdLimit = Number(input.hardUsdLimit ?? this.experimentUsdLimit);
    if (!Number.isFinite(durationHours) || durationHours < 1 || durationHours > 720) {
      throw new Error("Experiment duration must be between 1 and 720 hours.");
    }
    if (!Number.isFinite(hardUsdLimit) || hardUsdLimit <= 0) throw new Error("Experiment USD limit must be positive.");
    if (hardUsdLimit > this.state.globalUsdLimit) {
      throw new Error("Experiment USD limit cannot exceed the global USD limit.");
    }
    const now = new Date();
    const experiment: ContinuumExperiment = {
      format: CONTINUUM_EXPERIMENT_PROTOCOL,
      version: CONTINUUM_VERSION,
      id: `exp-${randomBytes(6).toString("hex")}`,
      status: "running",
      createdAt: now.toISOString(),
      startedAt: now.toISOString(),
      endsAt: new Date(now.getTime() + durationHours * 3_600_000).toISOString(),
      durationHours,
      hardUsdLimit,
      startGlobalUsdUsed: this.state.globalUsdUsed,
      startGlobalTokensUsed: this.state.globalTokensUsed,
    };
    this.experiment = experiment;
    this.state.globalUsdLimitReached = false;
    writeJson(this.experimentPath, experiment);
    writeJson(this.statePath, this.state);
    this.record("experiment.started", "operator", {
      experimentId: experiment.id,
      durationHours,
      hardUsdLimit,
      endsAt: experiment.endsAt,
      startGlobalUsdUsed: experiment.startGlobalUsdUsed,
    });
    return experiment;
  }

  stopExperiment(reason: string, actor = "operator", suspend = false): ContinuumExperiment {
    if (!this.experiment || this.experiment.status !== "running") throw new Error("No experiment is running.");
    const normalized = validText(reason, "Stop reason", 500);
    const now = new Date().toISOString();
    this.experiment.status = normalized === "duration elapsed" ? "completed" : "stopped";
    this.experiment.stoppedAt = now;
    this.experiment.stopReason = normalized;
    if (suspend) {
      for (const budget of this.budgets) budget.status = "suspended";
    }
    writeJson(this.experimentPath, this.experiment);
    writeJson(this.budgetsPath, this.budgets);
    this.record("experiment.stopped", actor, {
      experimentId: this.experiment.id,
      reason: normalized,
      suspend,
      spentUsd: this.experimentSpentUsd(),
    });
    return this.experiment;
  }

  setBudgetLimits(
    inhabitantId: string,
    input: { tokenLimit?: number; usdLimit?: number; activate?: boolean },
  ): BudgetAccount {
    const budget = this.getBudget(inhabitantId);
    if (input.tokenLimit !== undefined) {
      if (!Number.isFinite(input.tokenLimit) || input.tokenLimit < 0) throw new Error("tokenLimit must be a non-negative number.");
      budget.tokenLimit = Math.trunc(input.tokenLimit);
    }
    if (input.usdLimit !== undefined) {
      if (!Number.isFinite(input.usdLimit) || input.usdLimit < 0) throw new Error("usdLimit must be a non-negative number.");
      budget.usdLimit = input.usdLimit;
    }
    if (input.activate) budget.status = "active";
    if (budget.tokensUsed > budget.tokenLimit || budget.usdUsed > budget.usdLimit) budget.status = "suspended";
    budget.updatedAt = new Date().toISOString();
    writeJson(this.budgetsPath, this.budgets);
    this.record("budget.limits_changed", "operator", {
      inhabitantId,
      tokenLimit: budget.tokenLimit,
      usdLimit: budget.usdLimit,
      status: budget.status,
    }, inhabitantId);
    return budget;
  }

  hasBudget(inhabitantId: string, estimatedTokens: number): boolean {
    this.refreshExperiment();
    if (this.requireExperiment && this.experiment?.status !== "running") return false;
    const status = this.budgetStatus(inhabitantId);
    return status.status === "active" &&
      status.tokenRemaining >= estimatedTokens &&
      status.globalTokenRemaining >= estimatedTokens &&
      status.globalUsdRemaining > 0;
  }

  reserveBudget(inhabitantId: string, estimatedTokens: number, estimatedUsd = 0): BudgetReservation {
    this.refreshExperiment();
    if (this.requireExperiment && this.experiment?.status !== "running") {
      throw new BudgetExceededError("No running experiment. Start the bounded experiment before model calls.");
    }
    const budget = this.getBudget(inhabitantId);
    if (budget.status !== "active") throw new BudgetExceededError(`Budget for ${inhabitantId} is ${budget.status}.`);
    if (estimatedTokens < 0 || estimatedUsd < 0) throw new Error("Budget estimates cannot be negative.");
    if (this.experiment?.status === "running" && this.experimentSpentUsd() + estimatedUsd > this.experiment.hardUsdLimit) {
      throw new BudgetExceededError("Experiment hard spending cap would be exceeded.");
    }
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
    if (this.state.globalUsdUsed > this.state.globalUsdLimit && !this.state.globalUsdLimitReached) {
      this.state.globalUsdLimitReached = true;
      for (const account of this.budgets) account.status = "suspended";
      this.record("budget.global_limit_reached", "host", {
        globalUsdUsed: this.state.globalUsdUsed,
        globalUsdLimit: this.state.globalUsdLimit,
      });
    }
    writeJson(this.budgetsPath, this.budgets);
    writeJson(this.statePath, this.state);
    this.refreshExperiment();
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
