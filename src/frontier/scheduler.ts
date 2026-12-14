import { FrontierAgent, type FrontierProject, type FrontierRunSummary } from "./agent";

export interface FrontierSchedulerOptions {
  agent: FrontierAgent;
  projectId: string;
  intervalMs?: number;
  onStep?: (project: FrontierProject, summary?: FrontierRunSummary) => void;
  onError?: (error: Error) => void;
}

/**
 * A durable scheduler that advances one project by one bounded model/tool step
 * per interval. The project file is the source of truth, so a process restart
 * can resume from the last committed step. The scheduler itself does not claim
 * 24/7 availability: the host supervisor must keep it alive.
 */
export class FrontierScheduler {
  readonly agent: FrontierAgent;
  readonly projectId: string;
  readonly intervalMs: number;
  private readonly onStep?: (project: FrontierProject, summary?: FrontierRunSummary) => void;
  private readonly onError?: (error: Error) => void;
  private timer?: ReturnType<typeof setInterval>;
  private busy = false;
  private project: FrontierProject;
  private stopped = false;

  constructor(options: FrontierSchedulerOptions) {
    this.agent = options.agent;
    this.projectId = options.projectId;
    this.intervalMs = options.intervalMs ?? 30_000;
    this.onStep = options.onStep;
    this.onError = options.onError;
    this.project = this.agent.loadProject(options.projectId);
  }

  get current(): FrontierProject {
    return this.project;
  }

  async tick(): Promise<FrontierProject> {
    if (this.busy || this.stopped) return this.project;
    this.busy = true;
    try {
      this.project = this.agent.loadProject(this.projectId);
      if (this.project.status !== "active") {
        this.stop();
        this.onStep?.(this.project);
        return this.project;
      }
      this.project = await this.agent.step(this.project);
      const summary = this.agent.writeEvidence(this.project);
      this.onStep?.(this.project, summary);
      if (this.project.status !== "active") this.stop();
      return this.project;
    } catch (error) {
      const normalized = error instanceof Error ? error : new Error(String(error));
      this.onError?.(normalized);
      throw normalized;
    } finally {
      this.busy = false;
    }
  }

  start(): void {
    if (this.timer) return;
    this.stopped = false;
    this.timer = setInterval(() => {
      this.tick().catch((error: unknown) => {
        this.onError?.(error instanceof Error ? error : new Error(String(error)));
      });
    }, this.intervalMs);
    this.timer.unref?.();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  resume(): FrontierProject {
    if (this.project.status !== "paused") throw new Error(`Project ${this.projectId} is ${this.project.status}, not paused.`);
    this.project.status = "active";
    this.project.endedAt = undefined;
    this.project = this.agent.saveProject(this.project);
    this.stopped = false;
    return this.project;
  }
}
