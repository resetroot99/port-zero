import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  buildContinuityPacket,
  continuitySummary,
  verifyContinuityPacket,
  type ContinuityPacket,
} from "./continuity";
import { runCognitionProbe } from "./cognition-probe";
import { startRuntime, stepRuntime, summarizeRuntime } from "./engine";
import { runControlledExperiment } from "./experiment";
import { runInventionProbe } from "./invention-probe";
import { WorkspaceExecutor } from "./prometheus";
import { RuntimeScheduler } from "./scheduler";
import { RuntimeStore } from "./store";
import type { RuntimeEvent, RuntimeState } from "./types";

const cliArgs = process.argv.slice(2).filter((argument) => argument !== "--");

function numberArg(name: string, fallback: number): number {
  const index = cliArgs.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const parsed = Number.parseInt(cliArgs[index + 1] ?? "", 10);
  if (!Number.isFinite(parsed)) throw new Error(`--${name} requires an integer`);
  return parsed;
}

function stringArg(name: string, fallback: string): string {
  const index = cliArgs.indexOf(`--${name}`);
  return index === -1 ? fallback : cliArgs[index + 1] ?? fallback;
}

function printSummary(state: RuntimeState): void {
  const summary = summarizeRuntime(state);
  console.log("Port Zero runtime");
  console.log(`  tick:             ${summary.finalTick} / ${summary.ticks}`);
  console.log(`  population:       ${summary.alive} / ${summary.population}`);
  console.log(`  objectives:       ${summary.objectivesFormed}`);
  console.log(`  artifacts:        ${summary.artifactsValidated} validated / ${summary.artifactsFailed} failed`);
  console.log(`  capabilities:     ${summary.capabilitiesValidated} validated`);
  console.log(`  knowledge moves:  ${summary.knowledgeTransfers}`);
  console.log(`  compute:          ${summary.computeUsed} / ${summary.computeBudget}`);
  console.log(`  external:         ${summary.externalAttempts} attempted / ${summary.externalAuthorized} authorized`);
  console.log(`  model calls:      ${summary.modelCalls}`);
  console.log(`  restarts:         ${summary.restarts}`);
  console.log(`  recoveries:       ${summary.recoveries}`);
  console.log(`  digest:           ${summary.digest}`);
}

async function main(): Promise<void> {
  const command = cliArgs[0] ?? "status";
  const rootIndex = cliArgs.indexOf("--root");
  const root = resolve(rootIndex === -1 ? ".portzero-runtime" : cliArgs[rootIndex + 1] ?? ".portzero-runtime");
  const workspaceRoot = resolve(root, "workspaces");
  const executor = new WorkspaceExecutor(workspaceRoot);
  const store = new RuntimeStore(root);

  if (command === "cognition") {
    const result = await runCognitionProbe({
      root: resolve(".portzero-runtime-cognition"),
      seed: numberArg("seed", 7),
      ticks: numberArg("ticks", 12),
      population: numberArg("population", 1),
    });
    console.log("Model cognition probe complete");
    printSummary(result.state);
    console.log(`  model:            ${result.experiment.model.provider}/${result.experiment.model.model}`);
    console.log(`  recorded outputs: ${result.experiment.model.invocations.length}`);
    console.log(`  evidence:         public/runtime/cognition-probe.json`);
    console.log(`  page record:      src/data/cognition.json`);
    console.log(`  persistence:      ${result.experiment.persistence.snapshots} snapshots, ${result.experiment.persistence.recoveries} recovery`);
    return;
  }

  if (command === "experiment") {
    const result = await runControlledExperiment({
      root,
      seed: numberArg("seed", 0),
      ticks: numberArg("ticks", 18),
      population: numberArg("population", 6),
    });
    console.log("Controlled runtime experiment complete");
    printSummary(result.state);
    console.log(`  evidence:         public/runtime/experiment.json`);
    console.log(`  page record:      src/data/runtime.json`);
    console.log(`  isolation:        ${result.experiment.isolation.mode}`);
    console.log(`  persistence:      ${result.experiment.persistence.snapshots} snapshots, ${result.experiment.persistence.recoveries} recoveries`);
    return;
  }

  if (command === "invention") {
    const result = await runInventionProbe({
      root: resolve(".portzero-runtime-invention"),
      seed: numberArg("seed", 11),
      ticks: numberArg("ticks", 2),
    });
    console.log("Model-authored invention probe complete");
    printSummary(result.state);
    console.log(`  model author:     ${result.experiment.invention.provider}/${result.experiment.invention.model}`);
    console.log(`  invention calls:  ${result.experiment.invention.calls}`);
    console.log(`  validated:        ${result.experiment.invention.validated}`);
    console.log(`  failures:         ${result.experiment.invention.failures}`);
    console.log(`  evidence:         public/runtime/invention-probe.json`);
    console.log(`  page record:      src/data/invention.json`);
    console.log(`  persistence:      ${result.experiment.persistence.snapshots} snapshots`);
    return;
  }

  if (command === "continuity") {
    const action = cliArgs[1] ?? "summary";
    const agentId = stringArg("agent", "I-001");
    const evidencePath = resolve("public/runtime/continuity", `${agentId}.json`);
    if (action === "export") {
      const state = store.load();
      const packet = buildContinuityPacket(state, store.events(), agentId);
      const summary = continuitySummary(packet);
      mkdirSync(resolve("public/runtime/continuity"), { recursive: true });
      writeFileSync(evidencePath, `${JSON.stringify(packet, null, 2)}\n`);
      writeFileSync(resolve("src/data/continuity.json"), `${JSON.stringify({ summary, packet }, null, 2)}\n`);
      console.log("Continuity packet exported");
      console.log(JSON.stringify(summary, null, 2));
      console.log(`  evidence:         public/runtime/continuity/${agentId}.json`);
      console.log(`  page record:      src/data/continuity.json`);
      return;
    }
    if (action === "verify") {
      const file = resolve(stringArg("file", evidencePath));
      const packet = JSON.parse(readFileSync(file, "utf8")) as ContinuityPacket;
      const result = verifyContinuityPacket(packet);
      console.log(JSON.stringify({ file, ...result }, null, 2));
      if (!result.ok) process.exitCode = 1;
      return;
    }
    throw new Error("continuity action must be export or verify");
  }

  if (command === "segment") {
    const state = store.load();
    const ticks = numberArg("ticks", 1);
    let current = state;
    let committed = 0;
    for (let index = 0; index < ticks && !current.ended; index += 1) {
      const step = await stepRuntime(current, executor);
      current = step.state;
      store.commit(current, step.events);
      committed += step.events.length;
    }
    console.log(JSON.stringify({ tick: current.tick, events: committed, ended: current.ended }));
    return;
  }

  if (command === "init") {
    const started = startRuntime({
      seed: numberArg("seed", 0),
      ticks: numberArg("ticks", 24),
      population: numberArg("population", 6),
      workspaceRoot,
    });
    store.reset();
    store.initialize(started.state, started.events);
    console.log("Runtime initialized");
    printSummary(started.state);
    return;
  }

  if (command === "status") {
    const manifest = store.status();
    if (!manifest) throw new Error("No runtime store. Run `pnpm runtime init` first.");
    const verification = store.verify();
    console.log(JSON.stringify({ manifest, verification }, null, 2));
    return;
  }

  if (command === "recover") {
    const report = store.recover();
    console.log("Runtime recovered");
    console.log(`  recovered:        ${report.recovered}`);
    console.log(`  uncommitted:      ${report.uncommittedEvents}`);
    console.log(`  event count:      ${report.eventCount}`);
    console.log(`  snapshot hash:    ${report.snapshotHash}`);
    printSummary(report.state);
    return;
  }

  if (command === "run") {
    const state = store.load();
    const ticks = numberArg("ticks", Math.max(1, state.config.ticks - state.tick));
    state.config.ticks = state.tick + ticks;
    let current = state;
    const events: RuntimeEvent[] = [];
    for (let index = 0; index < ticks && !current.ended; index += 1) {
      const step = await stepRuntime(current, executor);
      current = step.state;
      store.commit(current, step.events);
      events.push(...step.events);
    }
    console.log("Runtime advanced");
    printSummary(current);
    return;
  }

  if (command === "serve") {
    const recovered = store.recover();
    const interval = numberArg("interval", 1_000);
    const scheduler = new RuntimeScheduler(store, executor, interval, (step) => {
      if (step.events.length > 0) {
        console.log(`tick ${step.state.tick}: ${step.events.length} events, ${step.state.counters.artifactsValidated} artifacts validated`);
      }
    });
    scheduler.start();
    console.log(`Runtime serving every ${interval} ms from tick ${recovered.state.tick}. Press Ctrl-C to stop.`);
    const stop = () => {
      scheduler.stop();
      console.log("Runtime scheduler stopped.");
      process.exit(0);
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
    return;
  }

  console.log(`Usage: pnpm runtime <init|run|serve|status|recover|experiment|cognition|invention|continuity> [--seed N] [--ticks N] [--population N] [--interval MS]`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
