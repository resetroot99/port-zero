import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { KnowledgeStore } from "./knowledge";

const roots: string[] = [];

function temporaryRoot(): string {
  const root = mkdtempSync(resolve(tmpdir(), "portzero-knowledge-test-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true });
});

describe("durable knowledge", () => {
  it("persists a hash-chained ledger across store reopen with model provenance", () => {
    const root = temporaryRoot();
    const first = new KnowledgeStore({ root });
    const a = first.record({
      inhabitantId: "I-001",
      kind: "result",
      text: "A tested JSONL validator reports malformed lines.",
      projectId: "P-001",
      model: { provider: "local", model: "qwen-local", effort: "low" },
      sourceRefs: [{ type: "project", id: "P-001" }],
    });
    const b = first.record({
      inhabitantId: "I-001",
      kind: "decision",
      text: "The validator will stay dependency-free.",
      sourceRefs: [{ type: "event", id: "evt-1" }],
    });
    expect(a.hash).toMatch(/^[a-f0-9]{64}$/);
    expect(b.prevHash).toBe(a.hash);
    expect(first.verify("I-001").ok).toBe(true);

    const reopened = new KnowledgeStore({ root });
    const records = reopened.list("I-001");
    expect(records).toHaveLength(2);
    expect(records[0].model).toEqual({ provider: "local", model: "qwen-local", effort: "low" });
    expect(reopened.verify("I-001").lastHash).toBe(b.hash);
    expect(reopened.digest("I-001")).toContain("dependency-free");
    expect(reopened.search("I-001", "validator").map((record) => record.id)).toContain(a.id);
  });

  it("supersedes a claim without erasing it and exposes only the current claim", () => {
    const store = new KnowledgeStore({ root: temporaryRoot() });
    const old = store.record({ inhabitantId: "I-001", kind: "observation", text: "The package registry is unavailable." });
    const replacement = store.record({
      inhabitantId: "I-001",
      kind: "observation",
      text: "The package registry is available through the gateway.",
      supersedes: old.id,
    });
    expect(store.list("I-001")).toHaveLength(2);
    expect(store.active("I-001").map((record) => record.id)).toEqual([replacement.id]);
  });

  it("imports legacy memory idempotently with a source hash", () => {
    const root = temporaryRoot();
    const memory = resolve(root, "memory", "I-001.jsonl");
    mkdirSync(resolve(root, "memory"), { recursive: true });
    appendFileSync(memory, `${JSON.stringify({ at: "2026-12-14T07:43:55.000Z", projectId: "P-001", text: "Objective (active): test a utility." })}\n`, "utf8");
    const store = new KnowledgeStore({ root });
    const first = store.importLegacyMemory("I-001", memory);
    expect(first.imported).toBe(1);
    const second = store.importLegacyMemory("I-001", memory);
    expect(second.imported).toBe(0);
    expect(second.skipped).toBe(1);
    expect(store.list("I-001")[0].sourceRefs[0].sha256).toBe(first.fileSha256);
    expect(store.list("I-001")[0].kind).toBe("objective");
  });

  it("detects a modified record", () => {
    const root = temporaryRoot();
    const store = new KnowledgeStore({ root });
    store.record({ inhabitantId: "I-001", kind: "memory", text: "Original note." });
    const path = store.pathFor("I-001");
    const record = JSON.parse(readFileSync(path, "utf8").trim()) as Record<string, unknown>;
    record.text = "Forged note.";
    writeFileSync(path, `${JSON.stringify(record)}\n`, "utf8");
    expect(store.verify("I-001").ok).toBe(false);
    expect(store.verify("I-001").error).toMatch(/hash/);
  });
});
