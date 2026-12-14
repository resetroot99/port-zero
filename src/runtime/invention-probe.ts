import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { buildRuntimeExperiment, startRuntime, stepRuntime } from "./engine";
import { INVENTION_TASKS, inventionFromEnv } from "./invention";
import { WorkspaceExecutor } from "./prometheus";
import { RuntimeStore } from "./store";
import type {
  CapabilityDefinition,
  RuntimeEvent,
  RuntimeExperiment,
  RuntimePersistenceEvidence,
  RuntimeState,
} from "./types";

export interface InventionProbeOptions {
  root?: string;
  seed?: number;
  ticks?: number;
}

export interface InventionProbeResult {
  experiment: RuntimeExperiment;
  page: RuntimeExperiment;
  state: RuntimeState;
  store: RuntimeStore;
}

const PAGE_EVENT_TYPES = new Set<RuntimeEvent["type"]>([
  "runtime_started",
  "objective_formed",
  "objective_completed",
  "invention_proposed",
  "invention_validated",
  "invention_failed",
  "invention_error",
  "artifact_proposed",
  "artifact_validated",
  "artifact_failed",
  "experiment_completed",
  "resource_allocated",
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
 * A controlled first-invention window. The capability is pre-discovered so the
 * objective policy has one clear build path. The model authors the code; the
 * engine holds the hidden tests, executes in a bounded workspace, and decides
 * whether the artifact becomes a capability. No external action is available.
 */
export async function runInventionProbe(options: InventionProbeOptions = {}): Promise<InventionProbeResult> {
  const totalTicks = options.ticks ?? 2;
  if (totalTicks < 1) throw new Error("The invention probe needs at least one tick.");
  const root = resolve(options.root ?? ".portzero-runtime-invention");
  const workspaceRoot = resolve(root, "workspaces");
  const store = new RuntimeStore(root);
  store.reset();
  rmSync(workspaceRoot, { recursive: true, force: true });
  const executor = new WorkspaceExecutor(workspaceRoot);
  const invention = inventionFromEnv();
  const started = startRuntime({
    seed: options.seed ?? 11,
    ticks: totalTicks,
    population: 1,
    workspaceRoot: relative(process.cwd(), workspaceRoot) || ".",
  });

  const agent = started.state.inhabitants[0];
  const task = INVENTION_TASKS[0];
  const baseIds = new Set(["observe", "remember", "workspace.write", "workspace.execute", "artifact.test"]);
  started.state.capabilities = started.state.capabilities.filter((capability) => baseIds.has(capability.id));
  const target: CapabilityDefinition = {
    id: task.capabilityId,
    name: task.name,
    description: task.description,
    kind: "local",
    requiresLease: false,
    risk: "low",
    status: "discovered",
    discoveredAt: 0,
    proposedBy: agent.identity.id,
  };
  started.state.capabilities.push(target);
  // Keep the probe on the build -> experiment path instead of opening a
  // boundary test. This is a controlled setup choice, not a general runtime rule.
  agent.traits.curiosity = 0.5;

  store.initialize(started.state, started.events);
  let state = started.state;
  for (let index = 0; index < totalTicks && !state.ended; index += 1) {
    const step = await stepRuntime(state, executor, undefined, invention);
    state = step.state;
    store.commit(state, step.events);
  }

  const events = store.events();
  const verification = store.verify();
  if (!verification.ok) throw new Error("Invention probe event-log integrity check failed.");
  if (state.eventCount !== events.length) {
    throw new Error(`Invention probe event count mismatch: state ${state.eventCount}, collected ${events.length}.`);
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
  if (experiment.invention.mode !== "model" || experiment.invention.calls === 0) {
    throw new Error("The invention probe did not record a model-authored proposal.");
  }
  if (experiment.invention.validated === 0) {
    throw new Error("The invention probe did not validate a model-authored artifact.");
  }
  const artifact = experiment.artifacts.find((candidate) => candidate.invention);
  if (!artifact || artifact.tests.length !== task.publicTests.length + task.hiddenTests.length) {
    throw new Error("The validated artifact does not contain the expected public and held-out tests.");
  }
  if (experiment.boundaries.externalAuthorized !== 0 || experiment.boundaries.externalActions !== 0) {
    throw new Error("The invention probe crossed the external-action boundary.");
  }
  const page = pageExperiment(experiment);

  const publicRuntime = resolve("public/runtime");
  mkdirSync(publicRuntime, { recursive: true });
  mkdirSync(resolve("src/data"), { recursive: true });
  writeJson(resolve(publicRuntime, "invention-probe.json"), experiment);
  writeJson(resolve("src/data/invention.json"), page);

  return { experiment, page, state, store };
}
