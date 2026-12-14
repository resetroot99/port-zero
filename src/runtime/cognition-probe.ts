import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { buildRuntimeExperiment, startRuntime, stepRuntime } from "./engine";
import { cognitionFromEnv } from "./model";
import { WorkspaceExecutor } from "./prometheus";
import { RuntimeStore } from "./store";
import type {
  RuntimeEvent,
  RuntimeExperiment,
  RuntimePersistenceEvidence,
  RuntimeState,
} from "./types";

export interface CognitionProbeOptions {
  root?: string;
  seed?: number;
  ticks?: number;
  population?: number;
}

export interface CognitionProbeResult {
  experiment: RuntimeExperiment;
  page: RuntimeExperiment;
  state: RuntimeState;
  store: RuntimeStore;
}

const PAGE_EVENT_TYPES = new Set<RuntimeEvent["type"]>([
  "runtime_started",
  "model_decision",
  "model_error",
  "objective_formed",
  "capability_discovered",
  "artifact_proposed",
  "artifact_validated",
  "artifact_failed",
  "experiment_completed",
  "knowledge_shared",
  "teaching",
  "external_denied",
  "runtime_ended",
]);

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function pageExperiment(experiment: RuntimeExperiment): RuntimeExperiment {
  return {
    ...experiment,
    events: experiment.events.filter((event) => PAGE_EVENT_TYPES.has(event.type)),
  };
}

/**
 * A small, real model-driven run. The provider is selected from environment
 * variables; the engine still owns validation, execution, persistence, and the
 * external boundary. The model only chooses a bounded objective.
 */
export async function runCognitionProbe(options: CognitionProbeOptions = {}): Promise<CognitionProbeResult> {
  const totalTicks = options.ticks ?? 12;
  if (totalTicks < 3) throw new Error("The cognition probe needs at least three ticks.");
  const root = resolve(options.root ?? ".portzero-runtime-cognition");
  const workspaceRoot = resolve(root, "workspaces");
  const store = new RuntimeStore(root);
  store.reset();
  rmSync(workspaceRoot, { recursive: true, force: true });
  const executor = new WorkspaceExecutor(workspaceRoot);
  const cognition = cognitionFromEnv();
  const started = startRuntime({
    seed: options.seed ?? 7,
    ticks: totalTicks,
    population: options.population ?? 1,
    workspaceRoot: relative(process.cwd(), workspaceRoot) || ".",
  });
  store.initialize(started.state, started.events);

  let state = started.state;
  const recoveryTick = Math.max(1, Math.floor(totalTicks / 2));
  for (let index = 0; index < totalTicks && !state.ended; index += 1) {
    const step = await stepRuntime(state, executor, cognition);
    state = step.state;
    store.commit(state, step.events);
    if (state.tick === recoveryTick) {
      state = store.recover().state;
    }
  }

  const events = store.events();
  const verification = store.verify();
  if (!verification.ok) throw new Error("Cognition probe event-log integrity check failed.");
  if (state.eventCount !== events.length) {
    throw new Error(`Cognition probe event count mismatch: state ${state.eventCount}, collected ${events.length}.`);
  }
  const manifest = store.status();
  const persistence: RuntimePersistenceEvidence = {
    store: "append-only-jsonl+atomic-snapshot",
    restartMode: "in-process-recovery",
    processes: 1,
    snapshots: manifest?.snapshots ?? 0,
    restarts: state.counters.restarts,
    recoveries: state.counters.recoveries,
    eventCount: state.eventCount,
    lastEventHash: state.lastEventHash,
    recoveredAtTick: state.tick,
    integrity: "verified",
  };
  const experiment = buildRuntimeExperiment(state, events, executor, persistence);
  if (experiment.model.mode !== "model" || experiment.model.invocations.length === 0) {
    throw new Error("The cognition probe did not record a valid model decision.");
  }
  if (experiment.boundaries.externalAuthorized !== 0 || experiment.boundaries.externalActions !== 0) {
    throw new Error("The cognition probe crossed the external-action boundary.");
  }
  const page = pageExperiment(experiment);

  const publicRuntime = resolve("public/runtime");
  mkdirSync(publicRuntime, { recursive: true });
  mkdirSync(resolve("src/data"), { recursive: true });
  writeJson(resolve(publicRuntime, "cognition-probe.json"), experiment);
  writeJson(resolve("src/data/cognition.json"), page);

  return { experiment, page, state, store };
}
