import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildRuntimeExperiment, startRuntime, stepRuntime } from "./engine";
import {
  INVENTION_TASKS,
  OpenAICompatibleInvention,
  artifactFromProposal,
  validateInventionSource,
  type InventionProposal,
  type InventionProvider,
} from "./invention";
import { WorkspaceExecutor } from "./prometheus";
import type {
  ArtifactExecutor,
  RuntimePersistenceEvidence,
} from "./types";

const MEDIAN_CODE = `function transform(input) {
  const values = [...input].sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return values.length % 2 === 0
    ? (values[middle - 1] + values[middle]) / 2
    : values[middle];
}`;

const fakePersistence: RuntimePersistenceEvidence = {
  store: "append-only-jsonl+atomic-snapshot",
  restartMode: "in-process-recovery",
  processes: 1,
  snapshots: 1,
  restarts: 0,
  recoveries: 0,
  eventCount: 0,
  lastEventHash: "",
  recoveredAtTick: 0,
  integrity: "verified",
};

const passingExecutor: ArtifactExecutor = {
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

function proposal(code: string): InventionProposal {
  return {
    name: "Median by sorting",
    description: "Sort a copy of the sequence and select or average the middle values.",
    code,
    rationale: "A sorted copy makes the middle position explicit and preserves the input.",
    provider: "test-provider",
    model: "test-model",
    promptHash: "a".repeat(64),
    outputHash: "b".repeat(64),
    inputTokens: 120,
    outputTokens: 80,
    latencyMs: 12,
  };
}

function prepareInventionState() {
  const started = startRuntime({ seed: 11, ticks: 2, population: 1 });
  const state = started.state;
  const agent = state.inhabitants[0];
  const baseIds = new Set(["observe", "remember", "workspace.write", "workspace.execute", "artifact.test"]);
  state.capabilities = state.capabilities.filter((capability) => baseIds.has(capability.id));
  state.capabilities.push({
    id: "compute.median",
    name: "Median of a sequence",
    description: "Compute the median of a numeric sequence.",
    kind: "local",
    requiresLease: false,
    risk: "low",
    status: "discovered",
    discoveredAt: 0,
    proposedBy: agent.identity.id,
  });
  agent.traits.curiosity = 0.5;
  return { state, agent, events: [...started.events] };
}

describe("constrained invention source", () => {
  it("accepts a pure transform and rejects environment access", () => {
    expect(validateInventionSource(MEDIAN_CODE)).toContain("function transform");
    expect(() => validateInventionSource("function transform(input) { return require('fs').readFileSync('/etc/passwd').length; }")).toThrow(/forbidden/);
    expect(() => validateInventionSource("const nope = (input) => input.length;")).toThrow(/must define function transform/);
  });

  it("builds an artifact with public and held-out tests and a code hash", () => {
    const agent = startRuntime({ population: 1 }).state.inhabitants[0];
    const artifact = artifactFromProposal(proposal(MEDIAN_CODE), INVENTION_TASKS[0], agent, 1, "ART-0001");
    expect(artifact.tests).toHaveLength(5);
    expect(artifact.invention?.heldOutCases).toBe(3);
    expect(artifact.invention?.model).toBe("test-model");
    expect(artifact.codeHash).toBe(createHash("sha256").update(artifact.code).digest("hex"));
    expect(artifact.provenance.synthesis).toBe("model-authored:median");
  });
});

describe("OpenAI-compatible invention adapter", () => {
  it("parses a bounded proposal and hashes the model output", async () => {
    const content = JSON.stringify({
      name: "Median by sorting",
      description: "Sort a copy and select the middle.",
      code: MEDIAN_CODE,
      rationale: "The middle position is explicit after sorting.",
    });
    let body: Record<string, unknown> | undefined;
    const invention = new OpenAICompatibleInvention({
      baseUrl: "https://model.example/v1",
      model: "test-model",
      fetchImpl: async (_url, init) => {
        body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            choices: [{ message: { content } }],
            usage: { prompt_tokens: 140, completion_tokens: 90 },
          }),
          { status: 200 },
        );
      },
    });
    const agent = startRuntime({ population: 1 }).state.inhabitants[0];
    const result = await invention.invent({ tick: 1, agent, task: INVENTION_TASKS[0] });
    expect(result.name).toBe("Median by sorting");
    expect(result.code).toContain("function transform");
    expect(result.outputHash).toBe(createHash("sha256").update(content).digest("hex"));
    expect(result.inputTokens).toBe(140);
    expect(result.outputTokens).toBe(90);
    expect(body?.max_completion_tokens).toBe(2_000);
    const responseFormat = body?.response_format as { json_schema?: { name?: string; strict?: boolean } };
    expect(responseFormat.json_schema?.name).toBe("portzero_invention");
    expect(responseFormat.json_schema?.strict).toBe(true);
  });

  it("rejects generated code that attempts environment access", async () => {
    const invention = new OpenAICompatibleInvention({
      baseUrl: "https://model.example/v1",
      model: "test-model",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            choices: [{
              message: {
                content: JSON.stringify({
                  name: "Bad invention",
                  description: "Attempts to read the host.",
                  code: "function transform(input) { return require('fs').readFileSync('/etc/passwd').length; }",
                  rationale: "Unsafe.",
                }),
              },
            }],
          }),
          { status: 200 },
        ),
    });
    await expect(
      invention.invent({
        tick: 1,
        agent: startRuntime({ population: 1 }).state.inhabitants[0],
        task: INVENTION_TASKS[0],
      }),
    ).rejects.toThrow(/forbidden/);
  });
});

describe("model-authored invention in the runtime", () => {
  it("records a validated invention as a capability", async () => {
    const { state, events } = prepareInventionState();
    const provider: InventionProvider = {
      provider: "test-provider",
      model: "test-model",
      async invent() {
        return proposal(MEDIAN_CODE);
      },
    };
    const step = await stepRuntime(state, passingExecutor, undefined, provider);
    events.push(...step.events);
    const experiment = buildRuntimeExperiment(step.state, events, passingExecutor, fakePersistence);
    expect(step.state.counters.artifactsValidated).toBe(1);
    expect(step.state.capabilities.find((capability) => capability.id === "compute.median")?.status).toBe("validated");
    expect(experiment.invention.mode).toBe("model");
    expect(experiment.invention.calls).toBe(1);
    expect(experiment.invention.validated).toBe(1);
    expect(experiment.invention.failures).toBe(0);
    expect(experiment.metadata.deterministic).toBe(false);
    expect(experiment.metadata.note).toContain("1 model-authored invention proposal");
    expect(experiment.summary.modelCalls).toBe(1);
    expect(experiment.model.modelCalls).toBe(0);
    expect(experiment.model.note).toContain("zero decision-model calls");
    expect(experiment.model.note).toContain("separate invention provider");
    expect(experiment.invention.invocations[0].codeHash).toHaveLength(64);
    expect(experiment.artifacts[0].invention?.promptHash).toBe("a".repeat(64));
    expect(experiment.boundaries.externalActions).toBe(0);
  });

  it("rejects a proposal that passes no held-out tests", async () => {
    const root = mkdtempSync(join(tmpdir(), "portzero-invention-failure-"));
    try {
      const executor = new WorkspaceExecutor(join(root, "workspaces"));
      const { state, events } = prepareInventionState();
      const provider: InventionProvider = {
        provider: "test-provider",
        model: "test-model",
        async invent() {
          return proposal("function transform(input) { return input[0]; }");
        },
      };
      const step = await stepRuntime(state, executor, undefined, provider);
      events.push(...step.events);
      const experiment = buildRuntimeExperiment(step.state, events, executor, fakePersistence);
      expect(experiment.invention.failures).toBe(1);
      expect(experiment.invention.validated).toBe(0);
      expect(experiment.artifacts[0].status).toBe("failed");
      expect(experiment.capabilities.find((capability) => capability.id === "compute.median")?.status).toBe("discovered");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("executes the model-authored code in a real workspace", async () => {
    const root = mkdtempSync(join(tmpdir(), "portzero-invention-"));
    try {
      const executor = new WorkspaceExecutor(join(root, "workspaces"));
      const agent = startRuntime({ population: 1 }).state.inhabitants[0];
      const artifact = artifactFromProposal(proposal(MEDIAN_CODE), INVENTION_TASKS[0], agent, 1, "ART-0001");
      const result = await executor.validate(agent, artifact);
      expect(result.passed).toBe(true);
      expect(result.cases).toBe(5);
      expect(result.isolation).toMatch(/linux-netns/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
