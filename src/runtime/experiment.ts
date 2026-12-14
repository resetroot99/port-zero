import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import {
  buildRuntimeExperiment,
  startRuntime,
} from "./engine";
import { WorkspaceExecutor } from "./prometheus";
import { RuntimeStore } from "./store";
import type { RuntimeEvent, RuntimeExperiment, RuntimePersistenceEvidence, RuntimeState } from "./types";

export interface ExperimentOptions {
  root?: string;
  seed?: number;
  ticks?: number;
  population?: number;
  segment?: number;
}

export interface ExperimentResult {
  experiment: RuntimeExperiment;
  page: RuntimeExperiment;
  state: RuntimeState;
  store: RuntimeStore;
}

const PAGE_EVENT_TYPES = new Set<RuntimeEvent["type"]>([
  "runtime_started",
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

function runChildSegment(root: string, ticks: number): void {
  const result = spawnSync(
    process.execPath,
    [
      "--import",
      "tsx",
      resolve("src/runtime/cli.ts"),
      "segment",
      "--root",
      root,
      "--ticks",
      String(ticks),
    ],
    {
      cwd: process.cwd(),
      encoding: "utf8",
      timeout: 120_000,
      maxBuffer: 1_048_576,
    },
  );
  if (result.status !== 0) {
    throw new Error(
      `Runtime segment process failed (${result.status ?? "signal"}): ${result.stderr || result.stdout}`,
    );
  }
}

function pageExperiment(experiment: RuntimeExperiment): RuntimeExperiment {
  return {
    ...experiment,
    events: experiment.events.filter((event) => PAGE_EVENT_TYPES.has(event.type)),
  };
}

/**
 * Run the same bounded world across three child processes. The store is the
 * authority; the parent recovers it between segments, proving that a snapshot
 * plus the event hash chain survives an actual process boundary without losing
 * the civilization digest.
 */
export async function runControlledExperiment(options: ExperimentOptions = {}): Promise<ExperimentResult> {
  const root = resolve(options.root ?? ".portzero-runtime");
  const workspaceRoot = resolve(root, "workspaces");
  const store = new RuntimeStore(root);
  store.reset();
  rmSync(workspaceRoot, { recursive: true, force: true });
  const executor = new WorkspaceExecutor(workspaceRoot);
  const started = startRuntime({
    seed: options.seed ?? 0,
    ticks: options.ticks ?? 18,
    population: options.population ?? 6,
    workspaceRoot: relative(process.cwd(), workspaceRoot) || ".",
  });
  store.initialize(started.state, started.events);

  const totalTicks = options.ticks ?? 18;
  const segment = options.segment ?? Math.max(1, Math.floor(totalTicks / 3));
  if (totalTicks < 3 || segment < 1 || segment * 2 >= totalTicks) {
    throw new Error("The controlled experiment needs at least three ticks and two recoverable segments.");
  }

  runChildSegment(root, segment);
  store.recover();
  runChildSegment(root, segment);
  store.recover();
  runChildSegment(root, totalTicks - segment * 2);

  let state = store.load();
  const events = store.events();

  const verification = store.verify();
  if (!verification.ok) throw new Error("Runtime event-log integrity check failed after the controlled experiment.");
  if (state.eventCount !== events.length) {
    throw new Error(`Runtime event count mismatch: state ${state.eventCount}, collected ${events.length}.`);
  }

  const manifest = store.status();
  const persistence: RuntimePersistenceEvidence = {
    store: "append-only-jsonl+atomic-snapshot",
    restartMode: "child-process-segments",
    processes: 3,
    snapshots: manifest?.snapshots ?? 0,
    restarts: state.counters.restarts,
    recoveries: state.counters.recoveries,
    eventCount: state.eventCount,
    lastEventHash: state.lastEventHash,
    recoveredAtTick: state.tick,
    integrity: "verified",
  };
  const experiment = buildRuntimeExperiment(state, events, executor, persistence);
  const page = pageExperiment(experiment);

  const publicRuntime = resolve("public/runtime");
  const artifactDir = resolve(publicRuntime, "artifacts");
  mkdirSync(artifactDir, { recursive: true });
  mkdirSync(resolve("src/data"), { recursive: true });
  writeJson(resolve(publicRuntime, "experiment.json"), experiment);
  writeJson(resolve("src/data/runtime.json"), page);
  writeJson(
    resolve(artifactDir, "manifest.json"),
    experiment.artifacts.map((artifact) => ({
      id: artifact.id,
      name: artifact.name,
      creatorId: artifact.creatorId,
      capabilityId: artifact.capabilityId,
      status: artifact.status,
      codeHash: artifact.codeHash,
      url: `/runtime/artifacts/${artifact.id}.js`,
    })),
  );
  for (const artifact of experiment.artifacts) {
    writeFileSync(resolve(artifactDir, `${artifact.id}.js`), artifact.code, "utf8");
  }

  return { experiment, page, state, store };
}
