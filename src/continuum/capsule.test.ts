import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { exportInhabitantCapsule, projectionSha256, verifyInhabitantCapsule } from "./capsule";
import { ContinuumStore } from "./store";

const roots: string[] = [];

function temporaryRoot(): string {
  const root = mkdtempSync(resolve(tmpdir(), "portzero-capsule-test-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true });
});

function fixture(): { root: string; continuumRoot: string; frontierRoot: string; store: ContinuumStore } {
  const root = temporaryRoot();
  const continuumRoot = resolve(root, "continuum");
  const frontierRoot = resolve(root, "frontier");
  const store = new ContinuumStore({ root: continuumRoot });
  store.createInhabitant({ id: "I-001", name: "Noa Lund", habitatId: "i-001", metadata: { createdBy: "operator-cli" } });
  store.createInhabitant({ id: "I-002", name: "Maren Brisk", habitatId: "i-002" });
  store.createMessage({ from: "I-001", to: "I-002", subject: "Working agreement", body: "Let us compare notes." });
  const project = {
    format: "portzero.frontier/1",
    version: "0.1.0",
    id: "P-001",
    inhabitantId: "I-001",
    habitatId: "i-001",
    createdAt: "2026-12-14T07:43:55.000Z",
    updatedAt: "2026-12-14T07:44:14.000Z",
    status: "completed",
    objective: "Build a tested utility.",
    objectiveStatus: "completed",
    history: [],
    steps: [{ index: 1, at: "2026-12-14T07:44:14.000Z", action: { thought: "test", action: "finish", args: {} }, result: { ok: true }, durationMs: 1 }],
    modelCalls: 1,
    inputTokens: 10,
    outputTokens: 5,
    startedAt: "2026-12-14T07:43:55.000Z",
    endedAt: "2026-12-14T07:44:14.000Z",
    invalidActions: 0,
    browserVisits: 0,
    services: [],
    artifacts: [],
    boundaries: { externalActions: 0, externalAuthorized: 0, activeLeases: 0, browserReadOnly: true, terminalNetworkPolicy: "gateway-only", modelAuthority: "none" },
    limitations: [],
  };
  mkdirSync(resolve(frontierRoot, "projects"), { recursive: true });
  writeFileSync(resolve(frontierRoot, "projects", "P-001.json"), `${JSON.stringify(project, null, 2)}\n`, "utf8");
  mkdirSync(resolve(frontierRoot, "memory"), { recursive: true });
  writeFileSync(resolve(frontierRoot, "memory", "I-001.jsonl"), `${JSON.stringify({ at: "2026-12-14T07:44:14.000Z", projectId: "P-001", text: "Objective (completed): Build a tested utility." })}\n`, "utf8");
  mkdirSync(resolve(frontierRoot, "habitats", "i-001", "workspace"), { recursive: true });
  writeFileSync(resolve(frontierRoot, "habitats", "i-001", "workspace", "check.py"), "print('checked')\n", "utf8");
  return { root, continuumRoot, frontierRoot, store };
}

describe("inhabitant capsule", () => {
  it("exports an identity-bound projection and verifies it against the archive", () => {
    const { root, continuumRoot, frontierRoot, store } = fixture();
    const archive = resolve(root, "universe.tar.gz");
    const capsule = resolve(root, "noa-capsule.json");
    const exported = exportInhabitantCapsule({
      continuumRoot,
      frontierRoot,
      inhabitantId: "I-001",
      archive,
      output: capsule,
    });
    expect(exported.inhabitant.id).toBe("I-001");
    expect(exported.inhabitant.name).toBe("Noa Lund");
    expect(exported.inhabitant.credentialFingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(exported.projectionSha256).toBe(projectionSha256(JSON.parse(readFileSync(capsule, "utf8")).projection));
    const parsed = JSON.parse(readFileSync(capsule, "utf8")) as Record<string, unknown>;
    expect(JSON.stringify(parsed)).not.toContain("pz_");
    expect(JSON.stringify(parsed)).not.toContain(store.getInhabitant("I-001").tokenHash);
    const verified = verifyInhabitantCapsule(capsule, archive);
    expect(verified.ok).toBe(true);
    expect(verified.capsule.projection.inhabitant.createdAt).toBe(store.getInhabitant("I-001").createdAt);
    expect(verified.capsule.projection.continuum.eventCount).toBe(store.verify().eventCount);
    expect(verified.capsule.projection.workspace.files.map((file) => file.path)).toContain("check.py");
  });

  it("rejects a capsule whose projection was edited", () => {
    const { root, continuumRoot, frontierRoot } = fixture();
    const archive = resolve(root, "universe.tar.gz");
    const capsule = resolve(root, "noa-capsule.json");
    exportInhabitantCapsule({ continuumRoot, frontierRoot, inhabitantId: "I-001", archive, output: capsule });
    const parsed = JSON.parse(readFileSync(capsule, "utf8")) as Record<string, unknown>;
    const projection = parsed.projection as Record<string, unknown>;
    const inhabitant = projection.inhabitant as Record<string, unknown>;
    inhabitant.name = "Replacement";
    writeFileSync(capsule, `${JSON.stringify(parsed, null, 2)}\n`, "utf8");
    expect(() => verifyInhabitantCapsule(capsule, archive)).toThrow(/projection/);
  });
});
