import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { ContinuumControlPlane } from "./control-plane";
import { ContinuumStore } from "./store";

it("scopes the relay, persists a relationship, rejects replay and preserves the last verified sync", async () => {
  const folder = mkdtempSync(join(tmpdir(), "infinity-link-"));
  const store = new ContinuumStore({ root: join(folder, "continuum") });
  const relay = store.createInhabitant({ id: "relay", name: "Relay fixture", habitatId: "relay", paused: true });
  const recipient = store.createInhabitant({ id: "target", name: "Participant fixture", habitatId: "target" });
  const plane = new ContinuumControlPlane({
    store, port: 0, infinityTravelerId: "relay", infinityInhabitantId: "target",
    supervisorStatus: () => ({}),
    world: () => store.publicWorld({
      host: "test", processStartedAt: new Date().toISOString(), supervisor: "running",
      projects: [], services: 0, artifacts: 0, externalActions: 0, externalAuthorized: 0, activeLeases: 0,
    }),
  });
  const address = await plane.start();
  const url = `http://127.0.0.1:${address.port}`;
  const modulePath = "../../integration/infinity/spikes/infinity-authority/port-zero-live.mjs";
  const { createPortZeroLive } = await import(modulePath);
  const covenantId = randomUUID();
  const options = { url, token: relay.token, covenantId, travelerId: "relay", inhabitantId: "target", cachePath: join(folder, "link.sqlite") };
  let link = createPortZeroLive(options);
  try {
    const headers = (token: string) => ({ Authorization: `Bearer ${token}` });
    expect((await fetch(url + "/api/me", { headers: headers(relay.token) })).status).toBe(403);
    expect((await fetch(url + "/api/integration/infinity/v1", { headers: headers(recipient.token) })).status).toBe(401);
    expect((await fetch(url + "/api/integration/infinity/v1", {
      method: "POST", headers: { ...headers(relay.token), "Content-Type": "application/json" },
      body: JSON.stringify({ inhabitantId: "different", requestId: randomUUID(), text: "Reject before delivery" }),
    })).status).toBe(409);
    await expect(link.read(randomUUID())).rejects.toMatchObject({ status: 404 });
    const input = { requestId: randomUUID(), text: "Transport test payload" };
    const first = await link.ask(covenantId, input);
    expect(await link.ask(covenantId, input)).toEqual(first);
    await expect(link.ask(covenantId, { ...input, text: "Changed payload" })).rejects.toMatchObject({ status: 409 });
    const next = await link.read(covenantId);
    expect(next.status).toBe("live");
    expect(next.relationship).toMatchObject({ relayId: "relay", inhabitantId: "target" });
    expect(next.messages).toEqual([first]);

    // These two records are transport fixtures, not inhabitant activity.
    const step = store.appendEvent("project.stepped", "target", { projectId: "fixture", step: 1 });
    store.appendEvent("project.stepped", "relay", { projectId: "unrelated", step: 2 });
    const sent = store.listMessages("target")[0];
    const reply = await fetch(url + "/api/me/messages", {
      method: "POST", headers: { ...headers(recipient.token), "Content-Type": "application/json" },
      body: JSON.stringify({ to: "relay", thread: sent.thread, subject: "Peer transport test", body: "Fixture payload" }),
    });
    expect(reply.status).toBe(201);
    const synced = await link.read(covenantId);
    expect(synced.events.map((event: { id: string }) => event.id)).toEqual([step.id]);
    expect(synced.messages).toHaveLength(2);
    expect((await link.read(covenantId)).events).toEqual(synced.events);
    expect((await fetch(url + "/api/integration/infinity/v1?offset=1&hash=" + "f".repeat(64), { headers: headers(relay.token) })).status).toBe(409);
    store.setInhabitantStatus("relay", "retired");
    expect(store.authenticate(relay.token)).toBeUndefined();
    await expect(link.read(covenantId)).rejects.toMatchObject({ status: 403 });
    await plane.stop();
    link.close();
    link = createPortZeroLive(options);
    const offline = await link.read(covenantId);
    expect(offline.status).toBe("stale");
    expect(offline.syncedAt).toBeTruthy();
    expect(offline.events).toEqual(synced.events);
    expect(offline.messages).toEqual(synced.messages);
  } finally {
    await plane.stop();
    link.close();
    rmSync(folder, { recursive: true, force: true });
  }
});
