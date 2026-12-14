import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ContinuumControlPlane } from "./control-plane";
import { runConformance } from "./conformance";
import { ContinuumStore } from "./store";

const roots: string[] = [];
const planes: ContinuumControlPlane[] = [];

afterEach(async () => {
  while (planes.length > 0) await (planes.pop() as ContinuumControlPlane).stop();
  while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true });
});

function makeStore(): { store: ContinuumStore; firstToken: string; secondToken: string } {
  const root = mkdtempSync(resolve(tmpdir(), "portzero-control-plane-test-"));
  roots.push(root);
  const store = new ContinuumStore({
    root,
    globalTokenLimit: 10_000,
    globalUsdLimit: 100,
    inhabitantTokenLimit: 5_000,
  });
  const first = store.createInhabitant({ id: "I-001", name: "Noa Lund", habitatId: "i-001" });
  const second = store.createInhabitant({ id: "I-002", name: "Maren Brisk", habitatId: "i-002" });
  return { store, firstToken: first.token, secondToken: second.token };
}

async function plane(store: ContinuumStore, options: { operatorReadToken?: string } = {}): Promise<ContinuumControlPlane> {
  const control = new ContinuumControlPlane({
    store,
    adminToken: "admin-test-token",
    operatorReadToken: options.operatorReadToken,
    host: "127.0.0.1",
    port: 0,
    rateLimitPerMinute: 10_000,
    world: () =>
      store.publicWorld({
        host: "test-host",
        processStartedAt: new Date().toISOString(),
        supervisor: "running",
        projects: [],
        services: 0,
        artifacts: 1,
        externalActions: 0,
        externalAuthorized: 0,
        activeLeases: 0,
      }),
    supervisorStatus: () => ({ running: true, cycles: 1 }),
    artifacts: () => [
      {
        id: "art-test",
        sourceHash: "a".repeat(64),
        status: "validated",
        permissions: { externalActions: false },
      },
    ],
    resumeProject: async (id) => ({ id, status: "active" }),
  });
  await control.start();
  planes.push(control);
  return control;
}

describe("continuum control plane", () => {
  it("serves public observation without a token and rejects private access", async () => {
    const { store, firstToken } = makeStore();
    const control = await plane(store);
    const base = `http://${control.address.host}:${control.address.port}`;
    const worldResponse = await fetch(`${base}/api/public/world`);
    expect(worldResponse.status).toBe(200);
    expect(worldResponse.headers.get("access-control-allow-origin")).toBe("*");
    const world = (await worldResponse.json()) as { format: string; availability: { supervisor: string } };
    expect(world.format).toBe("portzero.world/1");
    expect(world.availability.supervisor).toBe("running");
    expect((await fetch(`${base}/api/me`)).status).toBe(401);
    const me = await fetch(`${base}/api/me`, { headers: { authorization: `Bearer ${firstToken}` } });
    expect(me.status).toBe(200);
    const body = (await me.json()) as { inhabitant: { id: string } };
    expect(body.inhabitant.id).toBe("I-001");
  });

  it("supports persistent messaging, capability proposals, and independent operator decisions", async () => {
    const { store, firstToken } = makeStore();
    const control = await plane(store);
    const base = `http://${control.address.host}:${control.address.port}`;
    const message = await fetch(`${base}/api/me/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${firstToken}`, "content-type": "application/json" },
      body: JSON.stringify({ to: "I-002", subject: "Package registry", body: "Can you review the proposal?" }),
    });
    expect(message.status).toBe(201);
    const messageBody = (await message.json()) as { message: { id: string } };
    expect(messageBody.message.id).toMatch(/^msg-/);
    const proposal = await fetch(`${base}/api/me/capabilities`, {
      method: "POST",
      headers: { authorization: `Bearer ${firstToken}`, "content-type": "application/json" },
      body: JSON.stringify({
        title: "Internal package registry",
        kind: "integration",
        limitation: "No shared package channel.",
        purpose: "Inherit validated tools.",
        implementation: "Run a bounded registry behind the gateway.",
        estimatedCost: "one service",
        permissions: ["publish internal packages"],
        risks: ["dependency confusion"],
        research: ["inspected artifact adoption"],
      }),
    });
    expect(proposal.status).toBe(201);
    const proposalBody = (await proposal.json()) as { request: { id: string } };
    const decision = await fetch(`${base}/api/admin/capabilities/${proposalBody.request.id}/decide`, {
      method: "POST",
      headers: { authorization: "Bearer admin-test-token", "content-type": "application/json" },
      body: JSON.stringify({ status: "approved", reviewer: "operator", note: "Approved for an internal pilot." }),
    });
    expect(decision.status).toBe(200);
    const decisionBody = (await decision.json()) as { request: { status: string; decision: { independent: boolean } } };
    expect(decisionBody.request.status).toBe("approved");
    expect(decisionBody.request.decision.independent).toBe(true);
  });

  it("runs executable conformance checks against the live control plane", async () => {
    const { store, firstToken } = makeStore();
    const control = await plane(store);
    const base = `http://${control.address.host}:${control.address.port}`;
    const report = await runConformance(base, { inhabitantToken: firstToken });
    expect(report.format).toBe("portzero.conformance-report/1");
    expect(report.failed).toBe(0);
    expect(report.ok).toBe(true);
    expect(report.checks.some((check) => check.id === "event-chain" && check.ok)).toBe(true);
    expect(report.checks.some((check) => check.id === "artifact-exchange" && check.ok)).toBe(true);
  });

  it("creates an inhabitant token only once through the admin API", async () => {
    const { store } = makeStore();
    const control = await plane(store);
    const base = `http://${control.address.host}:${control.address.port}`;
    const response = await fetch(`${base}/api/admin/inhabitants`, {
      method: "POST",
      headers: { authorization: "Bearer admin-test-token", "content-type": "application/json" },
      body: JSON.stringify({ id: "I-003", name: "Sera Voss", habitatId: "i-003" }),
    });
    expect(response.status).toBe(201);
    const body = (await response.json()) as { token: string; inhabitant: { id: string } };
    expect(body.token).toMatch(/^pz_/);
    expect(body.inhabitant.id).toBe("I-003");
    const list = await fetch(`${base}/api/admin/inhabitants`, { headers: { authorization: "Bearer admin-test-token" } });
    const listed = (await list.json()) as { inhabitants: { tokenHash?: string }[] };
    expect(JSON.stringify(listed)).not.toContain("tokenHash");
  });

  it("serves a private operator console and suspends every active inhabitant", async () => {
    const { store } = makeStore();
    const control = await plane(store);
    const base = `http://${control.address.host}:${control.address.port}`;
    const page = await fetch(`${base}/operator`);
    expect(page.status).toBe(200);
    const html = await page.text();
    expect(html).toContain("Private operator console");
    expect(html).toContain("Suspend all inhabitants");
    expect(html).not.toContain("admin-test-token");

    const denied = await fetch(`${base}/api/admin/runtime/suspend`, { method: "POST" });
    expect(denied.status).toBe(401);
    const suspended = await fetch(`${base}/api/admin/runtime/suspend`, {
      method: "POST",
      headers: { authorization: "Bearer admin-test-token" },
    });
    expect(suspended.status).toBe(200);
    const suspendedBody = (await suspended.json()) as { suspended: string[] };
    expect(suspendedBody.suspended.sort()).toEqual(["I-001", "I-002"]);
    expect(store.listInhabitants().every((entry) => entry.status === "paused")).toBe(true);
    expect(store.eventCount("runtime.suspended")).toBe(1);

    const resumed = await fetch(`${base}/api/admin/runtime/resume`, {
      method: "POST",
      headers: { authorization: "Bearer admin-test-token" },
    });
    expect(resumed.status).toBe(200);
    expect(store.listInhabitants().every((entry) => entry.status === "active")).toBe(true);
    expect(store.eventCount("runtime.resumed")).toBe(1);
  });

  it("separates read-only operator access from mutating controls", async () => {
    const { store } = makeStore();
    const control = await plane(store, { operatorReadToken: "read-test-token" });
    const base = `http://${control.address.host}:${control.address.port}`;
    const status = await fetch(`${base}/api/admin/status`, {
      headers: { authorization: "Bearer read-test-token" },
    });
    expect(status.status).toBe(200);
    const denied = await fetch(`${base}/api/admin/runtime/suspend`, {
      method: "POST",
      headers: { authorization: "Bearer read-test-token" },
    });
    expect(denied.status).toBe(401);
    const started = await fetch(`${base}/api/admin/experiment/start`, {
      method: "POST",
      headers: { authorization: "Bearer admin-test-token", "content-type": "application/json" },
      body: JSON.stringify({ durationHours: 168, hardUsdLimit: 3 }),
    });
    expect(started.status).toBe(201);
    const startedBody = (await started.json()) as { status: { active: boolean; remainingUsd: number } };
    expect(startedBody.status.active).toBe(true);
    expect(startedBody.status.remainingUsd).toBe(3);
    const experiment = await fetch(`${base}/api/admin/experiment`, {
      headers: { authorization: "Bearer read-test-token" },
    });
    expect(experiment.status).toBe(200);
  });
});
