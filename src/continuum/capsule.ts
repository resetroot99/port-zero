import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, relative, resolve, sep } from "node:path";
import { KnowledgeStore, canonicalJson } from "../frontier/knowledge";
import {
  exportMigrationBundle,
  verifyMigrationBundle,
  type MigrationManifest,
} from "./migration";
import type { BudgetAccount, CapabilityRequest, ContinuumEvent, InhabitantRecord } from "./types";

export const INHABITANT_CAPSULE_PROTOCOL = "portzero.inhabitant-capsule/1";
export const INHABITANT_CAPSULE_VERSION = "0.1.0";
export const APPROVED_HISTORICAL_CONTINUITY_SHA256 = "9b9a3b476813ebffef6522634fbd40616d2fa6e1f99c49ea4c062c18650c382c";

export interface CapsuleFile {
  path: string;
  type: "file" | "symlink";
  bytes: number;
  sha256: string;
  linkTarget?: string;
}

export interface CapsuleInhabitantIdentity {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  status: InhabitantRecord["status"];
  habitatId: string;
  model: InhabitantRecord["model"];
  budgetId: string;
  metadata: Record<string, string>;
  /** Hash of the credential digest, never the digest or plaintext token. */
  credentialFingerprint: string;
  identityFingerprint: string;
}

export interface CapsuleProjection {
  inhabitant: CapsuleInhabitantIdentity;
  budget?: BudgetAccount;
  continuum: {
    eventCount: number;
    lastEventHash: string;
    events: ContinuumEvent[];
    messages: unknown[];
    capabilityRequests: CapabilityRequest[];
  };
  projects: unknown[];
  memories: {
    sha256: string;
    notes: unknown[];
  };
  knowledge: {
    records: unknown[];
    recordsCount: number;
    lastHash: string;
    sha256: string;
    verified: boolean;
  };
  workspace: {
    files: CapsuleFile[];
  };
  artifacts: {
    records: unknown[];
    files: CapsuleFile[];
  };
  historicalContinuityPacket?: {
    path: string;
    sha256: string;
    approvedChecksum: string;
    note: string;
  };
}

export interface InhabitantCapsule {
  format: typeof INHABITANT_CAPSULE_PROTOCOL;
  version: typeof INHABITANT_CAPSULE_VERSION;
  createdAt: string;
  sourceHost: string;
  archive: {
    file: string;
    bytes: number;
    sha256: string;
  };
  projectionSha256: string;
  projection: CapsuleProjection;
  restore: {
    authority: string;
    identityPreserved: true;
    steps: string[];
    warning: string;
  };
}

export interface BuildCapsuleOptions {
  continuumRoot: string;
  frontierRoot: string;
  inhabitantId: string;
  archive: string;
  output: string;
  historicalContinuityPacket?: string;
  sourceHost?: string;
}

export interface CapsuleExportResult {
  format: typeof INHABITANT_CAPSULE_PROTOCOL;
  capsule: string;
  archive: string;
  archiveSha256: string;
  projectionSha256: string;
  inhabitant: CapsuleInhabitantIdentity;
}

function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function readArray<T = unknown>(path: string): T[] {
  if (!existsSync(path)) return [];
  const value = JSON.parse(readFileSync(path, "utf8")) as unknown;
  if (!Array.isArray(value)) throw new Error(`${basename(path)} must contain a JSON array.`);
  return value as T[];
}

function readJsonl<T = unknown>(path: string): T[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line, index) => {
      try {
        return JSON.parse(line) as T;
      } catch {
        throw new Error(`${basename(path)} line ${index + 1} is not valid JSON.`);
      }
    });
}

function safePath(root: string, path: string): string {
  const absolute = resolve(root, path);
  if (absolute !== resolve(root) && !absolute.startsWith(`${resolve(root)}${sep}`)) throw new Error(`Unsafe capsule path: ${path}`);
  return absolute;
}

function excludedFile(name: string): boolean {
  return name === "__pycache__" || name === ".pz-resolv.conf" || name === ".DS_Store" ||
    name.endsWith(".pyc") || name.endsWith(".sock") || name.endsWith(".pid");
}

function walkFiles(root: string, current = ""): CapsuleFile[] {
  if (!existsSync(root)) return [];
  const directory = current ? safePath(root, current) : root;
  if (!existsSync(directory)) return [];
  const files: CapsuleFile[] = [];
  for (const name of readdirSync(directory).sort()) {
    if (excludedFile(name) || name === ".git" || name === "node_modules") continue;
    const rel = current ? `${current}/${name}` : name;
    const absolute = safePath(root, rel);
    const stat = lstatSync(absolute);
    if (stat.isSymbolicLink()) {
      const target = readlinkSync(absolute);
      files.push({ path: rel, type: "symlink", bytes: Buffer.byteLength(target), sha256: sha256(target), linkTarget: target });
      continue;
    }
    if (stat.isDirectory()) {
      files.push(...walkFiles(root, rel));
      continue;
    }
    if (!stat.isFile()) continue;
    const content = readFileSync(absolute);
    files.push({ path: rel, type: "file", bytes: content.byteLength, sha256: sha256(content) });
  }
  return files;
}

function secretPatterns(): RegExp[] {
  return [
    /pz_[a-f0-9]{32,}/i,
    /sk-[A-Za-z0-9_-]{20,}/,
    /AKIA[0-9A-Z]{16}/,
    /-----BEGIN (?:RSA |OPENSSH |EC |DSA )?PRIVATE KEY-----/,
    /(?:api[_-]?key|secret|password)\s*[:=]\s*["'][^"']{12,}["']/i,
  ];
}

/** Refuse to build a capsule if a durable file contains an obvious plaintext credential. */
export function scanCapsuleForSecrets(continuumRoot: string, frontierRoot: string): string[] {
  const findings: string[] = [];
  for (const root of [continuumRoot, frontierRoot]) {
    for (const file of walkFiles(root)) {
      if (file.type !== "file") continue;
      const content = readFileSync(safePath(root, file.path), "utf8");
      if (secretPatterns().some((pattern) => pattern.test(content))) findings.push(`${root}:${file.path}`);
    }
  }
  return findings;
}

function identityFingerprint(record: InhabitantRecord): string {
  return sha256(canonicalJson({
    id: record.id,
    name: record.name,
    createdAt: record.createdAt,
    habitatId: record.habitatId,
    tokenHash: record.tokenHash,
  }));
}

function buildProjection(options: {
  continuumRoot: string;
  frontierRoot: string;
  inhabitantId: string;
  historicalContinuityPacket?: string;
}): CapsuleProjection {
  const continuumRoot = resolve(options.continuumRoot);
  const frontierRoot = resolve(options.frontierRoot);
  const inhabitants = readArray<InhabitantRecord>(resolve(continuumRoot, "inhabitants.json"));
  const inhabitant = inhabitants.find((entry) => entry.id === options.inhabitantId);
  if (!inhabitant) throw new Error(`Inhabitant ${options.inhabitantId} does not exist in the source Continuum.`);
  const budgets = readArray<BudgetAccount>(resolve(continuumRoot, "budgets.json"));
  const budget = budgets.find((entry) => entry.inhabitantId === inhabitant.id);
  if (!budget) throw new Error(`Inhabitant ${inhabitant.id} has no budget record.`);
  const eventLog = readJsonl<ContinuumEvent>(resolve(continuumRoot, "events.jsonl"));
  const messages = readArray(resolve(continuumRoot, "messages.json"))
    .filter((message) => {
      const value = message as Record<string, unknown>;
      return value.from === inhabitant.id || value.to === inhabitant.id;
    });
  const capabilityRequests = readArray<CapabilityRequest>(resolve(continuumRoot, "capability-requests.json"))
    .filter((request) => request.inhabitantId === inhabitant.id);
  const projectDir = resolve(frontierRoot, "projects");
  const projects = existsSync(projectDir)
    ? readdirSync(projectDir).filter((file) => file.endsWith(".json")).map((file) => readJson<Record<string, unknown>>(resolve(projectDir, file)))
        .filter((project) => project.inhabitantId === inhabitant.id)
    : [];
  const memoryPath = resolve(frontierRoot, "memory", `${inhabitant.id}.jsonl`);
  const memories = readJsonl(memoryPath);
  const knowledgePath = resolve(frontierRoot, "knowledge", `${inhabitant.id}.jsonl`);
  const knowledgeRecords = readJsonl<Record<string, unknown>>(knowledgePath);
  const knowledgeVerification = new KnowledgeStore({ root: frontierRoot }).verify(inhabitant.id);
  const workspaceRoot = resolve(frontierRoot, "habitats", inhabitant.habitatId, "workspace");
  const artifactRoot = resolve(frontierRoot, "artifacts");
  const artifactRecords = existsSync(artifactRoot)
    ? readdirSync(artifactRoot).filter((entry) => existsSync(resolve(artifactRoot, entry, "artifact.json")))
        .map((entry) => readJson<Record<string, unknown>>(resolve(artifactRoot, entry, "artifact.json")))
        .filter((artifact) => artifact.inhabitantId === inhabitant.id)
    : [];
  const artifactFiles = artifactRecords.flatMap((artifact) => {
    const id = String(artifact.id ?? "");
    return id ? walkFiles(artifactRoot, id) : [];
  });
  let historical: CapsuleProjection["historicalContinuityPacket"];
  if (options.historicalContinuityPacket && existsSync(options.historicalContinuityPacket)) {
    const packetPath = resolve(options.historicalContinuityPacket);
    const digest = sha256(readFileSync(packetPath));
    const packet = readJson<Record<string, unknown>>(packetPath);
    const { checksum, ...payload } = packet;
    const canonicalChecksum = sha256(canonicalJson(payload));
    if (checksum !== APPROVED_HISTORICAL_CONTINUITY_SHA256 || canonicalChecksum !== APPROVED_HISTORICAL_CONTINUITY_SHA256) {
      throw new Error(`Historical continuity packet canonical checksum ${String(checksum)} does not match the approved checksum.`);
    }
    historical = {
      path: relative(resolve("."), packetPath).replaceAll(sep, "/"),
      sha256: digest,
      approvedChecksum: APPROVED_HISTORICAL_CONTINUITY_SHA256,
      note: "Historical Genesis II export. It is a separate record from the live 33-event Continuum identity and is not used to create a replacement identity.",
    };
  }
  const identity: CapsuleInhabitantIdentity = {
    id: inhabitant.id,
    name: inhabitant.name,
    createdAt: inhabitant.createdAt,
    updatedAt: inhabitant.updatedAt,
    status: inhabitant.status,
    habitatId: inhabitant.habitatId,
    model: inhabitant.model,
    budgetId: inhabitant.budgetId,
    metadata: inhabitant.metadata,
    credentialFingerprint: sha256(inhabitant.tokenHash),
    identityFingerprint: identityFingerprint(inhabitant),
  };
  return {
    inhabitant: identity,
    budget,
    continuum: {
      eventCount: eventLog.length,
      lastEventHash: eventLog.at(-1)?.hash ?? "",
      events: eventLog,
      messages,
      capabilityRequests,
    },
    projects,
    memories: { sha256: existsSync(memoryPath) ? sha256(readFileSync(memoryPath)) : "", notes: memories },
    knowledge: {
      records: knowledgeRecords,
      recordsCount: knowledgeRecords.length,
      lastHash: String(knowledgeRecords.at(-1)?.hash ?? ""),
      sha256: existsSync(knowledgePath) ? sha256(readFileSync(knowledgePath)) : "",
      verified: knowledgeVerification.ok,
    },
    workspace: { files: walkFiles(workspaceRoot) },
    artifacts: { records: artifactRecords, files: artifactFiles },
    ...(historical ? { historicalContinuityPacket: historical } : {}),
  };
}

export function projectionSha256(projection: CapsuleProjection): string {
  const stable = { ...projection };
  // The historical packet reference is provenance metadata, not part of the
  // archived universe. It is checked at export time and must not make the
  // archive projection fail when the packet is stored outside the archive.
  delete (stable as Partial<CapsuleProjection>).historicalContinuityPacket;
  return sha256(canonicalJson(stable));
}

/**
 * Export the whole durable universe, then write a portable projection that is
 * bound to the archive checksum. The archive is authoritative; the capsule is
 * a human/agent-readable manifest with identity, history, memory and file
 * hashes. Neither file is committed to Git.
 */
export function exportInhabitantCapsule(options: BuildCapsuleOptions): CapsuleExportResult {
  const secrets = scanCapsuleForSecrets(options.continuumRoot, options.frontierRoot);
  if (secrets.length > 0) throw new Error(`Refusing capsule export: possible plaintext credential in ${secrets.join(", ")}`);
  const migration = exportMigrationBundle({
    continuumRoot: options.continuumRoot,
    frontierRoot: options.frontierRoot,
    output: options.archive,
    sourceHost: options.sourceHost ?? "continuity-export",
  });
  const projection = buildProjection({
    continuumRoot: options.continuumRoot,
    frontierRoot: options.frontierRoot,
    inhabitantId: options.inhabitantId,
    historicalContinuityPacket: options.historicalContinuityPacket,
  });
  const digest = projectionSha256(projection);
  const capsule: InhabitantCapsule = {
    format: INHABITANT_CAPSULE_PROTOCOL,
    version: INHABITANT_CAPSULE_VERSION,
    createdAt: new Date().toISOString(),
    sourceHost: options.sourceHost ?? "continuity-export",
    archive: {
      file: basename(migration.archive),
      bytes: statSync(migration.archive).size,
      sha256: migration.archiveSha256,
    },
    projectionSha256: digest,
    projection,
    restore: {
      authority: "portzero.migration/1",
      identityPreserved: true,
      steps: [
        "Stop every Port Zero and INFINITY process; never restore over a running universe.",
        "Run pnpm continuum migration verify --from ARCHIVE.",
        "Run pnpm continuum migration import --from ARCHIVE --state-root TARGET --force.",
        "Run pnpm continuum status --root TARGET/continuum --frontier-root TARGET/frontier and compare the identity fingerprint and event head with this capsule.",
        "Only if the original credential is unavailable, rotate it once with pnpm continuum inhabitant rotate-token --id I-001 --root TARGET/continuum; the id, name, createdAt, budget, habitat and history remain unchanged.",
        "Activate the runtime and use deploy/local/check-first-contact.ts with before/after snapshots; do not rotate the credential during a first-contact run.",
      ],
      warning: "The archive contains credential digests and private inhabitant state. Keep it encrypted in transit and at rest. The capsule projection deliberately contains no plaintext token or raw tokenHash.",
    },
  };
  mkdirSync(dirname(resolve(options.output)), { recursive: true });
  writeFileSync(resolve(options.output), `${JSON.stringify(capsule, null, 2)}\n`, "utf8");
  return {
    format: INHABITANT_CAPSULE_PROTOCOL,
    capsule: resolve(options.output),
    archive: migration.archive,
    archiveSha256: migration.archiveSha256,
    projectionSha256: digest,
    inhabitant: projection.inhabitant,
  };
}

function safeExtract(archive: string, target: string): void {
  const listing = spawnSync("tar", ["--list", "--gzip", "--file", archive], { encoding: "utf8" });
  if (listing.error) throw listing.error;
  if (listing.status !== 0) throw new Error(`Cannot list archive: ${(listing.stderr || "").trim()}`);
  for (const raw of listing.stdout.split("\n").filter(Boolean)) {
    const entry = raw.replace(/^\.\//, "");
    if (!entry || entry === ".") continue;
    if (entry.startsWith("/") || entry.split("/").includes("..")) throw new Error(`Archive contains an unsafe path: ${raw}`);
  }
  mkdirSync(target, { recursive: true });
  const extraction = spawnSync("tar", ["--extract", "--gzip", "--no-same-owner", "--file", archive, "--directory", target], { encoding: "utf8" });
  if (extraction.error) throw extraction.error;
  if (extraction.status !== 0) throw new Error(`Archive extraction failed: ${(extraction.stderr || "").trim()}`);
}

export function verifyInhabitantCapsule(capsulePath: string, archivePath: string): {
  ok: true;
  capsule: InhabitantCapsule;
  archiveSha256: string;
  projectionSha256: string;
  migration: ReturnType<typeof verifyMigrationBundle>;
  manifest: MigrationManifest;
} {
  const capsule = readJson<InhabitantCapsule>(resolve(capsulePath));
  if (capsule.format !== INHABITANT_CAPSULE_PROTOCOL) throw new Error(`Unknown capsule format: ${String(capsule.format)}`);
  if (projectionSha256(capsule.projection) !== capsule.projectionSha256) {
    throw new Error("Capsule projection was modified or its projection checksum is invalid.");
  }
  const archive = resolve(archivePath);
  const migration = verifyMigrationBundle(archive);
  if (migration.archiveSha256 !== capsule.archive.sha256) throw new Error("Capsule archive checksum does not match the migration archive.");
  if (statSync(archive).size !== capsule.archive.bytes) throw new Error("Capsule archive byte count does not match the migration archive.");
  const staging = `${archive}.capsule-verify-${process.pid}`;
  rmSync(staging, { recursive: true, force: true });
  try {
    safeExtract(archive, staging);
    const rebuilt = buildProjection({
      continuumRoot: resolve(staging, "continuum"),
      frontierRoot: resolve(staging, "frontier"),
      inhabitantId: capsule.projection.inhabitant.id,
      historicalContinuityPacket: undefined,
    });
    const digest = projectionSha256(rebuilt);
    if (digest !== capsule.projectionSha256) throw new Error("Capsule projection does not match the archive contents.");
    if (rebuilt.inhabitant.identityFingerprint !== capsule.projection.inhabitant.identityFingerprint) {
      throw new Error("Capsule identity fingerprint does not match the archived inhabitant.");
    }
    if (rebuilt.continuum.lastEventHash !== capsule.projection.continuum.lastEventHash) throw new Error("Capsule event head does not match the archive.");
    return {
      ok: true,
      capsule,
      archiveSha256: migration.archiveSha256,
      projectionSha256: digest,
      migration,
      manifest: migration.manifest,
    };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

export function defaultHistoricalContinuityPacket(): string {
  return resolve("public/runtime/continuity/I-001.json");
}
