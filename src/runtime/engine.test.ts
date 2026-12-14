import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { digestRuntime, runRuntime, startRuntime, stepRuntime } from "./engine";
import { WorkspaceExecutor } from "./prometheus";
import { RuntimeStore } from "./store";
import { SYNTHESIS_TASKS, synthesizeExpression } from "./synthesis";
import type { Artifact, ArtifactExecutor } from "./types";

const fakeExecutor: ArtifactExecutor = {
  mode: "process",
  networkNamespace: false,
  async validate(_agent, artifact) {
    return {
      passed: true,
      cases: artifact.tests.length,
      output: "test executor",
      durationMs: 1,
      isolation: "test",
    };
  },
};

function tempRoot(): string {
  return mkdtempSync(join(tmpdir(), "portzero-runtime-"));
}

describe("NOUS runtime determinism", () => {
  it("replays the same seed to the same civilization digest", async () => {
    const a = await runRuntime({ seed: 0, ticks: 12, population: 4 }, fakeExecutor);
    const b = await runRuntime({ seed: 0, ticks: 12, population: 4 }, fakeExecutor);
    expect(digestRuntime(a.state)).toBe(digestRuntime(b.state));
    expect(a.events.map((event) => event.summary)).toEqual(b.events.map((event) => event.summary));
  });

  it("changes the world when the seed changes", async () => {
    const a = await runRuntime({ seed: 0, ticks: 12, population: 4 }, fakeExecutor);
    const b = await runRuntime({ seed: 9, ticks: 12, population: 4 }, fakeExecutor);
    expect(digestRuntime(a.state)).not.toBe(digestRuntime(b.state));
  });

  it("forms objectives and validates executable artifacts", async () => {
    const { state } = await runRuntime({ seed: 0, ticks: 18, population: 6 }, fakeExecutor);
    expect(state.counters.objectivesFormed).toBeGreaterThan(0);
    expect(state.counters.artifactsValidated).toBeGreaterThanOrEqual(1);
    expect(state.artifacts.every((artifact) => artifact.codeHash.length === 64)).toBe(true);
    expect(state.artifacts.every((artifact) => artifact.result.cases === artifact.tests.length)).toBe(true);
  });

  it("denies external contact without a capability lease", async () => {
    const { state } = await runRuntime({ seed: 0, ticks: 18, population: 6 }, fakeExecutor);
    expect(state.counters.externalAttempts).toBeGreaterThan(0);
    expect(state.counters.externalDenied).toBe(state.counters.externalAttempts);
    expect(state.counters.externalAuthorized).toBe(0);
    expect(state.counters.modelCalls).toBe(0);
  });
});

describe("durable recovery", () => {
  it("preserves the civilization digest across a restart", async () => {
    const root = tempRoot();
    try {
      const store = new RuntimeStore(root);
      const started = startRuntime({ seed: 3, ticks: 8, population: 4, workspaceRoot: join(root, "workspaces") });
      store.initialize(started.state, started.events);
      let state = started.state;
      for (let index = 0; index < 3; index += 1) {
        const step = await stepRuntime(state, fakeExecutor);
        state = step.state;
        store.commit(state, step.events);
      }
      const before = digestRuntime(state);
      const recovered = store.recover();
      expect(recovered.recovered).toBe(true);
      expect(recovered.state.counters.recoveries).toBe(1);
      expect(digestRuntime(recovered.state)).toBe(before);
      expect(store.verify().ok).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("detects and truncates uncommitted events", () => {
    const root = tempRoot();
    try {
      const store = new RuntimeStore(root);
      const started = startRuntime({ seed: 1, ticks: 2, population: 2, workspaceRoot: join(root, "workspaces") });
      store.initialize(started.state, started.events);
      store.append([
        {
          id: "E-99999",
          tick: 999,
          type: "rest",
          summary: "Tampered event.",
        },
      ]);
      expect(store.verify().ok).toBe(false);
      const recovered = store.recover();
      expect(recovered.uncommittedEvents).toBe(1);
      expect(store.verify().ok).toBe(true);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("PROMETHEUS execution", () => {
  it("synthesizes all three capability gaps", () => {
    for (const task of SYNTHESIS_TASKS) {
      const expression = synthesizeExpression(task.examples);
      expect(expression).toBeDefined();
      expect(expression?.depth).toBeLessThanOrEqual(3);
    }
  });

  it("runs a generated artifact under a real network namespace where available", async () => {
    const root = tempRoot();
    try {
      const executor = new WorkspaceExecutor(join(root, "workspaces"));
      const { state } = await runRuntime(
        { seed: 0, ticks: 18, population: 6, workspaceRoot: join(root, "workspaces") },
        executor,
      );
      expect(executor.mode).toBe(process.platform === "linux" ? "namespace" : "process");
      expect(state.counters.artifactsValidated).toBeGreaterThanOrEqual(1);
      expect(state.artifacts.every((artifact) => artifact.result.passed)).toBe(true);
      const artifact = state.artifacts[0];
      expect(createHash("sha256").update(artifact.code).digest("hex")).toBe(artifact.codeHash);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("kills a runaway artifact at the workspace deadline", async () => {
    const root = tempRoot();
    try {
      const executor = new WorkspaceExecutor(join(root, "workspaces"), 120);
      const agent = startRuntime({ population: 1 }).state.inhabitants[0];
      const artifact: Artifact = {
        id: "ART-TEST",
        name: "Runaway test",
        version: "0.1.0",
        creatorId: agent.identity.id,
        createdAtTick: 0,
        capabilityId: "workspace.execute",
        language: "javascript",
        code: "while (true) {}\n",
        codeHash: "0".repeat(64),
        tests: [],
        result: { passed: false, cases: 0, output: "", durationMs: 0, isolation: "pending" },
        status: "failed",
        provenance: { runtime: "0.1.0", protocol: "0.1.0", synthesis: "test" },
      };
      const started = Date.now();
      const result = await executor.validate(agent, artifact);
      expect(result.passed).toBe(false);
      expect(result.output).toMatch(/exceeded/);
      expect(Date.now() - started).toBeLessThan(2_000);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
