import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { assessMeaningfulActivity } from "./activity";

const roots: string[] = [];

function temporaryRoot(): string {
  const root = mkdtempSync(resolve(tmpdir(), "portzero-activity-test-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true });
});

function writeJson(path: string, value: unknown): void {
  mkdirSync(resolve(path, ".."), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function writeJsonl(path: string, values: unknown[]): void {
  mkdirSync(resolve(path, ".."), { recursive: true });
  writeFileSync(path, values.map((value) => JSON.stringify(value)).join("\n") + "\n", "utf8");
}

function project(steps: unknown[], status = "active"): Record<string, unknown> {
  return {
    id: "P-001",
    inhabitantId: "I-001",
    habitatId: "i-001",
    status,
    objectiveStatus: status === "completed" ? "completed" : "active",
    createdAt: "2026-12-14T07:00:00.000Z",
    updatedAt: "2026-12-14T08:00:00.000Z",
    steps,
  };
}

describe("meaningful activity", () => {
  it("rejects repeated model calls with no inspectable outcome", () => {
    const root = temporaryRoot();
    const continuumRoot = resolve(root, "continuum");
    const frontierRoot = resolve(root, "frontier");
    const steps = Array.from({ length: 6 }, (_, index) => ({
      index: index + 1,
      at: "2026-12-14T07:00:00.000Z",
      action: { thought: "Try again", action: "terminal.run", args: { command: "echo waiting" } },
      result: { ok: true, stdout: "waiting" },
      durationMs: 1,
      model: { provider: "local", model: "qwen", outputHash: "a".repeat(64) },
    }));
    writeJson(resolve(frontierRoot, "projects", "P-001.json"), project(steps));
    writeJson(resolve(continuumRoot, "messages.json"), []);
    writeJson(resolve(continuumRoot, "capability-requests.json"), []);
    const report = assessMeaningfulActivity({ continuumRoot, frontierRoot, inhabitantId: "I-001" });
    expect(report.observedModelCalls).toBe(6);
    expect(report.repeatedNoopCalls).toBe(5);
    expect(report.meaningful).toBe(false);
    expect(report.reasons[0]).toMatch(/No independently inspectable outcome/);
  });

  it("accepts a validated artifact, sourced knowledge, collaboration, and a completed project", () => {
    const root = temporaryRoot();
    const continuumRoot = resolve(root, "continuum");
    const frontierRoot = resolve(root, "frontier");
    writeJson(resolve(frontierRoot, "projects", "P-001.json"), project([{
      index: 1,
      at: "2026-12-14T07:30:00.000Z",
      action: { thought: "Test and finish", action: "finish", args: { summary: "Tested." } },
      result: { ok: true },
      durationMs: 2,
      model: { provider: "local", model: "qwen", outputHash: "b".repeat(64) },
    }], "completed"));
    writeJson(resolve(frontierRoot, "artifacts", "art-1", "artifact.json"), {
      id: "art-1",
      inhabitantId: "I-001",
      status: "validated",
      tests: [{ command: "python3 -m unittest", passed: true, exitCode: 0 }],
      updatedAt: "2026-12-14T07:40:00.000Z",
    });
    writeJsonl(resolve(frontierRoot, "knowledge", "I-001.jsonl"), [{
      id: "kn-1",
      at: "2026-12-14T07:40:00.000Z",
      sourceRefs: [{ type: "project", id: "P-001" }],
    }]);
    writeJson(resolve(continuumRoot, "messages.json"), [{
      id: "msg-1",
      at: "2026-12-14T07:45:00.000Z",
      from: "I-001",
      to: "I-002",
      subject: "Result",
      body: "The validator passes its tests.",
      causalEventId: "evt-1",
    }]);
    writeJson(resolve(continuumRoot, "capability-requests.json"), [{
      id: "cap-1",
      at: "2026-12-14T07:50:00.000Z",
      inhabitantId: "I-001",
      purpose: "Share the tested utility.",
      research: ["inspected the registry"],
      permissions: ["artifact:write:own-workspace"],
    }]);
    const report = assessMeaningfulActivity({ continuumRoot, frontierRoot, inhabitantId: "I-001" });
    expect(report.meaningful).toBe(true);
    expect(report.completedProjects).toBe(1);
    expect(report.validatedArtifacts).toBe(1);
    expect(report.sourcedKnowledgeRecords).toBe(1);
    expect(report.collaborationMessages).toBe(1);
    expect(report.evidenceBackedCapabilityProposals).toBe(1);
    expect(report.reasons).toContain("1 validated executable artifact(s) with recorded tests");
  });
});
