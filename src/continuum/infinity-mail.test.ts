import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { answerInfinityMail } from "./infinity-mail";
import { ModelGateway } from "./model-gateway";
import { ContinuumStore } from "./store";

it("leaves mail pending when inference is unavailable and never sends a fallback", async () => {
  const root = mkdtempSync(join(tmpdir(), "infinity-mail-"));
  try {
    const store = new ContinuumStore({ root });
    store.createInhabitant({ id: "fixture-relay", name: "Mailbox fixture", habitatId: "fixture-relay", paused: true });
    store.createInhabitant({ id: "fixture-peer", name: "Peer fixture", habitatId: "fixture-peer" });
    const completeMessages = vi.fn().mockRejectedValue(new Error("Local model unavailable"));
    const gateway = new ModelGateway(store, [{
      id: "failure-fixture", capabilities: ["mail"],
      chat: { completeMessages, provider: "fixture", model: "unavailable" },
    }]);
    const options = { store, gateway, traveler: "fixture-relay", inhabitant: "fixture-peer", projects: [] };
    await answerInfinityMail(options);
    expect(completeMessages).not.toHaveBeenCalled();
    const thread = "infinity-" + createHash("sha256").update(JSON.stringify(["fixture-relay", "fixture-peer"])).digest("hex").slice(0, 32);
    store.createMessage({
      from: "fixture-relay", to: "fixture-peer", subject: "INFINITY conversation", thread, body: "Transport failure check",
    });
    await expect(answerInfinityMail(options)).rejects.toThrow("Local model unavailable");
    expect(completeMessages).toHaveBeenCalledOnce();
    expect(store.listMessages("fixture-peer", { unreadOnly: true })).toHaveLength(1);
    expect(store.listMessages("fixture-peer", { box: "sent" })).toHaveLength(0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
