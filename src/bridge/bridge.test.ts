import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import type { FrontierProject, FrontierRunSummary } from "../frontier/agent";
import { ContinuumControlPlane } from "../continuum/control-plane";
import { ContinuumStore } from "../continuum/store";
import { ContinuumSupervisor } from "../continuum/supervisor";
import type { PublicProject } from "../continuum/types";
import { signRequest } from "./auth";
import { SrpBridge } from "./server";
import { createSrpClient } from "../../integration/infinity/spikes/infinity-authority/srp-client.mjs";
import { createPortZeroSrp } from "../../integration/infinity/spikes/infinity-authority/port-zero-srp.mjs";

const roots: string[] = [];
const bridges: SrpBridge[] = [];
const planes: ContinuumControlPlane[] = [];
const SECRET = "test-srp-secret-with-at-least-32-characters";
const SRP_TOKEN = "test-srp-upstream-token-with-at-least-16";
const KEY_ID = "infinity-test";

afterEach(async () => {
  while (bridges.length > 0) await (bridges.pop() as SrpBridge).stop();
  while (planes.length > 0) await (planes.pop() as ContinuumControlPlane).stop();
  while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true });
});

function makeStore(): ContinuumStore {
  const root = mkdtempSync(resolve(tmpdir(), "portzero-bridge-test-"));
  roots.push(root);
  const store = new ContinuumStore({
    root,
    globalTokenLimit: 10_000,
    globalUsdLimit: 100,
    inhabitantTokenLimit: 5_000,
  });
  store.createInhabitant({ id: "I-001", name: "Noa Lund", habitatId: "i-001" });
  return store;
}

async function plane(store: ContinuumStore, projects: () => PublicProject[] = () => []): Promise<ContinuumControlPlane> {
  const control = new ContinuumControlPlane({
    store,
    adminToken: "admin-test-token",
    srpToken: SRP_TOKEN,
    host: "127.0.0.1",
    port: 0,
    rateLimitPerMinute: 10_000,
    world: () =>
      store.publicWorld({
        host: "test-host",
        processStartedAt: new Date().toISOString(),
        supervisor: "running",
        projects: projects(),
        services: 0,
        artifacts: 0,
        externalActions: 0,
        externalAuthorized: 0,
        activeLeases: 0,
      }),
    supervisorStatus: () => ({ running: true }),
  });
  await control.start();
  planes.push(control);
  return control;
}

async function bridge(control: ContinuumControlPlane): Promise<SrpBridge> {
  const root = mkdtempSync(resolve(tmpdir(), "portzero-bridge-state-"));
  roots.push(root);
  const server = new SrpBridge({
    host: "127.0.0.1",
    port: 0,
    upstreamUrl: `http://${control.address.host}:${control.address.port}`,
    upstreamToken: SRP_TOKEN,
    secret: SECRET,
    keyId: KEY_ID,
    statePath: resolve(root, "state.json"),
    bodyLimitBytes: 64 * 1024,
    clockSkewSeconds: 300,
    requestTimeoutMs: 5_000,
    rateLimitPerMinute: 10_000,
  });
  await server.start();
  bridges.push(server);
  return server;
}

interface SignedOptions {
  method?: string;
  body?: Record<string, unknown>;
  secret?: string;
  keyId?: string;
  timestamp?: string;
  nonce?: string;
}

async function signed(
  base: string,
  path: string,
  options: SignedOptions = {},
): Promise<{ response: Response; body: Record<string, unknown> }> {
  const method = options.method ?? (options.body ? "POST" : "GET");
  const payload = options.body ? JSON.stringify(options.body) : "";
  const timestamp = options.timestamp ?? String(Math.floor(Date.now() / 1_000));
  const nonce = options.nonce ?? randomBytes(12).toString("hex");
  const headers = signRequest(options.secret ?? SECRET, {
    keyId: options.keyId ?? KEY_ID,
    timestamp,
    nonce,
    method,
    pathWithQuery: path,
    body: payload,
  });
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      "x-srp-key-id": headers.keyId,
      "x-srp-timestamp": headers.timestamp,
      "x-srp-nonce": headers.nonce,
      "x-srp-signature": headers.signature,
    },
    body: options.body ? payload : undefined,
  });
  return { response, body: (await response.json()) as Record<string, unknown> };
}

function messageBody(idempotencyKey = "first-contact-message-0001"): Record<string, unknown> {
  return {
    idempotencyKey,
    human: { id: "human-001", name: "Amina Yusuf" },
    toInhabitantId: "I-001",
    subject: "First contact",
    body: "I am entering from INFINITY. What are you working on?",
  };
}

describe("INFINITY SRP transport", () => {
  it("persists Covenant-scoped messages and replies across adapter restart", async () => {
    const store = makeStore();
    const server = await bridge(await plane(store));
    const root = mkdtempSync(resolve(tmpdir(), "infinity-srp-cache-")); roots.push(root);
    const covenantId = "12345678-1234-1234-1234-123456789abc";
    const config = { url: `http://127.0.0.1:${server.address.port}`, keyId: KEY_ID, secret: SECRET,
      covenantId, humanId: "test-human", humanName: "Test Human", inhabitantId: "I-001", cachePath: resolve(root, "cache.sqlite") };
    let adapter = createPortZeroSrp(config);
    const input = { requestId: "abcdefab-cdef-abcd-efab-cdefabcdefab", text: "Hello" };
    await expect(adapter.read("00000000-0000-0000-0000-000000000000")).rejects.toMatchObject({ status: 404 });
    const entered = { requestId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa", state: "entered" };
    await adapter.presence(covenantId, entered);
    expect((await adapter.presence(covenantId, entered)).replayed).toBe(true);
    const sent = await adapter.ask(covenantId, input);
    expect((await adapter.ask(covenantId, input)).id).toBe(sent.id);
    expect((await adapter.read(covenantId)).messages).toHaveLength(1);
    await adapter.presence(covenantId, { requestId: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", state: "left" });
    store.createReplyToHuman({ fromInhabitantId: "I-001", humanId: "test-human", subject: "Reply", body: "A test reply" });
    adapter.close();
    adapter = createPortZeroSrp(config);
    const result = await adapter.read(covenantId);
    expect(result.messages.map((message: { body: string }) => message.body)).toEqual(["Hello", "A test reply"]);
    adapter.close();
  });
  it("sends signed idempotent messages and reads them through the real bridge", async () => {
    const store = makeStore();
    const control = await plane(store);
    const server = await bridge(control);
    const client = createSrpClient({ url: `http://127.0.0.1:${server.address.port}`, keyId: KEY_ID, secret: SECRET });
    const presence = { human: { id: "human-001", name: "Amina Yusuf" }, state: "entered", idempotencyKey: "infinity-test-presence-0001" };
    await client.presence(presence);
    expect((await client.presence(presence)).replayed).toBe(true);
    const first = await client.message(messageBody("infinity-isolated-message-0001"));
    const second = await client.message(messageBody("infinity-isolated-message-0001"));
    expect(first.message.id).toBe(second.message.id);
    expect(second.replayed || second.duplicate).toBe(true);
    const digest = await client.digest({ humanId: "human-001" });
    expect(digest.messages).toHaveLength(1);
    expect(digest.messages[0].id).toBe(first.message.id);
    expect(digest.events.some((event: { type: string }) => event.type === "human.entered")).toBe(true);
  });
});

function fakeAgent() {
  let project: FrontierProject | undefined;
  return {
    createProject(input: { inhabitantId: string; habitatId: string; id?: string }): FrontierProject {
      const now = new Date().toISOString();
      project = {
        format: "portzero.frontier/1",
        version: "0.1.0",
        id: input.id ?? "continuum-i-001",
        inhabitantId: input.inhabitantId,
        habitatId: input.habitatId,
        createdAt: now,
        updatedAt: now,
        status: "active",
        history: [],
        steps: [],
        modelCalls: 0,
        inputTokens: 0,
        outputTokens: 0,
        startedAt: now,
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
      return project;
    },
    loadProject(): FrontierProject {
      if (!project) throw new Error("No project.");
      return project;
    },
    listProjects(): FrontierProject[] {
      return project ? [project] : [];
    },
    resumeProject(): FrontierProject {
      if (!project) throw new Error("No project.");
      project.status = "active";
      return project;
    },
    async step(current: FrontierProject): Promise<FrontierProject> {
      const now = new Date().toISOString();
      current.steps.push({
        index: current.steps.length,
        at: now,
        action: { thought: "Test continuation.", action: "finish", args: { summary: "Completed while the human was away." } },
        result: { ok: true },
        durationMs: 1,
      });
      current.status = "completed";
      current.pauseReason = "completed";
      current.summary = "Completed an independent test objective while the human was away.";
      current.updatedAt = now;
      return current;
    },
    writeEvidence(current: FrontierProject): FrontierRunSummary {
      return {
        id: current.id,
        inhabitantId: current.inhabitantId,
        habitatId: current.habitatId,
        status: current.status,
        steps: current.steps.length,
        modelCalls: 0,
        inputTokens: 0,
        outputTokens: 0,
        browserVisits: 0,
        services: 0,
        artifacts: 0,
        durationMs: 1,
        invalidActions: 0,
        digest: "a".repeat(64),
        evidencePath: "test",
        projectPath: "test",
      };
    },
    async close(): Promise<void> {},
  };
}

describe("SRP bridge", () => {
  it("authenticates a human message, deduplicates it, and returns a durable reply", async () => {
    const store = makeStore();
    const control = await plane(store);
    const server = await bridge(control);
    const base = `http://${server.address.host}:${server.address.port}`;

    const first = await signed(base, "/srp/v1/messages", { body: messageBody() });
    expect(first.response.status).toBe(201);
    expect(first.body.replayed).toBe(false);
    expect((first.body.message as { from: string }).from).toBe("human.human-001");
    expect(store.messageCursor).toBe(1);

    const duplicate = await signed(base, "/srp/v1/messages", { body: messageBody() });
    expect(duplicate.response.status).toBe(200);
    expect(duplicate.body.replayed).toBe(true);
    expect(store.messageCursor).toBe(1);

    store.createReplyToHuman({
      fromInhabitantId: "I-001",
      humanId: "human-001",
      subject: "Re: First contact",
      body: "I am testing a durable project. I will continue while you are away.",
    });
    const digest = await signed(base, "/srp/v1/digest?humanId=human-001&afterEvent=0&afterMessage=0");
    expect(digest.response.status).toBe(200);
    const messages = digest.body.messages as Array<{ from: string; to: string }>;
    expect(messages.some((message) => message.from === "human.human-001")).toBe(true);
    expect(messages.some((message) => message.from === "I-001" && message.to === "human.human-001")).toBe(true);
    expect((digest.body.cursors as { events: number }).events).toBeGreaterThan(0);
  });

  it("serializes concurrent retries of the same idempotency key", async () => {
    const store = makeStore();
    const control = await plane(store);
    const server = await bridge(control);
    const base = `http://${server.address.host}:${server.address.port}`;
    const body = messageBody("concurrent-first-contact-0001");
    const results = await Promise.all([
      signed(base, "/srp/v1/messages", { body }),
      signed(base, "/srp/v1/messages", { body }),
    ]);
    expect(results.map((result) => result.response.status).sort()).toEqual([200, 201]);
    expect(store.messageCursor).toBe(1);
  });

  it("rejects bad signatures, stale timestamps, unknown keys, and replayed nonces", async () => {
    const store = makeStore();
    const control = await plane(store);
    const server = await bridge(control);
    const base = `http://${server.address.host}:${server.address.port}`;

    const badSignature = await signed(base, "/srp/v1/messages", {
      body: messageBody("bad-signature-message-0001"),
      secret: "wrong-secret-with-at-least-32-characters",
    });
    expect(badSignature.response.status).toBe(401);

    const stale = await signed(base, "/srp/v1/messages", {
      body: messageBody("stale-timestamp-message-0001"),
      timestamp: String(Math.floor(Date.now() / 1_000) - 3_600),
    });
    expect(stale.response.status).toBe(401);

    const unknown = await signed(base, "/srp/v1/messages", {
      body: messageBody("unknown-key-message-0001"),
      keyId: "not-infinity",
    });
    expect(unknown.response.status).toBe(401);

    const nonce = "replay-nonce-0000000000000001";
    const first = await signed(base, "/srp/v1/messages", {
      body: messageBody("replay-message-0000001"),
      nonce,
    });
    expect(first.response.status).toBe(201);
    const replay = await signed(base, "/srp/v1/messages", {
      body: messageBody("replay-message-0000001"),
      nonce,
    });
    expect(replay.response.status).toBe(401);
    expect(store.messageCursor).toBe(1);

    const unsigned = await fetch(`${base}/srp/v1/capabilities`);
    expect(unsigned.status).toBe(401);
  });

  it("supports the first-contact return path with the real scheduler and a deterministic test agent", async () => {
    const store = makeStore();
    const supervisor = new ContinuumSupervisor({
      store,
      agentFor: () => fakeAgent(),
      intervalMs: 60_000,
      maxConcurrent: 1,
    });
    const control = await plane(store, () => supervisor.status().projects);
    const server = await bridge(control);
    const base = `http://${server.address.host}:${server.address.port}`;

    const contact = await signed(base, "/srp/v1/messages", { body: messageBody("return-path-message-0001") });
    expect(contact.response.status).toBe(201);
    const entered = await signed(base, "/srp/v1/presence", {
      body: {
        idempotencyKey: "return-path-presence-enter-01",
        human: { id: "human-001", name: "Amina Yusuf" },
        state: "entered",
      },
    });
    expect(entered.response.status).toBe(201);
    const before = await signed(base, "/srp/v1/digest?humanId=human-001&afterEvent=0&afterMessage=0");
    const eventCursor = (before.body.cursors as { events: number }).events;
    const messageCursor = (before.body.cursors as { messages: number }).messages;

    const left = await signed(base, "/srp/v1/presence", {
      body: {
        idempotencyKey: "return-path-presence-leave-01",
        human: { id: "human-001", name: "Amina Yusuf" },
        state: "left",
      },
    });
    expect(left.response.status).toBe(201);

    await supervisor.tick();
    store.createReplyToHuman({
      fromInhabitantId: "I-001",
      humanId: "human-001",
      subject: "Work completed during your absence",
      body: "The test project completed. The evidence is in the project event.",
    });
    const after = await signed(
      base,
      `/srp/v1/digest?humanId=human-001&afterEvent=${eventCursor}&afterMessage=${messageCursor}&limit=100`,
    );
    expect(after.response.status).toBe(200);
    const world = after.body.world as { projects: Array<{ status: string }> };
    expect(world.projects.some((project) => project.status === "completed")).toBe(true);
    expect((after.body.events as Array<{ type: string }>).some((event) => event.type === "project.completed")).toBe(true);
    expect((after.body.messages as Array<{ to: string }>).some((message) => message.to === "human.human-001")).toBe(true);
  });

  it("refuses a public bind or a non-loopback upstream", async () => {
    const root = mkdtempSync(resolve(tmpdir(), "portzero-bridge-guard-"));
    roots.push(root);
    const base = {
      port: 0,
      upstreamUrl: "http://127.0.0.1:8787",
      upstreamToken: SRP_TOKEN,
      secret: SECRET,
      keyId: KEY_ID,
      statePath: resolve(root, "state.json"),
      bodyLimitBytes: 64 * 1024,
      clockSkewSeconds: 300,
      requestTimeoutMs: 5_000,
      rateLimitPerMinute: 10_000,
    };
    const publicBind = new SrpBridge({ ...base, host: "0.0.0.0" });
    await expect(publicBind.start()).rejects.toThrow(/loopback/);
    const remoteUpstream = new SrpBridge({ ...base, host: "127.0.0.1", upstreamUrl: "https://example.com" });
    await expect(remoteUpstream.start()).rejects.toThrow(/upstream/);
  });
});
