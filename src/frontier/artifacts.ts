import { createHash } from "node:crypto";
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, resolve, sep } from "node:path";
import type { HabitatManager } from "./habitat";

export const ARTIFACT_PROTOCOL = "portzero.frontier-artifact/1";
export const ARTIFACT_VERSION = "0.1.0";

export interface ArtifactTest {
  command: string;
  exitCode: number;
  passed: boolean;
  output: string;
  ranAt: string;
  durationMs: number;
}

export interface ArtifactAdoption {
  habitatId: string;
  inhabitantId: string;
  adoptedAt: string;
  installedPath: string;
}

export interface FrontierArtifact {
  format: typeof ARTIFACT_PROTOCOL;
  version: string;
  id: string;
  name: string;
  description?: string;
  habitatId: string;
  inhabitantId: string;
  createdAt: string;
  updatedAt: string;
  sourcePath: string;
  entrypoint: string;
  language: string;
  sourceHash: string;
  bytes: number;
  dependencies: string[];
  permissions: {
    network: "none" | "gateway" | "public-read";
    filesystem: "workspace" | "shared";
    externalActions: false;
  };
  tests: ArtifactTest[];
  status: "validated" | "unvalidated" | "failed";
  lineage: string[];
  adoptions: ArtifactAdoption[];
  resourceRequirements: {
    runtime: string;
    memoryBytes?: number;
    notes?: string;
  };
}

export interface ArtifactPublishInput {
  habitatId: string;
  inhabitantId: string;
  name: string;
  sourcePath: string;
  description?: string;
  entrypoint?: string;
  language?: string;
  dependencies?: string[];
  lineage?: string[];
  testCommand?: string;
  testTimeoutMs?: number;
  permissions?: Partial<FrontierArtifact["permissions"]>;
  resourceRequirements?: Partial<FrontierArtifact["resourceRequirements"]>;
}

export interface ArtifactRegistryOptions {
  manager: HabitatManager;
  root?: string;
}

function atomicWrite(path: string, content: string): void {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.tmp-${process.pid}`;
  writeFileSync(temporary, content, "utf8");
  renameSync(temporary, path);
}

function sha256File(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function safeRelativePath(value: string): string {
  const normalized = value.trim().replaceAll("\\", "/");
  if (!normalized || normalized.startsWith("/") || normalized.split("/").some((part) => part === "..")) {
    throw new Error("Artifact source path must be relative to the habitat workspace and may not contain '..'.");
  }
  return normalized;
}

function validateName(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9._-]{0,62}[a-z0-9])?$/.test(normalized)) {
    throw new Error("Artifact name must be 2-64 lowercase letters, digits, dots, underscores, or hyphens.");
  }
  return normalized;
}

function artifactId(hash: string): string {
  return `art-${hash.slice(0, 12)}`;
}

function safeEntrypoint(value: string): string {
  const name = value.trim();
  if (!name || name === '.' || name === '..' || name.includes('/') || name.includes('\\') || name.includes('\0')) {
    throw new Error('Artifact entrypoint must be a single file name.');
  }
  return name;
}

/**
 * A durable registry for executable technology. Publishing records source,
 * tests, permissions, lineage, and adoption. A validated status records the
 * author's test result and source integrity, not independent quality or safety
 * review. Adoption installs a verified copy
 * into the shared exchange area so another habitat can inspect and reuse it.
 * The registry never executes an artifact on behalf of an inhabitant; tests are
 * explicit commands run inside the owning habitat.
 */
export class ArtifactRegistry {
  readonly manager: HabitatManager;
  readonly root: string;
  readonly directory: string;

  constructor(options: ArtifactRegistryOptions) {
    this.manager = options.manager;
    this.root = resolve(options.root ?? options.manager.root);
    this.directory = resolve(this.root, "artifacts");
    mkdirSync(this.directory, { recursive: true });
  }

  private recordPath(id: string): string {
    return resolve(this.directory, id, "artifact.json");
  }

  private sourcePath(id: string): string {
    return resolve(this.directory, id, "source");
  }

  get(id: string): FrontierArtifact {
    const path = this.recordPath(id);
    if (!existsSync(path)) throw new Error(`Artifact ${id} does not exist.`);
    return JSON.parse(readFileSync(path, "utf8")) as FrontierArtifact;
  }

  list(filter: { habitatId?: string; inhabitantId?: string; status?: FrontierArtifact["status"] } = {}): FrontierArtifact[] {
    if (!existsSync(this.directory)) return [];
    return readdirSync(this.directory)
      .filter((entry) => existsSync(this.recordPath(entry)))
      .map((entry) => this.get(entry))
      .filter((artifact) => !filter.habitatId || artifact.habitatId === filter.habitatId)
      .filter((artifact) => !filter.inhabitantId || artifact.inhabitantId === filter.inhabitantId)
      .filter((artifact) => !filter.status || artifact.status === filter.status)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  }

  verify(id: string): { ok: boolean; expected: string; actual: string } {
    const artifact = this.get(id);
    const actual = sha256File(this.sourcePath(id));
    return { ok: actual === artifact.sourceHash, expected: artifact.sourceHash, actual };
  }

  async publish(input: ArtifactPublishInput): Promise<FrontierArtifact> {
    const habitat = this.manager.get(input.habitatId);
    if (habitat.status !== "ready") throw new Error(`Habitat ${input.habitatId} is not ready.`);
    const name = validateName(input.name);
    const sourcePath = safeRelativePath(input.sourcePath);
    const absolute = resolve(habitat.workspace, sourcePath);
    const workspace = resolve(habitat.workspace);
    if (!absolute.startsWith(workspace + sep)) throw new Error("Artifact source escapes the habitat workspace.");
    let current = workspace;
    for (const part of ['', ...sourcePath.split('/').filter(Boolean)]) {
      if (part) current = resolve(current, part);
      if (lstatSync(current, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Error("Symbolic links are not allowed in artifact sources.");
    }
    if (!existsSync(absolute) || !statSync(absolute).isFile()) throw new Error(`Artifact source ${sourcePath} is not a regular file.`);
    if (statSync(absolute).size === 0) throw new Error('Artifact source must not be empty.');
    const entrypoint = safeEntrypoint(input.entrypoint?.trim() || basename(sourcePath));
    if (input.permissions?.network && !['none', 'gateway', 'public-read'].includes(input.permissions.network)) throw new Error('Unsupported artifact network permission.');
    if (input.permissions?.filesystem && !['workspace', 'shared'].includes(input.permissions.filesystem)) throw new Error('Unsupported artifact filesystem permission.');
    const hash = sha256File(absolute);
    const id = artifactId(hash);
    const directory = resolve(this.directory, id);
    mkdirSync(directory, { recursive: true });
    const stored = this.sourcePath(id);
    copyFileSync(absolute, stored);
    if (sha256File(stored) !== hash) throw new Error('Artifact source changed while it was copied.');
    const tests: ArtifactTest[] = [];
    if (input.testCommand?.trim()) {
      const commands = /\.sh$/i.test(sourcePath) || /^(sh|shell)$/i.test(input.language ?? "")
        ? [`sh -n '${(`/workspace/${sourcePath}`).replaceAll("'", "'\\''")}'`, input.testCommand]
        : [input.testCommand];
      for (const command of commands) {
        const result = await this.manager.exec(input.habitatId, command, {
          timeoutMs: Math.min(Math.max(input.testTimeoutMs ?? 60_000, 1_000), 180_000),
        });
        const stable = lstatSync(absolute, { throwIfNoEntry: false })?.isFile() === true && sha256File(absolute) === hash && sha256File(stored) === hash;
        tests.push({
          command,
          exitCode: result.exitCode,
          passed: result.exitCode === 0 && !result.timedOut && !result.truncated && stable,
          output: `${result.stdout}${result.stderr}${stable ? '' : '\nSource changed during testing.'}${result.timedOut ? '\nTest timed out.' : ''}${result.truncated ? '\nTest output was truncated.' : ''}`.slice(0, 4_000),
          ranAt: new Date().toISOString(),
          durationMs: result.durationMs,
        });
        if (!tests.at(-1)?.passed) break;
      }
    }
    const now = new Date().toISOString();
    const artifact: FrontierArtifact = {
      format: ARTIFACT_PROTOCOL,
      version: ARTIFACT_VERSION,
      id,
      name,
      description: input.description,
      habitatId: input.habitatId,
      inhabitantId: input.inhabitantId,
      createdAt: now,
      updatedAt: now,
      sourcePath,
      entrypoint,
      language: input.language ?? "unknown",
      sourceHash: hash,
      bytes: statSync(stored).size,
      dependencies: [...new Set(input.dependencies ?? [])],
      permissions: {
        network: input.permissions?.network ?? "none",
        filesystem: input.permissions?.filesystem ?? "workspace",
        externalActions: false,
      },
      tests,
      status: tests.length === 0 ? "unvalidated" : tests.every((test) => test.passed) ? "validated" : "failed",
      lineage: [...new Set(input.lineage ?? [])],
      adoptions: [],
      resourceRequirements: {
        runtime: input.resourceRequirements?.runtime ?? "unknown",
        memoryBytes: input.resourceRequirements?.memoryBytes,
        notes: input.resourceRequirements?.notes,
      },
    };
    atomicWrite(this.recordPath(id), `${JSON.stringify(artifact, null, 2)}\n`);
    return artifact;
  }

  adopt(id: string, habitatId: string, inhabitantId: string): FrontierArtifact {
    const artifact = this.get(id);
    const verification = this.verify(id);
    if (!verification.ok) throw new Error(`Artifact ${id} failed its source-hash verification.`);
    const habitat = this.manager.get(habitatId);
    if (habitat.status !== "ready") throw new Error(`Habitat ${habitatId} is not ready.`);
    const target = resolve(habitat.shared, "artifacts", id, safeEntrypoint(artifact.entrypoint));
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(this.sourcePath(id), target);
    const existing = artifact.adoptions.find((adoption) => adoption.habitatId === habitatId);
    const adoptedAt = new Date().toISOString();
    if (existing) {
      existing.adoptedAt = adoptedAt;
      existing.inhabitantId = inhabitantId;
      existing.installedPath = target;
    } else {
      artifact.adoptions.push({ habitatId, inhabitantId, adoptedAt, installedPath: target });
    }
    artifact.updatedAt = adoptedAt;
    atomicWrite(this.recordPath(id), `${JSON.stringify(artifact, null, 2)}\n`);
    return artifact;
  }
}
