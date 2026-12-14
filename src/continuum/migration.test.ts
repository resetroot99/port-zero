import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ContinuumStore } from "./store";
import {
  exportMigrationBundle,
  importMigrationBundle,
  verifyContinuumRoot,
  verifyMigrationBundle,
} from "./migration";

const roots: string[] = [];

function temporaryRoot(): string {
  const root = mkdtempSync(resolve(tmpdir(), "portzero-migration-test-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true });
});

function populatedState() {
  const root = temporaryRoot();
  const continuumRoot = resolve(root, "continuum");
  const frontierRoot = resolve(root, "frontier");
  mkdirSync(resolve(frontierRoot, "habitats/i-001/workspace"), { recursive: true });
  mkdirSync(resolve(frontierRoot, "projects"), { recursive: true });
  mkdirSync(resolve(frontierRoot, "artifacts"), { recursive: true });
  mkdirSync(resolve(frontierRoot, "memory"), { recursive: true });
  writeFileSync(
    resolve(frontierRoot, "habitats/i-001.json"),
    `${JSON.stringify({ id: "i-001", inhabitantId: "I-001", status: "ready" }, null, 2)}\n`,
    "utf8",
  );
  const store = new ContinuumStore({
    root: continuumRoot,
    globalTokenLimit: 100_000,
    globalUsdLimit: 100,
    inhabitantTokenLimit: 50_000,
    inhabitantUsdLimit: 50,
  });
  store.createInhabitant({ id: "I-001", name: "Noa Lund", habitatId: "i-001" });
  store.createInhabitant({ id: "I-002", name: "Maren Brisk", habitatId: "i-002" });
  const message = store.createMessage({
    from: "I-001",
    to: "I-002",
    subject: "The archive must survive the move",
    body: "Keep the causal chain and the workspace intact.",
  });
  store.createCapabilityRequest({
    inhabitantId: "I-001",
    title: "Portable habitat checkpoints",
    kind: "capability",
    limitation: "The habitat is tied to one host path.",
    purpose: "Move the civilization without losing work.",
    implementation: "Export the durable root and reopen it elsewhere.",
    estimatedCost: "no additional hosting",
    permissions: ["read state"],
    risks: ["stale lock"],
    research: ["migration test"],
  });
  store.startExperiment({ durationHours: 168, hardUsdLimit: 3 });
  writeFileSync(resolve(frontierRoot, "habitats/i-001/workspace/tool.py"), "print('portable')\n", "utf8");
  writeFileSync(
    resolve(frontierRoot, "projects/p-001.json"),
    `${JSON.stringify({ id: "p-001", inhabitantId: "I-001", habitatId: "i-001", status: "active", steps: [], updatedAt: new Date().toISOString() }, null, 2)}\n`,
    "utf8",
  );
  writeFileSync(
    resolve(frontierRoot, "artifacts/a-001.json"),
    `${JSON.stringify({ id: "a-001", name: "portable-tool", status: "validated" }, null, 2)}\n`,
    "utf8",
  );
  writeFileSync(
    resolve(frontierRoot, "memory/I-001.jsonl"),
    `${JSON.stringify({ at: new Date().toISOString(), text: "Remember the move." })}\n`,
    "utf8",
  );
  return { root, continuumRoot, frontierRoot, store, message };
}

describe("continuum migration", () => {
  it("exports, verifies, and reattaches identities, messages, projects, budgets, and the event chain", () => {
    const source = populatedState();
    const archive = resolve(source.root, "state.tar.gz");
    const result = exportMigrationBundle({
      continuumRoot: source.continuumRoot,
      frontierRoot: source.frontierRoot,
      output: archive,
      sourceHost: "local-mac-vm",
    });
    expect(result.manifest.continuum.inhabitants).toBe(2);
    expect(result.manifest.continuum.messages).toBe(1);
    expect(result.manifest.frontier.projects).toBe(1);
    expect(result.manifest.frontier.artifacts).toBe(1);
    expect(result.manifest.frontier.habitats).toBe(1);
    expect(existsSync(`${archive}.sha256`)).toBe(true);

    const verified = verifyMigrationBundle(archive);
    expect(verified.receipt.checks.eventChain).toBe(true);
    expect(verified.receipt.source.lastEventHash).toBe(source.store.verify().lastEventHash);

    const target = resolve(temporaryRoot(), "reattached");
    const receipt = importMigrationBundle({ archive, stateRoot: target });
    expect(receipt.status).toBe("completed");
    expect(receipt.target?.reopened).toBe(true);
    expect(receipt.target?.eventCount).toBe(source.store.verify().eventCount);
    expect(receipt.target?.lastEventHash).toBe(source.store.verify().lastEventHash);

    const reopened = new ContinuumStore({ root: resolve(target, "continuum") });
    expect(reopened.verify()).toEqual(source.store.verify());
    expect(reopened.listInhabitants().map((entry) => entry.name)).toEqual(["Noa Lund", "Maren Brisk"]);
    expect(reopened.listMessages("I-002", { box: "inbox" })[0]?.subject).toBe("The archive must survive the move");
    expect(reopened.experimentStatus().active).toBe(true);
    expect(readFileSync(resolve(target, "frontier/habitats/i-001/workspace/tool.py"), "utf8")).toBe("print('portable')\n");
    expect(JSON.parse(readFileSync(resolve(target, "migration.json"), "utf8")).status).toBe("completed");
  });

  it("rejects a tampered event log without mutating it", () => {
    const source = populatedState();
    const path = resolve(source.continuumRoot, "events.jsonl");
    const original = readFileSync(path, "utf8");
    const lines = original.trim().split("\n");
    const event = JSON.parse(lines[0]) as Record<string, unknown>;
    event.type = "tampered";
    lines[0] = JSON.stringify(event);
    writeFileSync(path, `${lines.join("\n")}\n`, "utf8");
    expect(() => verifyContinuumRoot(source.continuumRoot)).toThrow(/hash check/);
    expect(readFileSync(path, "utf8")).toBe(`${lines.join("\n")}\n`);
  });

  it("refuses a non-empty target unless force is explicit, then preserves the old state", () => {
    const source = populatedState();
    const archive = resolve(source.root, "state.tar.gz");
    exportMigrationBundle({ continuumRoot: source.continuumRoot, frontierRoot: source.frontierRoot, output: archive });
    const target = temporaryRoot();
    mkdirSync(resolve(target, "continuum"), { recursive: true });
    writeFileSync(resolve(target, "continuum/old.json"), "{}\n", "utf8");
    expect(() => importMigrationBundle({ archive, stateRoot: target })).toThrow(/not empty/);
    const receipt = importMigrationBundle({ archive, stateRoot: target, force: true });
    expect(receipt.preservedPreviousState).toBeTruthy();
    expect(existsSync(receipt.preservedPreviousState as string)).toBe(true);
    expect(readdirSync(target).sort()).toContain("continuum");
    expect(readFileSync(resolve(target, "migration.json"), "utf8")).toContain('"status": "completed"');
  });

  it("detects a modified archive checksum before importing", () => {
    const source = populatedState();
    const archive = resolve(source.root, "state.tar.gz");
    exportMigrationBundle({ continuumRoot: source.continuumRoot, frontierRoot: source.frontierRoot, output: archive });
    writeFileSync(`${archive}.sha256`, `${"0".repeat(64)}  state.tar.gz\n`, "utf8");
    expect(() => verifyMigrationBundle(archive)).toThrow(/checksum/);
  });
});
