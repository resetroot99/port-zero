import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { ArtifactRegistry } from "./artifacts";
import type { HabitatManager, HabitatRecord } from "./habitat";

const roots: string[] = [];

function temporaryRoot(): string {
  const root = mkdtempSync(resolve(tmpdir(), "portzero-artifacts-test-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  while (roots.length > 0) rmSync(roots.pop() as string, { recursive: true, force: true });
});

function fakeManager(root: string): HabitatManager {
  const shared = resolve(root, "shared");
  const records = new Map<string, HabitatRecord>();
  for (const id of ["I-001", "I-002"]) {
    const workspace = resolve(root, "habitats", id, "workspace");
    mkdirSync(workspace, { recursive: true });
    mkdirSync(shared, { recursive: true });
    records.set(id, {
      id,
      status: "ready",
      workspace,
      shared,
    } as HabitatRecord);
  }
  return {
    root,
    get: (id: string) => {
      const record = records.get(id);
      if (!record) throw new Error(`missing habitat ${id}`);
      return record;
    },
    exec: async (_id: string, command: string) => ({
      command,
      exitCode: 0,
      stdout: "tests passed\n",
      stderr: "",
      durationMs: 4,
      timedOut: false,
      truncated: false,
    }),
  } as unknown as HabitatManager;
}

describe("frontier artifact registry", () => {
  it("publishes tested source with lineage and verifies its hash", async () => {
    const root = temporaryRoot();
    const manager = fakeManager(root);
    const workspace = manager.get("I-001").workspace;
    writeFileSync(resolve(workspace, "tool.js"), "console.log('portzero');\n", "utf8");
    const registry = new ArtifactRegistry({ manager });
    const artifact = await registry.publish({
      habitatId: "I-001",
      inhabitantId: "I-001",
      name: "hello-tool",
      sourcePath: "tool.js",
      language: "javascript",
      testCommand: "node tool.js",
      lineage: ["art-parent"],
    });
    expect(artifact.status).toBe("validated");
    expect(artifact.tests[0].passed).toBe(true);
    expect(artifact.lineage).toContain("art-parent");
    expect(artifact.permissions.externalActions).toBe(false);
    expect(registry.verify(artifact.id).ok).toBe(true);
    expect(registry.list({ status: "validated" })).toHaveLength(1);
    expect(readFileSync(resolve(registry.directory, artifact.id, "source"), "utf8")).toContain("portzero");
  });

  it("installs a verified artifact into the shared exchange area and records adoption", async () => {
    const root = temporaryRoot();
    const manager = fakeManager(root);
    writeFileSync(resolve(manager.get("I-001").workspace, "tool.js"), "console.log('shared');\n", "utf8");
    const registry = new ArtifactRegistry({ manager });
    const artifact = await registry.publish({
      habitatId: "I-001",
      inhabitantId: "I-001",
      name: "shared-tool",
      sourcePath: "tool.js",
    });
    expect(artifact.status).toBe("unvalidated");
    const adopted = registry.adopt(artifact.id, "I-002", "I-002");
    expect(adopted.adoptions).toHaveLength(1);
    expect(adopted.adoptions[0].installedPath).toBe(resolve(manager.get("I-002").shared, "artifacts", artifact.id, "tool.js"));
    expect(readFileSync(adopted.adoptions[0].installedPath, "utf8")).toContain("shared");
  });

  it("rejects an absolute or escaping source path", async () => {
    const root = temporaryRoot();
    const manager = fakeManager(root);
    const registry = new ArtifactRegistry({ manager });
    await expect(
      registry.publish({ habitatId: "I-001", inhabitantId: "I-001", name: "bad-tool", sourcePath: "../secret" }),
    ).rejects.toThrow(/relative/);
  });

  it("refuses symbolic links in artifact sources", async () => {
    const root = temporaryRoot();
    const manager = fakeManager(root);
    const outside = resolve(root, 'outside.txt'); writeFileSync(outside, 'private');
    symlinkSync(outside, resolve(manager.get('I-001').workspace, 'link.txt'));
    await expect(new ArtifactRegistry({ manager }).publish({ habitatId: 'I-001', inhabitantId: 'I-001', name: 'linked', sourcePath: 'link.txt' })).rejects.toThrow(/Symbolic/);
  });

  it("rejects unsafe entrypoints, including in existing metadata", async () => {
    const root = temporaryRoot();
    const manager = fakeManager(root);
    writeFileSync(resolve(manager.get("I-001").workspace, "tool.sh"), "echo ok\n");
    const registry = new ArtifactRegistry({ manager });
    const input = { habitatId: "I-001", inhabitantId: "I-001", name: "tool", sourcePath: "tool.sh" };
    await expect(registry.publish({ ...input, entrypoint: "../../escape" })).rejects.toThrow(/entrypoint/);
    const artifact = await registry.publish(input);
    const metadata = resolve(registry.directory, artifact.id, "artifact.json");
    const record = JSON.parse(readFileSync(metadata, "utf8"));
    record.entrypoint = "../../escape";
    writeFileSync(metadata, JSON.stringify(record));
    expect(() => registry.adopt(artifact.id, "I-002", "I-002")).toThrow(/entrypoint/);
  });

  it("does not validate source changed during a successful test", async () => {
    const root = temporaryRoot();
    const manager = fakeManager(root);
    const source = resolve(manager.get("I-001").workspace, "tool.sh");
    writeFileSync(source, "echo original\n");
    const exec = manager.exec.bind(manager);
    manager.exec = async (...args) => { writeFileSync(source, "echo altered\n"); return exec(...args); };
    const registry = new ArtifactRegistry({ manager });
    const artifact = await registry.publish({ habitatId: "I-001", inhabitantId: "I-001", name: "tool", sourcePath: "tool.sh", testCommand: "true" });
    expect(artifact.status).toBe("failed");
    expect(artifact.tests[0].output).toContain("Source changed");
    expect(registry.verify(artifact.id).ok).toBe(true);
  });

  it.each(["timedOut", "truncated"] as const)("rejects a nominally successful but %s test", async (flag) => {
    const root = temporaryRoot();
    const manager = fakeManager(root);
    writeFileSync(resolve(manager.get("I-001").workspace, "tool.sh"), "echo ok\n");
    const exec = manager.exec.bind(manager);
    manager.exec = async (...args) => ({ ...await exec(...args), [flag]: true });
    const artifact = await new ArtifactRegistry({ manager }).publish({ habitatId: "I-001", inhabitantId: "I-001", name: "tool", sourcePath: "tool.sh", testCommand: "true" });
    expect(artifact.status).toBe("failed");
  });

  it("checks shell syntax before running an author-supplied test", async () => {
    const root = temporaryRoot();
    const manager = fakeManager(root);
    writeFileSync(resolve(manager.get("I-001").workspace, "bad'file.sh"), "if )\n");
    const commands: string[] = [];
    manager.exec = async (_id, command) => {
      commands.push(command);
      return { command, exitCode: 2, stdout: "", stderr: "syntax error", durationMs: 1, timedOut: false, truncated: false };
    };
    const artifact = await new ArtifactRegistry({ manager }).publish({ habitatId: "I-001", inhabitantId: "I-001", name: "bad-tool", sourcePath: "bad'file.sh", testCommand: "true" });
    expect(artifact.status).toBe("failed");
    expect(commands).toEqual(["sh -n '/workspace/bad'\\''file.sh'"]);
    expect(artifact.tests[0].output).toContain("syntax error");
  });
});
