import { stepRuntime } from "./engine";
import type { RuntimeStore } from "./store";
import type { ArtifactExecutor, RuntimeStep } from "./types";

export class RuntimeScheduler {
  private readonly store: RuntimeStore;
  private readonly executor: ArtifactExecutor;
  private readonly intervalMs: number;
  private readonly onTick?: (step: RuntimeStep) => void;
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private ticking = false;

  constructor(
    store: RuntimeStore,
    executor: ArtifactExecutor,
    intervalMs = 1_000,
    onTick?: (step: RuntimeStep) => void,
  ) {
    this.store = store;
    this.executor = executor;
    this.intervalMs = intervalMs;
    this.onTick = onTick;
  }

  get isRunning(): boolean {
    return this.running;
  }

  async tick(): Promise<RuntimeStep> {
    if (this.ticking) {
      return { state: this.store.load(), events: [] };
    }
    this.ticking = true;
    try {
      const state = this.store.load();
      if (state.ended) {
        this.stop();
        return { state, events: [] };
      }
      const step = await stepRuntime(state, this.executor);
      this.store.commit(step.state, step.events);
      this.onTick?.(step);
      if (step.state.ended) this.stop();
      return step;
    } finally {
      this.ticking = false;
    }
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.timer = setInterval(() => {
      void this.tick().catch((error: unknown) => {
        this.stop();
        console.error("Runtime scheduler stopped after an error:", error);
      });
    }, this.intervalMs);
  }

  stop(): void {
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }
}
