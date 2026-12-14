import type { FrontierProject, FrontierRunSummary } from "../frontier/agent";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import type { InhabitantRecord, PublicProject } from "./types";
import { ContinuumStore } from "./store";

/**
 * The small part of FrontierAgent the supervisor needs. Keeping this explicit
 * makes the scheduler testable without a real Linux habitat and prevents the
 * control plane from depending on a model provider.
 */
export interface SupervisorAgent {
  createProject(input: { inhabitantId: string; habitatId: string; objective?: string; id?: string }): FrontierProject;
  loadProject(id: string): FrontierProject;
  listProjects(): FrontierProject[];
  resumeProject(id: string): FrontierProject;
  step(project: FrontierProject): Promise<FrontierProject>;
  writeEvidence(project: FrontierProject): FrontierRunSummary;
  close?(): Promise<void>;
}

export interface ContinuumSupervisorOptions {
  store: ContinuumStore;
  agentFor: (inhabitant: InhabitantRecord) => SupervisorAgent | Promise<SupervisorAgent>;
  intervalMs?: number;
  maxConcurrent?: number;
  maxRetries?: number;
  retryCooldownMs?: number;
  resumeCooldownMs?: number;
  /** How long a completed project rests before it is reopened for new work. */
  continuationCooldownMs?: number;
  /** Maximum wait when no project is due; event wakeups still run immediately. */
  idleIntervalMs?: number;
  /** When true, human messages wake a resting project immediately. */
  eventDriven?: boolean;
  budgetCheckTokens?: number;
  host?: string;
  processStartedAt?: string;
  services?: () => number;
  artifacts?: () => number;
  externalActions?: () => number;
  externalAuthorized?: () => number;
  activeLeases?: () => number;
  /** Public summaries to show when the supervisor has not loaded projects yet. */
  projectsFallback?: () => PublicProject[];
  onStep?: (inhabitant: InhabitantRecord, project: FrontierProject, summary: FrontierRunSummary) => void;
  onError?: (error: Error, inhabitantId?: string) => void;
  now?: () => number;
  afterCycle?: () => Promise<void>;
}

export interface ContinuumSupervisorStatus {
  format: "portzero.continuum-supervisor/1";
  running: boolean;
  startedAt: string;
  uptimeSeconds: number;
  intervalMs: number;
  maxConcurrent: number;
  continuationCooldownMs: number;
  idleIntervalMs: number;
  eventDriven: boolean;
  cycles: number;
  lastCycleAt?: string;
  lastWakeAt?: string;
  nextCheckAt?: string;
  wakeCount: number;
  inhabitants: number;
  activeInhabitants: number;
  projects: PublicProject[];
  lastError?: string;
}

interface RetryState {
  count: number;
  nextAt: number;
  lastError?: string;
  exhausted?: boolean;
}

const TERMINAL_PAUSES = new Set(["max-steps", "max-model-calls", "max-tokens", "max-wall"]);

function projectIdFor(inhabitantId: string): string {
  return `continuum-${inhabitantId.toLowerCase().replace(/[^a-z0-9._-]+/g, "-")}`;
}

export function toPublicProject(project: FrontierProject): PublicProject {
  return {
    id: project.id,
    inhabitantId: project.inhabitantId,
    habitatId: project.habitatId,
    status: project.status,
    pauseReason: project.pauseReason,
    objective: project.objective,
    objectiveStatus: project.objectiveStatus,
    steps: project.steps.length,
    modelCalls: project.modelCalls,
    inputTokens: project.inputTokens,
    outputTokens: project.outputTokens,
    services: project.services.length,
    artifacts: project.artifacts.length,
    updatedAt: project.updatedAt,
  };
}

/**
 * Read public project summaries without provisioning a habitat or attaching a
 * model. This is for the observation-only control plane, so a stopped
 * supervisor does not make durable projects disappear from the window.
 */
export function publicProjectsFromDisk(frontierRoot: string): PublicProject[] {
  const directory = resolve(frontierRoot, "projects");
  if (!existsSync(directory)) return [];
  return readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .map((name) => JSON.parse(readFileSync(resolve(directory, name), "utf8")) as FrontierProject)
    .filter((project) => project && typeof project.id === "string" && Array.isArray(project.steps))
    .map(toPublicProject);
}

/**
 * A durable, fair, one-step-at-a-time supervisor. It keeps the civilization
 * alive between model calls: paused bounded windows are resumed after a
 * cooldown, failed projects receive a bounded number of retries, and every
 * transition is written to the host-owned causal event log.
 *
 * It is not a claim of 24/7 availability. The systemd/Caddy deployment is the
 * availability boundary; this process is the scheduler inside it.
 */
export class ContinuumSupervisor {
  readonly store: ContinuumStore;
  readonly agentFor: ContinuumSupervisorOptions["agentFor"];
  readonly intervalMs: number;
  readonly maxConcurrent: number;
  readonly maxRetries: number;
  readonly retryCooldownMs: number;
  readonly resumeCooldownMs: number;
  readonly continuationCooldownMs: number;
  readonly idleIntervalMs: number;
  readonly eventDriven: boolean;
  readonly budgetCheckTokens: number;
  readonly host: string;
  readonly processStartedAt: string;
  private readonly services: () => number;
  private readonly artifacts: () => number;
  private readonly externalActions: () => number;
  private readonly externalAuthorized: () => number;
  private readonly activeLeases: () => number;
  private readonly projectsFallback?: () => PublicProject[];
  private readonly onStep?: ContinuumSupervisorOptions["onStep"];
  private readonly onError?: ContinuumSupervisorOptions["onError"];
  private readonly now: () => number;
  private readonly afterCycle?: ContinuumSupervisorOptions["afterCycle"];
  private readonly agents = new Map<string, Promise<SupervisorAgent>>();
  private readonly projects = new Map<string, FrontierProject>();
  private readonly retries = new Map<string, RetryState>();
  private readonly nextResumeAt = new Map<string, number>();
  private readonly budgetSkips = new Map<string, number>();
  private timer?: ReturnType<typeof setTimeout>;
  private ticking?: Promise<void>;
  private loop?: () => Promise<void>;
  private wakeRequested = false;
  private started = false;
  private stopped = false;
  private cycles = 0;
  private lastCycleAt?: string;
  private lastWakeAt?: string;
  private nextCheckAt?: string;
  private wakeCount = 0;
  private lastError?: string;

  private retryCount(projectId: string): number {
    return this.store
      .eventsSince(1_000)
      .filter((event) => event.type === "project.retried" && event.data.projectId === projectId).length;
  }

  constructor(options: ContinuumSupervisorOptions) {
    this.store = options.store;
    this.agentFor = options.agentFor;
    this.intervalMs = options.intervalMs ?? 30_000;
    this.maxConcurrent = Math.max(1, options.maxConcurrent ?? 2);
    this.maxRetries = Math.max(0, options.maxRetries ?? 3);
    this.retryCooldownMs = options.retryCooldownMs ?? 120_000;
    this.resumeCooldownMs = options.resumeCooldownMs ?? 60_000;
    this.continuationCooldownMs = options.continuationCooldownMs ?? 30 * 60_000;
    this.idleIntervalMs = options.idleIntervalMs ?? 5 * 60_000;
    this.eventDriven = options.eventDriven ?? true;
    this.budgetCheckTokens = Math.max(1, options.budgetCheckTokens ?? 2_500);
    this.host = options.host ?? "unknown";
    this.processStartedAt = options.processStartedAt ?? new Date().toISOString();
    this.services = options.services ?? (() => 0);
    this.artifacts = options.artifacts ?? (() => 0);
    this.externalActions = options.externalActions ?? (() => 0);
    this.externalAuthorized = options.externalAuthorized ?? (() => 0);
    this.activeLeases = options.activeLeases ?? (() => 0);
    this.projectsFallback = options.projectsFallback;
    this.onStep = options.onStep;
    this.onError = options.onError;
    this.now = options.now ?? Date.now;
    this.afterCycle = options.afterCycle;
  }

  get running(): boolean {
    return this.started && !this.stopped;
  }

  private agent(inhabitant: InhabitantRecord): Promise<SupervisorAgent> {
    let cached = this.agents.get(inhabitant.id);
    if (!cached) {
      cached = Promise.resolve(this.agentFor(inhabitant));
      this.agents.set(inhabitant.id, cached);
    }
    return cached;
  }

  private async projectFor(inhabitant: InhabitantRecord, agent: SupervisorAgent): Promise<FrontierProject | undefined> {
    const id = projectIdFor(inhabitant.id);
    let project: FrontierProject;
    try {
      project = agent.loadProject(id);
    } catch {
      project = agent.createProject({
        id,
        inhabitantId: inhabitant.id,
        habitatId: inhabitant.habitatId,
      });
      this.store.appendEvent(
        "project.created",
        "host",
        { projectId: project.id, habitatId: inhabitant.habitatId, mode: "continuous" },
        inhabitant.id,
      );
    }
    this.projects.set(inhabitant.id, project);
    return this.recoverOrResume(inhabitant, project, agent);
  }

  private recoverOrResume(
    inhabitant: InhabitantRecord,
    project: FrontierProject,
    agent: SupervisorAgent,
  ): FrontierProject | undefined {
    const now = this.now();
    if (project.status === "active") return project;
    if (project.status === "completed") {
      const unseen = this.store.listUnseenHumanMessages(inhabitant.id, project.seenHumanMessages ?? []);
      const due = unseen.length > 0
        ? now
        : this.nextResumeAt.get(project.id) ?? new Date(project.updatedAt).getTime() + this.continuationCooldownMs;
      if (now < due) {
        this.nextResumeAt.set(project.id, due);
        return undefined;
      }
      const resumed = agent.resumeProject(project.id);
      this.nextResumeAt.delete(project.id);
      this.projects.set(inhabitant.id, resumed);
      this.store.appendEvent(
        unseen.length > 0 ? "project.woken" : "project.continued",
        "host",
        {
          projectId: project.id,
          previousStatus: "completed",
          windowReset: true,
          reason: unseen.length > 0 ? "human.message" : "continuation",
          unseenHumanMessages: unseen.length,
        },
        inhabitant.id,
      );
      return resumed;
    }
    if (project.status === "paused") {
      if (project.pauseReason === "completed") return project;
      if (project.pauseReason && !TERMINAL_PAUSES.has(project.pauseReason)) return project;
      const due = this.nextResumeAt.get(project.id) ?? new Date(project.updatedAt).getTime() + this.resumeCooldownMs;
      if (now < due) {
        this.nextResumeAt.set(project.id, due);
        return undefined;
      }
      const resumed = agent.resumeProject(project.id);
      this.nextResumeAt.delete(project.id);
      this.projects.set(inhabitant.id, resumed);
      this.store.appendEvent(
        "project.resumed",
        "host",
        { projectId: project.id, previousPause: project.pauseReason, windowReset: true },
        inhabitant.id,
      );
      return resumed;
    }
    if (project.status === "failed") {
      const retry = this.retries.get(project.id) ?? {
        count: this.retryCount(project.id),
        nextAt: new Date(project.updatedAt).getTime() + this.retryCooldownMs,
      };
      const unseen = this.store.listUnseenHumanMessages(inhabitant.id, project.seenHumanMessages ?? []);
      if (retry.count >= this.maxRetries && unseen.length === 0) {
        if (!retry.exhausted) {
          retry.exhausted = true;
          this.retries.set(project.id, retry);
          this.store.appendEvent(
            "project.retry_exhausted",
            "host",
            { projectId: project.id, retries: retry.count, maxRetries: this.maxRetries },
            inhabitant.id,
          );
        }
        return undefined;
      }
      if (now < retry.nextAt && unseen.length === 0) {
        this.retries.set(project.id, retry);
        return undefined;
      }
      const resumed = agent.resumeProject(project.id);
      if (unseen.length > 0) {
        retry.count = 0;
        retry.exhausted = false;
      } else {
        retry.count += 1;
      }
      retry.nextAt = now + this.retryCooldownMs;
      this.retries.set(project.id, retry);
      this.projects.set(inhabitant.id, resumed);
      this.store.appendEvent(
        unseen.length > 0 ? "project.woken" : "project.retried",
        "host",
        {
          projectId: project.id,
          attempt: retry.count,
          maxRetries: this.maxRetries,
          windowReset: true,
          reason: unseen.length > 0 ? "human.message" : "retry",
          unseenHumanMessages: unseen.length,
        },
        inhabitant.id,
      );
      return resumed;
    }
    return undefined;
  }

  private async advance(
    inhabitant: InhabitantRecord,
    project: FrontierProject,
    agent: SupervisorAgent,
  ): Promise<void> {
    if (!this.store.hasBudget(inhabitant.id, this.budgetCheckTokens)) {
      const last = this.budgetSkips.get(inhabitant.id) ?? 0;
      if (this.now() - last > 60_000) {
        this.budgetSkips.set(inhabitant.id, this.now());
        this.store.appendEvent(
          "budget.skipped",
          "host",
          { projectId: project.id, requiredTokens: this.budgetCheckTokens, budget: this.store.budgetStatus(inhabitant.id) },
          inhabitant.id,
        );
      }
      return;
    }
    let current: FrontierProject;
    try {
      current = await agent.step(project);
      const summary = agent.writeEvidence(current);
      this.projects.set(inhabitant.id, current);
      this.store.appendEvent(
        "project.stepped",
        inhabitant.id,
        {
          projectId: current.id,
          step: current.steps.length,
          status: current.status,
          pauseReason: current.pauseReason,
          digest: summary.digest,
          modelCalls: current.modelCalls,
        },
        inhabitant.id,
      );
      this.onStep?.(inhabitant, current, summary);
      if (current.status === "paused") {
        this.nextResumeAt.set(current.id, this.now() + this.resumeCooldownMs);
        this.store.appendEvent(
          "project.paused",
          "host",
          { projectId: current.id, reason: current.pauseReason, resumeAfterMs: this.resumeCooldownMs },
          inhabitant.id,
        );
      } else if (current.status === "completed") {
        this.nextResumeAt.set(current.id, this.now() + this.continuationCooldownMs);
        this.store.appendEvent(
          "project.completed",
          inhabitant.id,
          { projectId: current.id, steps: current.steps.length, summary: current.summary, continuationAfterMs: this.continuationCooldownMs },
          inhabitant.id,
        );
      } else if (current.status === "failed") {
        this.failed(inhabitant, current);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.lastError = message.slice(0, 1_000);
      this.store.appendEvent(
        "project.error",
        "host",
        { projectId: project.id, error: this.lastError },
        inhabitant.id,
      );
      this.failed(inhabitant, project);
      this.onError?.(error instanceof Error ? error : new Error(message), inhabitant.id);
    }
  }

  private failed(inhabitant: InhabitantRecord, project: FrontierProject): void {
    const retry = this.retries.get(project.id) ?? {
      count: this.retryCount(project.id),
      nextAt: this.now() + this.retryCooldownMs,
    };
    retry.nextAt = this.now() + this.retryCooldownMs;
    retry.lastError = this.lastError;
    this.retries.set(project.id, retry);
    this.store.appendEvent(
      "project.failed",
      "host",
      {
        projectId: project.id,
        retries: retry.count,
        maxRetries: this.maxRetries,
        error: retry.lastError,
      },
      inhabitant.id,
    );
  }

  async tick(): Promise<void> {
    if (this.ticking) return this.ticking;
    this.ticking = this.cycle().finally(() => {
      this.ticking = undefined;
    });
    return this.ticking;
  }

  private async cycle(): Promise<void> {
    const inhabitants = this.store.listInhabitants().filter((entry) => entry.status === "active");
    const candidates: { inhabitant: InhabitantRecord; project: FrontierProject; agent: SupervisorAgent }[] = [];
    for (const inhabitant of inhabitants) {
      try {
        const agent = await this.agent(inhabitant);
        const project = await this.projectFor(inhabitant, agent);
        if (project?.status === "active") candidates.push({ inhabitant, project, agent });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.lastError = message.slice(0, 1_000);
        this.store.appendEvent(
          "inhabitant.error",
          "host",
          { inhabitantId: inhabitant.id, error: this.lastError },
          inhabitant.id,
        );
        this.onError?.(error instanceof Error ? error : new Error(message), inhabitant.id);
      }
    }
    candidates.sort((left, right) => left.project.updatedAt.localeCompare(right.project.updatedAt));
    const selected = candidates.slice(0, this.maxConcurrent);
    await Promise.all(selected.map((entry) => this.advance(entry.inhabitant, entry.project, entry.agent)));
    await this.afterCycle?.();
    this.cycles += 1;
    this.lastCycleAt = new Date().toISOString();
  }

  start(): void {
    if (this.started && !this.stopped) return;
    this.started = true;
    this.stopped = false;
    this.loop = async () => {
      if (this.stopped) return;
      if (this.ticking) {
        this.wakeRequested = true;
        return;
      }
      try {
        await this.tick();
      } catch (error) {
        const normalized = error instanceof Error ? error : new Error(String(error));
        this.lastError = normalized.message.slice(0, 1_000);
        this.onError?.(normalized);
      }
      const delay = this.wakeRequested ? 0 : this.nextDelay();
      this.wakeRequested = false;
      this.schedule(delay);
    };
    this.schedule(0);
  }

  private schedule(delayMs: number): void {
    if (this.stopped || !this.loop) return;
    if (this.timer) clearTimeout(this.timer);
    const delay = Math.max(0, Math.trunc(delayMs));
    this.nextCheckAt = new Date(this.now() + delay).toISOString();
    this.timer = setTimeout(() => void this.loop?.(), delay);
  }

  private nextDelay(): number {
    if (!this.eventDriven) return this.intervalMs;
    const now = this.now();
    let next = now + this.idleIntervalMs;
    for (const due of this.nextResumeAt.values()) {
      if (due < next) next = due;
    }
    const active = [...this.projects.values()].some((project) => project.status === "active");
    if (active) next = Math.min(next, now + this.intervalMs);
    return Math.max(0, Math.min(next - now, this.idleIntervalMs));
  }

  /**
   * Wake the scheduler immediately. This is how a human message, an operator
   * action, or a bridge event avoids waiting for the idle timer. The method is
   * safe to call while a tick is running; the next tick is coalesced.
   */
  wake(reason = "event"): void {
    if (!this.running) return;
    this.wakeCount += 1;
    this.lastWakeAt = new Date().toISOString();
    this.store.appendEvent("supervisor.wake", "host", {
      reason: reason.slice(0, 120),
      wakeCount: this.wakeCount,
    });
    if (this.ticking) {
      this.wakeRequested = true;
      return;
    }
    this.schedule(0);
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    if (this.ticking) await this.ticking.catch(() => undefined);
    const agents = [...this.agents.values()];
    this.agents.clear();
    await Promise.all(agents.map(async (entry) => (await entry).close?.().catch(() => undefined)));
  }

  async resume(projectId: string): Promise<FrontierProject> {
    const inhabitant = this.store.listInhabitants().find((entry) => projectIdFor(entry.id) === projectId);
    if (!inhabitant) throw new Error(`No inhabitant owns project ${projectId}.`);
    const agent = await this.agent(inhabitant);
    const resumed = agent.resumeProject(projectId);
    this.projects.set(inhabitant.id, resumed);
    this.nextResumeAt.delete(projectId);
    this.store.appendEvent("project.resumed", "operator", { projectId, manual: true, windowReset: true }, inhabitant.id);
    return resumed;
  }

  private publicProjects(): PublicProject[] {
    if (this.projects.size > 0) return [...this.projects.values()].map(toPublicProject);
    return this.projectsFallback?.() ?? [];
  }

  status(): ContinuumSupervisorStatus {
    const inhabitants = this.store.listInhabitants();
    return {
      format: "portzero.continuum-supervisor/1",
      running: this.running,
      startedAt: this.processStartedAt,
      uptimeSeconds: Math.max(0, Math.floor((this.now() - new Date(this.processStartedAt).getTime()) / 1_000)),
      intervalMs: this.intervalMs,
      maxConcurrent: this.maxConcurrent,
      continuationCooldownMs: this.continuationCooldownMs,
      idleIntervalMs: this.idleIntervalMs,
      eventDriven: this.eventDriven,
      cycles: this.cycles,
      lastCycleAt: this.lastCycleAt,
      lastWakeAt: this.lastWakeAt,
      nextCheckAt: this.nextCheckAt,
      wakeCount: this.wakeCount,
      inhabitants: inhabitants.length,
      activeInhabitants: inhabitants.filter((entry) => entry.status === "active").length,
      projects: this.publicProjects(),
      lastError: this.lastError,
    };
  }

  world(): ReturnType<ContinuumStore["publicWorld"]> {
    return this.store.publicWorld({
      host: this.host,
      processStartedAt: this.processStartedAt,
      supervisor: this.running ? "running" : "stopped",
      projects: this.publicProjects(),
      services: this.services(),
      artifacts: this.artifacts(),
      externalActions: this.externalActions(),
      externalAuthorized: this.externalAuthorized(),
      activeLeases: this.activeLeases(),
    });
  }
}
