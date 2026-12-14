import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { BudgetExceededError, ContinuumStore } from "./store";

const roots: string[] = [];

function temporaryRoot(): string {
  const root = mkdtempSync(resolve(tmpdir(), "portzero-continuum-test-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true });
});

function storeWithTwoInhabitants(overrides: { inhabitantTokenLimit?: number; inhabitantUsdLimit?: number } = {}): ContinuumStore {
  const store = new ContinuumStore({
    root: temporaryRoot(),
    globalTokenLimit: 10_000,
    globalUsdLimit: 100,
    inhabitantTokenLimit: overrides.inhabitantTokenLimit ?? 5_000,
    inhabitantUsdLimit: overrides.inhabitantUsdLimit ?? 50,
  });
  store.createInhabitant({ id: "I-001", name: "Noa Lund", habitatId: "i-001" });
  store.createInhabitant({ id: "I-002", name: "Maren Brisk", habitatId: "i-002" });
  return store;
}

describe("continuum store", () => {
  it("creates durable identities and authenticates bearer tokens without storing plaintext", () => {
    const store = storeWithTwoInhabitants();
    const inhabitant = store.getInhabitant("I-001");
    expect(inhabitant.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    const created = store.listInhabitants();
    expect(created).toHaveLength(2);
    expect(store.authenticate("not-a-token")).toBeUndefined();
    expect(store.authenticate("")).toBeUndefined();
    expect(store.verify().ok).toBe(true);
    expect(store.eventsSince(10).some((event) => event.type === "inhabitant.created")).toBe(true);
  });

  it("persists messages, read state, and causal events", () => {
    const store = storeWithTwoInhabitants();
    const message = store.createMessage({
      from: "I-001",
      to: "I-002",
      subject: "A shared problem",
      body: "Can we compare notes on the package registry?",
    });
    expect(message.causalEventId).toMatch(/^evt-/);
    const inbox = store.listMessages("I-002", { box: "inbox", unreadOnly: true });
    expect(inbox).toHaveLength(1);
    expect(inbox[0].from).toBe("I-001");
    store.markMessageRead("I-002", message.id);
    expect(store.listMessages("I-002", { unreadOnly: true })).toHaveLength(0);
    expect(store.eventsSince(20).some((event) => event.type === "message.read")).toBe(true);
  });

  it("requires independent review before a capability becomes available", () => {
    const store = storeWithTwoInhabitants();
    const request = store.createCapabilityRequest({
      inhabitantId: "I-001",
      title: "A package registry for inherited tools",
      kind: "integration",
      limitation: "There is no shared package distribution channel.",
      purpose: "Let validated tools be installed by another habitat.",
      implementation: "Run an internal registry and expose it through the gateway.",
      estimatedCost: "one host service and 1 GB storage",
      permissions: ["read and publish internal packages"],
      risks: ["dependency confusion", "unreviewed code execution"],
      research: ["inspected existing artifact adoption"],
    });
    expect(request.status).toBe("proposed");
    expect(() =>
      store.decideCapabilityRequest(request.id, {
        reviewer: "I-001",
        status: "approved",
        note: "I approve my own proposal.",
      }),
    ).toThrow(/independently/);
    const approved = store.decideCapabilityRequest(request.id, {
      reviewer: "operator",
      status: "approved",
      note: "Approved for a bounded internal pilot.",
    });
    expect(approved.status).toBe("approved");
    expect(approved.decision?.independent).toBe(true);
    expect(() =>
      store.decideCapabilityRequest(request.id, {
        reviewer: "operator",
        status: "implemented",
        note: "Registry is running.",
      }),
    ).not.toThrow();
  });

  it("reserves and settles model budgets, then suspends an account after an overrun", () => {
    const store = new ContinuumStore({
      root: temporaryRoot(),
      globalTokenLimit: 1_000,
      globalUsdLimit: 10,
      inhabitantTokenLimit: 100,
      inhabitantUsdLimit: 1,
    });
    store.createInhabitant({ id: "I-001", name: "Noa Lund", habitatId: "i-001" });
    const reservation = store.reserveBudget("I-001", 80, 0.1);
    expect(store.budgetStatus("I-001").tokensUsed).toBe(80);
    store.settleBudget(reservation, 120, 0.2);
    const status = store.budgetStatus("I-001");
    expect(status.tokensUsed).toBe(120);
    expect(status.status).toBe("suspended");
    expect(() => store.reserveBudget("I-001", 1)).toThrow(BudgetExceededError);
  });

  it("rejects a chain with a modified event", () => {
    const store = storeWithTwoInhabitants();
    store.createMessage({ from: "I-001", to: "I-002", subject: "Tamper test", body: "This line will be changed." });
    const eventsPath = resolve(store.root, "events.jsonl");
    const lines = readFileSync(eventsPath, "utf8").trim().split("\n");
    const last = JSON.parse(lines.at(-1) as string) as Record<string, unknown>;
    last.data = { messageId: "forged" };
    lines[lines.length - 1] = JSON.stringify(last);
    writeFileSync(eventsPath, `${lines.join("\n")}\n`, "utf8");
    expect(() => new ContinuumStore({ root: store.root })).toThrow(/hash|chain/);
  });

  it("projects a public world without private tokens or raw paths", () => {
    const store = storeWithTwoInhabitants();
    const world = store.publicWorld({
      host: "test-host",
      processStartedAt: new Date().toISOString(),
      supervisor: "running",
      projects: [
        {
          id: "continuum-i-001",
          inhabitantId: "I-001",
          habitatId: "i-001",
          status: "active",
          steps: 2,
          modelCalls: 2,
          inputTokens: 20,
          outputTokens: 10,
          services: 0,
          artifacts: 0,
          updatedAt: new Date().toISOString(),
        },
      ],
      services: 1,
      artifacts: 1,
      externalActions: 0,
      externalAuthorized: 0,
      activeLeases: 0,
    });
    expect(world.format).toBe("portzero.world/1");
    expect(world.availability.supervisor).toBe("running");
    expect(world.counts.inhabitants).toBe(2);
    expect(world.counts.projects).toBe(1);
    expect(world.counts.activeProjects).toBe(1);
    expect(JSON.stringify(world)).not.toContain("tokenHash");
    expect(world.boundaries.modelAuthority).toBe("none");
  });

  it("enforces a fixed experiment spending cap before and after settlement", () => {
    const store = new ContinuumStore({
      root: temporaryRoot(),
      globalTokenLimit: 100_000,
      globalUsdLimit: 3,
      inhabitantTokenLimit: 50_000,
      inhabitantUsdLimit: 3,
      experimentUsdLimit: 3,
    });
    store.createInhabitant({ id: "I-001", name: "Noa Lund", habitatId: "i-001" });
    const experiment = store.startExperiment({ durationHours: 168, hardUsdLimit: 3 });
    expect(experiment.status).toBe("running");
    expect(store.experimentStatus().active).toBe(true);
    const reservation = store.reserveBudget("I-001", 1_000, 1);
    store.settleBudget(reservation, 1_000, 2.1);
    expect(store.experimentStatus().spentUsd).toBeCloseTo(2.1, 5);
    expect(() => store.reserveBudget("I-001", 100, 1)).toThrow(/Experiment hard spending cap/);
    expect(store.experimentStatus().active).toBe(true);
    store.stopExperiment("operator stopped the experiment", "operator", false);
    expect(store.experimentStatus().active).toBe(false);
  });

  it("blocks model reservations when an experiment is required but not running", () => {
    const store = new ContinuumStore({
      root: temporaryRoot(),
      globalTokenLimit: 10_000,
      globalUsdLimit: 3,
      inhabitantTokenLimit: 5_000,
      inhabitantUsdLimit: 3,
      requireExperiment: true,
    });
    store.createInhabitant({ id: "I-001", name: "Noa Lund", habitatId: "i-001" });
    expect(() => store.reserveBudget("I-001", 100, 0.1)).toThrow(/No running experiment/);
    store.startExperiment({ durationHours: 168, hardUsdLimit: 3 });
    expect(() => store.reserveBudget("I-001", 100, 0.1)).not.toThrow();
  });

  it("lets an operator lower a budget without erasing durable usage", () => {
    const store = storeWithTwoInhabitants();
    store.reserveBudget("I-001", 100, 0.1);
    const updated = store.setBudgetLimits("I-001", { tokenLimit: 50, usdLimit: 0.05, activate: true });
    expect(updated.tokenLimit).toBe(50);
    expect(updated.usdLimit).toBe(0.05);
    expect(updated.tokensUsed).toBe(100);
    expect(updated.status).toBe("suspended");
    expect(store.budgetStatus("I-001").status).toBe("suspended");
  });

  it("lists unseen human messages for event-driven wake decisions", () => {
    const store = storeWithTwoInhabitants();
    const created = store.createHumanMessage({
      humanId: "visitor-001",
      humanName: "Amina Yusuf",
      to: "I-001",
      subject: "First contact",
      body: "I am here.",
      idempotencyKey: "unseen-message-key-0001",
    });
    expect(store.listUnseenHumanMessages("I-001")).toHaveLength(1);
    expect(store.listUnseenHumanMessages("I-001", [created.message.id])).toHaveLength(0);
    expect(store.listUnseenHumanMessages("I-002")).toHaveLength(0);
  });

  it("rotates a lost credential without creating a replacement identity", () => {
    const store = storeWithTwoInhabitants();
    const original = { ...store.getInhabitant("I-001") };
    const rotated = store.rotateInhabitantToken("I-001");
    expect(rotated.inhabitant.id).toBe(original.id);
    expect(rotated.inhabitant.name).toBe(original.name);
    expect(rotated.inhabitant.createdAt).toBe(original.createdAt);
    expect(rotated.inhabitant.budgetId).toBe(original.budgetId);
    expect(rotated.inhabitant.tokenHash).not.toBe(original.tokenHash);
    expect(store.listInhabitants()).toHaveLength(2);
    expect(store.authenticate(rotated.token)?.id).toBe("I-001");
    expect(store.verify().ok).toBe(true);
    expect(store.eventsSince(10).some((event) => event.type === "inhabitant.credential_rotated")).toBe(true);
    expect(() => store.rotateInhabitantToken("I-404")).toThrow(/does not exist/);
  });

  it("rejects wildcard authority and permissions outside the proposal", () => {
    const store = storeWithTwoInhabitants();
    expect(() => store.createCapabilityRequest({
      inhabitantId: "I-001",
      title: "Unbounded access",
      kind: "permission",
      limitation: "No access.",
      purpose: "Test the boundary.",
      implementation: "Grant everything.",
      estimatedCost: "none",
      permissions: ["*"],
      risks: ["unbounded authority"],
      research: ["reviewed the policy"],
    })).toThrow(/rejected/);
    const request = store.createCapabilityRequest({
      inhabitantId: "I-001",
      title: "Bounded artifact publication",
      kind: "capability",
      limitation: "No durable publication.",
      purpose: "Let another habitat inherit a tested utility.",
      implementation: "Add a workspace-scoped publish adapter.",
      estimatedCost: "one host adapter",
      permissions: ["artifact:write:own-workspace"],
      risks: ["a source file may contain a secret"],
      research: ["inspected the artifact registry"],
    });
    expect(() => store.decideCapabilityRequest(request.id, {
      reviewer: "operator",
      status: "approved",
      note: "Approved within the requested scope.",
      grantedPermissions: ["artifact:read:own-workspace"],
    })).toThrow(/not requested/);
    const approved = store.decideCapabilityRequest(request.id, {
      reviewer: "operator",
      status: "approved",
      note: "Approved within the requested scope.",
      grantedPermissions: ["artifact:write:own-workspace"],
    });
    expect(approved.grantedPermissions).toEqual(["artifact:write:own-workspace"]);
    expect(store.eventsSince(20).some((event) => event.type === "capability.decided")).toBe(true);
  });
});
