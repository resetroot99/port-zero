import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildRuntimeExperiment,
  startRuntime,
  stepRuntime,
} from "./engine";
import { OpenAICompatibleCognition } from "./model";
import type {
  ArtifactExecutor,
  CognitionProvider,
  RuntimeEvent,
  RuntimePersistenceEvidence,
} from "./types";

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

describe("OpenAI-compatible cognition adapter", () => {
  it("validates a bounded decision and hashes the prompt and output", async () => {
    const content = JSON.stringify({ objective: "build", reason: "A tested tool is useful.", confidence: 0.8 });
    let requestBody: Record<string, unknown> | undefined;
    const cognition = new OpenAICompatibleCognition({
      baseUrl: "https://model.example/v1",
      apiKey: "test-secret",
      model: "test-model",
      fetchImpl: async (_url, init) => {
        requestBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            choices: [{ message: { content } }],
            usage: { prompt_tokens: 120, completion_tokens: 20 },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      },
    });
    const agent = startRuntime({ population: 1 }).state.inhabitants[0];
    const decision = await cognition.decide({
      tick: 1,
      agent,
      choices: [
        { objective: "explore", weight: 2 },
        { objective: "build", weight: 3 },
      ],
    });
    expect(decision.objective).toBe("build");
    expect(decision.reason).toBe("A tested tool is useful.");
    expect(decision.confidence).toBe(0.8);
    expect(decision.promptHash).toHaveLength(64);
    expect(decision.outputHash).toBe(createHash("sha256").update(content).digest("hex"));
    expect(decision.inputTokens).toBe(120);
    expect(decision.outputTokens).toBe(20);
    expect(requestBody?.model).toBe("test-model");
    expect(requestBody?.max_completion_tokens).toBe(800);
    expect(requestBody?.reasoning).toEqual({ effort: "low" });
    const responseFormat = requestBody?.response_format as { json_schema?: { strict?: boolean } };
    expect(responseFormat.json_schema?.strict).toBe(true);
  });

  it("rejects an objective outside the allowed set", async () => {
    const cognition = new OpenAICompatibleCognition({
      baseUrl: "https://model.example/v1",
      model: "test-model",
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ objective: "external", reason: "Open it.", confidence: 0.9 }) } }],
          }),
          { status: 200 },
        ),
    });
    await expect(
      cognition.decide({
        tick: 1,
        agent: startRuntime({ population: 1 }).state.inhabitants[0],
        choices: [{ objective: "explore", weight: 1 }],
      }),
    ).rejects.toThrow(/outside the allowed set/);
  });
});

describe("model-driven runtime evidence", () => {
  it("records every model output as a historical input and keeps the deterministic fallback", async () => {
    const fake: CognitionProvider = {
      provider: "test-provider",
      model: "test-model",
      async decide(input) {
        return {
          objective: input.choices[0].objective,
          reason: "Choose the first bounded option.",
          confidence: 0.7,
          provider: "test-provider",
          model: "test-model",
          promptHash: "a".repeat(64),
          outputHash: "b".repeat(64),
          inputTokens: 10,
          outputTokens: 5,
          latencyMs: 2,
        };
      },
    };
    const started = startRuntime({ seed: 7, ticks: 6, population: 1 });
    let state = started.state;
    const events: RuntimeEvent[] = [...started.events];
    for (let index = 0; index < 6; index += 1) {
      const step = await stepRuntime(state, fakeExecutor, fake);
      state = step.state;
      events.push(...step.events);
    }
    expect(state.counters.modelCalls).toBe(6);
    expect(events.filter((event) => event.type === "model_decision")).toHaveLength(6);
    expect(events.filter((event) => event.type === "model_error")).toHaveLength(0);
    const experiment = buildRuntimeExperiment(state, events, fakeExecutor, {
      ...fakePersistence,
      eventCount: events.length,
      lastEventHash: state.lastEventHash,
      recoveredAtTick: state.tick,
    });
    expect(experiment.metadata.deterministic).toBe(false);
    expect(experiment.model.mode).toBe("model");
    expect(experiment.model.provider).toBe("test-provider");
    expect(experiment.model.invocations).toHaveLength(6);
    expect(experiment.model.invocations[0].promptHash).toHaveLength(64);
    expect(experiment.model.invocations[0].outputHash).toHaveLength(64);
    expect(experiment.model.deterministicDecisions).toBe(0);
    expect(experiment.boundaries.externalActions).toBe(0);
    expect(experiment.boundaries.externalAuthorized).toBe(0);
  });

  it("falls back to the heuristic policy when the model fails", async () => {
    const failing: CognitionProvider = {
      provider: "test-provider",
      model: "test-model",
      async decide() {
        throw new Error("provider unavailable");
      },
    };
    const started = startRuntime({ seed: 7, ticks: 3, population: 1 });
    let state = started.state;
    const events: RuntimeEvent[] = [...started.events];
    for (let index = 0; index < 3; index += 1) {
      const step = await stepRuntime(state, fakeExecutor, failing);
      state = step.state;
      events.push(...step.events);
    }
    expect(state.counters.modelCalls).toBe(3);
    expect(events.filter((event) => event.type === "model_error")).toHaveLength(3);
    expect(events.filter((event) => event.type === "objective_formed")).toHaveLength(3);
    const experiment = buildRuntimeExperiment(state, events, fakeExecutor, {
      ...fakePersistence,
      eventCount: events.length,
      lastEventHash: state.lastEventHash,
      recoveredAtTick: state.tick,
    });
    expect(experiment.model.mode).toBe("model");
    expect(experiment.model.modelFailures).toBe(3);
    expect(experiment.model.invocations).toHaveLength(0);
  });
});
