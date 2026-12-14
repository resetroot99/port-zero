import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { FrontierProject, FrontierRunSummary } from "../frontier/agent";
import { ContinuumStore } from "./store";
import { ContinuumSupervisor, type SupervisorAgent } from "./supervisor";

const roots: string[] = [];

function temporaryRoot(): string {
  const root = mkdtempSync(resolve(tmpdir(), "portzero-supervisor-test-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true });
});

function project(id: string, inhabitantId: string): FrontierProject {
  const now = new Date().toISOString();
  return {
    format: "portzero.frontier/1",
    version: "0.1.0",
    id,
    inhabitantId,
    habitatId: `i-${inhabitantId.toLowerCase()}`,
    createdAt: now,
    updatedAt: now,
    status: "active",
    history: [],
    steps: [],
    modelCalls: 0,
    inputTokens: 0,
    outputTokens: 0,
    startedAt: now,
    budgetWindow: { startedAt: now, steps: 0, modelCalls: 0, inputTokens: 0, outputTokens: 0 },
    invalidActions: 0,
    browserVisits: 0,
    services: [],
    artifacts: [],
    boundaries: {
      externalActions: 0,
      externalAuthorized: 0,
      activeLeases: 0,
      browserReadOnly: true,
      terminalNetworkPolicy: "gateway-only",
      modelAuthority: "none",
    },
    limitations: [],
  };
}

class FakeAgent implements SupervisorAgent {
  readonly projects = new Map<string, FrontierProject>();
  stepCount = 0;
  closed = false;
  constructor(
    readonly pauseEachStep = false,
    readonly failEachStep = false,
    readonly completeEachStep = false,
  ) {}

  createProject(input: { inhabitantId: string; habitatId: string; id?: string }): FrontierProject {
    const value = project(input.id ?? `P-${input.inhabitantId}`, input.inhabitantId);
    value.habitatId = input.habitatId;
    this.projects.set(value.id, value);
    return value;
  }
  loadProject(id: string): FrontierProject {
    const value = this.projects.get(id);
    if (!value) throw new Error("missing");
    return JSON.parse(JSON.stringify(value)) as FrontierProject;
  }
  listProjects(): FrontierProject[] {
    return [...this.projects.values()];
  }
  resumeProject(id: string): FrontierProject {
    const value = this.loadProject(id);
    value.status = "active";
    value.endedAt = undefined;
    value.budgetWindow = { startedAt: new Date().toISOString(), steps: 0, modelCalls: 0, inputTokens: 0, outputTokens: 0 };
    this.projects.set(id, value);
    return value;
  }
  async step(value: FrontierProject): Promise<FrontierProject> {
    this.stepCount += 1;
    const current = JSON.parse(JSON.stringify(value)) as FrontierProject;
    if (this.failEachStep) {
      current.status = "failed";
      current.endedAt = new Date().toISOString();
    } else {
      current.steps.push({
        index: current.steps.length + 1,
        at: new Date().toISOString(),
        action: { thought: "test step", action: "finish", args: {} },
        result: { ok: true },
        durationMs: 1,
      });
      if (this.pauseEachStep) {
        current.status = "paused";
        current.pauseReason = "max-steps";
        current.endedAt = new Date().toISOString();
      } else if (this.completeEachStep) {
        current.status = "completed";
        current.endedAt = new Date().toISOString();
      }
    }
    current.updatedAt = new Date().toISOString();
    this.projects.set(current.id, current);
    return current;
  }
  writeEvidence(value: FrontierProject): FrontierRunSummary {
    return {
      id: value.id,
      inhabitantId: value.inhabitantId,
      habitatId: value.habitatId,
      status: value.status,
      steps: value.steps.length,
      modelCalls: value.modelCalls,
      inputTokens: value.inputTokens,
      outputTokens: value.outputTokens,
      browserVisits: 0,
      services: 0,
      artifacts: 0,
      durationMs: 0,
      invalidActions: 0,
      digest: "a".repeat(64),
      evidencePath: "test",
      projectPath: "test",
    };
  }
  async close(): Promise<void> {
    this.closed = true;
  }
}

function storeWithInhabitants(tokenLimit = 10_000): ContinuumStore {
  const store = new ContinuumStore({
    root: temporaryRoot(),
    globalTokenLimit: 100_000,
    globalUsdLimit: 100,
    inhabitantTokenLimit: tokenLimit,
  });
  store.createInhabitant({ id: "I-001", name: "Noa Lund", habitatId: "i-001" });
  store.createInhabitant({ id: "I-002", name: "Maren Brisk", habitatId: "i-002" });
  return store;
}

describe("continuum supervisor", () => {
  it("creates one durable project per inhabitant and advances fairly", async () => {
    const store = storeWithInhabitants();
    const agents = new Map<string, FakeAgent>();
    const supervisor = new ContinuumSupervisor({
      store,
      maxConcurrent: 2,
      intervalMs: 1,
      resumeCooldownMs: 0,
      retryCooldownMs: 0,
      agentFor: (inhabitant) => {
        const agent = new FakeAgent();
        agents.set(inhabitant.id, agent);
        return agent;
      },
    });
    await supervisor.tick();
    expect(store.eventsSince(50).filter((event) => event.type === "project.created")).toHaveLength(2);
    expect(store.eventsSince(50).filter((event) => event.type === "project.stepped")).toHaveLength(2);
    expect(supervisor.status().projects).toHaveLength(2);
    expect(supervisor.world().counts.projects).toBe(2);
    expect(supervisor.world().availability.supervisor).toBe("stopped");
    await supervisor.tick();
    expect(agents.get("I-001")?.stepCount).toBe(2);
    expect(agents.get("I-002")?.stepCount).toBe(2);
  });

  it("resumes a bounded window after cooldown instead of abandoning the project", async () => {
    const store = storeWithInhabitants();
    store.setInhabitantStatus("I-002", "paused");
    const agent = new FakeAgent(true);
    const supervisor = new ContinuumSupervisor({
      store,
      maxConcurrent: 1,
      resumeCooldownMs: 0,
      retryCooldownMs: 0,
      agentFor: () => agent,
    });
    await supervisor.tick();
    expect(supervisor.status().projects[0].status).toBe("paused");
    await supervisor.tick();
    expect(store.eventsSince(50).some((event) => event.type === "project.resumed")).toBe(true);
    expect(agent.stepCount).toBe(2);
  });

  it("retries a failed project a bounded number of times", async () => {
    const store = storeWithInhabitants();
    store.setInhabitantStatus("I-002", "paused");
    const agent = new FakeAgent(false, true);
    const supervisor = new ContinuumSupervisor({
      store,
      maxConcurrent: 1,
      maxRetries: 1,
      retryCooldownMs: 0,
      agentFor: () => agent,
    });
    await supervisor.tick();
    expect(store.eventsSince(50).some((event) => event.type === "project.failed")).toBe(true);
    await supervisor.tick();
    expect(store.eventsSince(50).some((event) => event.type === "project.retried")).toBe(true);
    await supervisor.tick();
    expect(store.eventsSince(50).some((event) => event.type === "project.retry_exhausted")).toBe(true);
    expect(agent.stepCount).toBe(2);
  });

  it("reopens a completed project after the continuation cooldown", async () => {
    const store = storeWithInhabitants();
    store.setInhabitantStatus("I-002", "paused");
    const agent = new FakeAgent(false, false, true);
    const supervisor = new ContinuumSupervisor({
      store,
      maxConcurrent: 1,
      continuationCooldownMs: 0,
      agentFor: () => agent,
    });
    await supervisor.tick();
    expect(supervisor.status().projects[0].status).toBe("completed");
    await supervisor.tick();
    expect(store.eventsSince(50).some((event) => event.type === "project.continued")).toBe(true);
    expect(agent.stepCount).toBe(2);
    expect(supervisor.status().projects[0].status).toBe("completed");
  });

  it("wakes a completed project immediately when a human message is waiting", async () => {
    const store = storeWithInhabitants();
    store.setInhabitantStatus("I-002", "paused");
    const agent = new FakeAgent(false, false, true);
    const supervisor = new ContinuumSupervisor({
      store,
      maxConcurrent: 1,
      continuationCooldownMs: 3_600_000,
      agentFor: () => agent,
    });
    await supervisor.tick();
    expect(supervisor.status().projects[0].status).toBe("completed");
    store.createHumanMessage({
      humanId: "visitor-001",
      humanName: "Amina Yusuf",
      to: "I-001",
      subject: "Are you there?",
      body: "I returned and would like to hear what happened.",
      idempotencyKey: "supervisor-wake-message-0001",
    });
    await supervisor.tick();
    expect(store.eventsSince(50).some((event) => event.type === "project.woken")).toBe(true);
    expect(agent.stepCount).toBe(2);
  });

  it("does not call a model when the host budget is exhausted", async () => {
    const store = storeWithInhabitants(1);
    store.setInhabitantStatus("I-002", "paused");
    const agent = new FakeAgent();
    const supervisor = new ContinuumSupervisor({
      store,
      maxConcurrent: 1,
      budgetCheckTokens: 100,
      agentFor: () => agent,
    });
    await supervisor.tick();
    expect(agent.stepCount).toBe(0);
    expect(store.eventsSince(20).some((event) => event.type === "budget.skipped")).toBe(true);
  });

  it("closes every agent on shutdown", async () => {
    const store = storeWithInhabitants();
    const agents: FakeAgent[] = [];
    const supervisor = new ContinuumSupervisor({
      store,
      agentFor: () => {
        const agent = new FakeAgent();
        agents.push(agent);
        return agent;
      },
    });
    await supervisor.tick();
    await supervisor.stop();
    expect(agents.every((agent) => agent.closed)).toBe(true);
  });
});
