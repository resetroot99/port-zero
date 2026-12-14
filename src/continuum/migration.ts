import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { ContinuumStore } from "./store";

export const MIGRATION_PROTOCOL = "portzero.migration/1";
export const MIGRATION_MANIFEST_PROTOCOL = "portzero.migration-manifest/1";
export const MIGRATION_RECEIPT_PROTOCOL = "portzero.migration-receipt/1";

export interface ContinuumSnapshot {
  format: "portzero.continuum-snapshot/1";
  ok: true;
  eventCount: number;
  lastEventHash: string;
  inhabitants: number;
  messages: number;
  capabilityRequests: number;
  budgets: number;
  experiment: "none" | "running" | "stopped" | "completed";
  stateCreatedAt?: string;
}

export interface ManifestEntry {
  path: string;
  type: "file" | "symlink";
  bytes: number;
  sha256: string;
  linkTarget?: string;
}

export interface MigrationManifest {
  format: typeof MIGRATION_MANIFEST_PROTOCOL;
  version: "0.1.0";
  createdAt: string;
  sourceHost: string;
  continuum: ContinuumSnapshot;
  frontier: {
    habitats: number;
    projects: number;
    artifacts: number;
    memories: number;
    knowledge?: number;
  };
  includesServices: boolean;
  entries: ManifestEntry[];
  excluded: string[];
  note: string;
}

export interface ExportOptions {
  continuumRoot: string;
  frontierRoot: string;
  output: string;
  servicesRoot?: string;
  sourceHost?: string;
}

export interface ExportResult {
  format: typeof MIGRATION_PROTOCOL;
  archive: string;
  checksumFile: string;
  archiveSha256: string;
  manifest: MigrationManifest;
}

export interface ImportOptions {
  archive: string;
  stateRoot: string;
  force?: boolean;
  dryRun?: boolean;
}

export interface MigrationReceipt {
  format: typeof MIGRATION_RECEIPT_PROTOCOL;
  version: "0.1.0";
  status: "verified" | "completed";
  createdAt: string;
  archive: string;
  archiveSha256: string;
  manifestSha256: string;
  source: {
    host: string;
    eventCount: number;
    lastEventHash: string;
    inhabitants: number;
    messages: number;
  };
  target?: {
    stateRoot: string;
    eventCount: number;
    lastEventHash: string;
    inhabitants: number;
    messages: number;
    reopened: true;
  };
  preservedPreviousState?: string;
  checks: {
    manifest: true;
    eventChain: true;
    identities: true;
    noUniverseReset: true;
  };
}

function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function readArray(path: string): unknown[] {
  if (!existsSync(path)) return [];
  const parsed = JSON.parse(readFileSync(path, "utf8")) as unknown;
  if (!Array.isArray(parsed)) throw new Error(`${basename(path)} must contain a JSON array.`);
  return parsed;
}

function safeRelativePath(path: string): string {
  const normalized = path.replaceAll("\\", "/");
  if (!normalized || isAbsolute(normalized) || normalized.split("/").includes("..")) {
    throw new Error(`Unsafe migration path: ${path}`);
  }
  return normalized;
}

function eventHash(event: Record<string, unknown>): string {
  const copy = { ...event };
  delete copy.hash;
  return sha256(JSON.stringify(copy));
}

/**
 * Verify the authoritative event log and the derived records without opening
 * the runtime. This is deliberately read-only: a migration must not alter the
 * source universe merely to inspect it.
 */
export function verifyContinuumRoot(continuumRoot: string): ContinuumSnapshot {
  const root = resolve(continuumRoot);
  const eventsPath = resolve(root, "events.jsonl");
  const statePath = resolve(root, "state.json");
  if (!existsSync(eventsPath) && !existsSync(statePath)) {
    throw new Error(`${root} is not a Continuum state root (no events.jsonl or state.json).`);
  }
  const events = existsSync(eventsPath)
    ? readFileSync(eventsPath, "utf8").trim().split("\n").filter(Boolean).map((line, index) => {
        try {
          return JSON.parse(line) as Record<string, unknown>;
        } catch {
          throw new Error(`Event ${index + 1} is not valid JSON.`);
        }
      })
    : [];
  let previous = "";
  for (const [index, event] of events.entries()) {
    if (event.format !== "portzero.continuum-event/1") {
      throw new Error(`Event ${index + 1} has an unknown format.`);
    }
    if (event.prevHash !== previous) throw new Error(`Event ${index + 1} breaks the causal chain.`);
    const expected = eventHash(event);
    if (event.hash !== expected) throw new Error(`Event ${index + 1} failed its hash check.`);
    previous = expected;
  }
  const state = existsSync(statePath)
    ? readJson<Record<string, unknown>>(statePath)
    : undefined;
  const lastEventHash = previous;
  if (state) {
    if (Number(state.eventCount) !== events.length) {
      throw new Error(`state.json records ${String(state.eventCount)} events but events.jsonl has ${events.length}.`);
    }
    if (String(state.lastEventHash ?? "") !== lastEventHash) {
      throw new Error("state.json lastEventHash does not match the event chain.");
    }
  }
  const inhabitants = readArray(resolve(root, "inhabitants.json")) as Array<Record<string, unknown>>;
  const messages = readArray(resolve(root, "messages.json"));
  const capabilityRequests = readArray(resolve(root, "capability-requests.json"));
  const budgets = readArray(resolve(root, "budgets.json")) as Array<Record<string, unknown>>;
  const ids = new Set<string>();
  for (const inhabitant of inhabitants) {
    const id = String(inhabitant.id ?? "");
    if (!id) throw new Error("An inhabitant record is missing its id.");
    if (ids.has(id)) throw new Error(`Duplicate inhabitant id ${id}.`);
    ids.add(id);
    if (!budgets.some((budget) => budget.inhabitantId === id)) {
      throw new Error(`Inhabitant ${id} has no budget record.`);
    }
  }
  const experiment = existsSync(resolve(root, "experiment.json"))
    ? readJson<Record<string, unknown>>(resolve(root, "experiment.json"))
    : undefined;
  return {
    format: "portzero.continuum-snapshot/1",
    ok: true,
    eventCount: events.length,
    lastEventHash,
    inhabitants: inhabitants.length,
    messages: messages.length,
    capabilityRequests: capabilityRequests.length,
    budgets: budgets.length,
    experiment: experiment
      ? (String(experiment.status) as ContinuumSnapshot["experiment"])
      : "none",
    stateCreatedAt: state ? String(state.createdAt ?? "") || undefined : undefined,
  };
}

function countJsonFiles(directory: string): number {
  if (!existsSync(directory)) return 0;
  return readdirSync(directory).filter((file) => file.endsWith(".json")).length;
}

function countLines(directory: string): number {
  if (!existsSync(directory)) return 0;
  return readdirSync(directory)
    .filter((file) => file.endsWith(".jsonl"))
    .reduce((total, file) => total + readFileSync(resolve(directory, file), "utf8").split("\n").filter(Boolean).length, 0);
}

function frontierSnapshot(frontierRoot: string): MigrationManifest["frontier"] {
  const root = resolve(frontierRoot);
  return {
    habitats: countJsonFiles(resolve(root, "habitats")),
    projects: countJsonFiles(resolve(root, "projects")),
    artifacts: countJsonFiles(resolve(root, "artifacts")),
    memories: countLines(resolve(root, "memory")),
    knowledge: countLines(resolve(root, "knowledge")),
  };
}

function walkEntries(root: string, current = ""): { entries: ManifestEntry[]; excluded: string[] } {
  const entries: ManifestEntry[] = [];
  const excluded: string[] = [];
  const directory = current ? resolve(root, current) : root;
  for (const name of readdirSync(directory).sort()) {
    const rel = current ? `${current}/${name}` : name;
    const absolute = resolve(root, rel);
    const stat = lstatSync(absolute);
    if (stat.isSymbolicLink()) {
      const linkTarget = readlinkSync(absolute);
      entries.push({
        path: safeRelativePath(rel),
        type: "symlink",
        bytes: Buffer.byteLength(linkTarget),
        sha256: sha256(linkTarget),
        linkTarget,
      });
      continue;
    }
    if (stat.isDirectory()) {
      const nested = walkEntries(root, rel);
      entries.push(...nested.entries);
      excluded.push(...nested.excluded);
      continue;
    }
    if (!stat.isFile()) {
      excluded.push(rel);
      continue;
    }
    const content = readFileSync(absolute);
    entries.push({
      path: safeRelativePath(rel),
      type: "file",
      bytes: content.byteLength,
      sha256: sha256(content),
    });
  }
  return { entries, excluded };
}

function runTar(arguments_: string[]): void {
  const result = spawnSync("tar", arguments_, { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`tar failed (${String(result.status)}): ${(result.stderr || "").trim()}`);
  }
}

function archiveSha256(path: string): string {
  return sha256(readFileSync(path));
}

function migrationFilter(source: string): boolean {
  const name = basename(source);
  if (name === "__pycache__" || name === ".pz-resolv.conf" || name === ".DS_Store" || name.endsWith(".pyc")) return false;
  try {
    const stat = lstatSync(source);
    return !stat.isSocket() && !stat.isFIFO();
  } catch {
    return true;
  }
}

function assertSafeArchive(archive: string): void {
  const listing = spawnSync("tar", ["--list", "--gzip", "--file", archive], { encoding: "utf8" });
  if (listing.error) throw listing.error;
  if (listing.status !== 0) throw new Error(`Cannot list ${archive}: ${(listing.stderr || "").trim()}`);
  for (const raw of listing.stdout.split("\n").filter(Boolean)) {
    const entry = raw.replace(/^\.\//, "");
    if (!entry || entry === ".") continue;
    if (entry.startsWith("/") || entry.split("/").includes("..")) {
      throw new Error(`Archive contains an unsafe path: ${raw}`);
    }
  }
}

/**
 * Create a portable, checksummed archive of the whole durable state. The
 * archive includes habitat workspaces and artifacts, not process memory,
 * sockets, secrets from /etc, or a provider-specific database.
 */
export function exportMigrationBundle(options: ExportOptions): ExportResult {
  const continuumRoot = resolve(options.continuumRoot);
  const frontierRoot = resolve(options.frontierRoot);
  const output = resolve(options.output);
  const continuum = verifyContinuumRoot(continuumRoot);
  if (!existsSync(frontierRoot)) throw new Error(`Frontier root does not exist: ${frontierRoot}`);
  const staging = `${output}.staging-${process.pid}`;
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  mkdirSync(dirname(output), { recursive: true });
  try {
    cpSync(continuumRoot, resolve(staging, "continuum"), { recursive: true, preserveTimestamps: true, filter: migrationFilter });
    cpSync(frontierRoot, resolve(staging, "frontier"), { recursive: true, preserveTimestamps: true, filter: migrationFilter });
    if (options.servicesRoot) {
      if (!existsSync(options.servicesRoot)) throw new Error(`Services root does not exist: ${options.servicesRoot}`);
      cpSync(options.servicesRoot, resolve(staging, "services"), { recursive: true, preserveTimestamps: true, filter: migrationFilter });
    }
    const { entries, excluded } = walkEntries(staging);
    const manifest: MigrationManifest = {
      format: MIGRATION_MANIFEST_PROTOCOL,
      version: "0.1.0",
      createdAt: new Date().toISOString(),
      sourceHost: options.sourceHost ?? "unspecified",
      continuum,
      frontier: frontierSnapshot(frontierRoot),
      includesServices: Boolean(options.servicesRoot),
      entries,
      excluded,
      note:
        "This archive is durable state, not a claim of continuous operation. Restore it on a stopped host, verify the event chain, then reactivate. Secrets in /etc are intentionally excluded and must be reprovisioned.",
    };
    writeFileSync(resolve(staging, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
    runTar(["--create", "--gzip", "--file", output, "--directory", staging, "."]);
    const digest = archiveSha256(output);
    const checksumFile = `${output}.sha256`;
    writeFileSync(checksumFile, `${digest}  ${basename(output)}\n`, "utf8");
    return { format: MIGRATION_PROTOCOL, archive: output, checksumFile, archiveSha256: digest, manifest };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

function verifyManifest(root: string, manifest: MigrationManifest): void {
  for (const entry of manifest.entries) {
    const path = safeRelativePath(entry.path);
    const absolute = resolve(root, path);
    if (!absolute.startsWith(`${resolve(root)}${sep}`)) throw new Error(`Unsafe migration path: ${entry.path}`);
    if (!existsSync(absolute)) throw new Error(`Migration entry is missing: ${entry.path}`);
    const stat = lstatSync(absolute);
    if (entry.type === "symlink") {
      if (!stat.isSymbolicLink()) throw new Error(`Migration entry is not a symlink: ${entry.path}`);
      const target = readlinkSync(absolute);
      if (target !== entry.linkTarget || sha256(target) !== entry.sha256) {
        throw new Error(`Migration symlink failed verification: ${entry.path}`);
      }
      continue;
    }
    if (!stat.isFile()) throw new Error(`Migration entry is not a regular file: ${entry.path}`);
    if (sha256(readFileSync(absolute)) !== entry.sha256) {
      throw new Error(`Migration entry failed checksum verification: ${entry.path}`);
    }
  }
}

function extractArchive(archive: string, target: string): void {
  assertSafeArchive(archive);
  mkdirSync(target, { recursive: true });
  runTar(["--extract", "--gzip", "--no-same-owner", "--file", archive, "--directory", target]);
}

function loadManifest(root: string): { manifest: MigrationManifest; manifestSha256: string } {
  const path = resolve(root, "manifest.json");
  if (!existsSync(path)) throw new Error("Migration archive is missing manifest.json.");
  const manifest = readJson<MigrationManifest>(path);
  if (manifest.format !== MIGRATION_MANIFEST_PROTOCOL) throw new Error(`Unknown migration manifest format: ${String(manifest.format)}`);
  return { manifest, manifestSha256: sha256(readFileSync(path)) };
}

/**
 * Verify an archive without touching a live state root. This extracts to a
 * temporary directory, checks every file/symlink against the manifest, and
 * verifies the Continuum event chain.
 */
export function verifyMigrationBundle(archive: string): {
  format: typeof MIGRATION_PROTOCOL;
  archive: string;
  archiveSha256: string;
  manifestSha256: string;
  manifest: MigrationManifest;
  receipt: MigrationReceipt;
} {
  const absolute = resolve(archive);
  if (!existsSync(absolute)) throw new Error(`Migration archive does not exist: ${absolute}`);
  const digest = archiveSha256(absolute);
  const checksumFile = `${absolute}.sha256`;
  if (existsSync(checksumFile)) {
    const expected = readFileSync(checksumFile, "utf8").trim().split(/\s+/)[0];
    if (expected !== digest) throw new Error("Migration archive checksum does not match its .sha256 file.");
  }
  const staging = `${absolute}.verify-${process.pid}`;
  rmSync(staging, { recursive: true, force: true });
  try {
    extractArchive(absolute, staging);
    const { manifest, manifestSha256 } = loadManifest(staging);
    verifyManifest(staging, manifest);
    const continuum = verifyContinuumRoot(resolve(staging, "continuum"));
    if (continuum.eventCount !== manifest.continuum.eventCount || continuum.lastEventHash !== manifest.continuum.lastEventHash) {
      throw new Error("Manifest continuum summary does not match the archived event chain.");
    }
    const frontier = frontierSnapshot(resolve(staging, "frontier"));
    if (frontier.projects !== manifest.frontier.projects || frontier.habitats !== manifest.frontier.habitats) {
      throw new Error("Manifest frontier summary does not match the archived state.");
    }
    const receipt: MigrationReceipt = {
      format: MIGRATION_RECEIPT_PROTOCOL,
      version: "0.1.0",
      status: "verified",
      createdAt: new Date().toISOString(),
      archive: absolute,
      archiveSha256: digest,
      manifestSha256,
      source: {
        host: manifest.sourceHost,
        eventCount: continuum.eventCount,
        lastEventHash: continuum.lastEventHash,
        inhabitants: continuum.inhabitants,
        messages: continuum.messages,
      },
      checks: { manifest: true, eventChain: true, identities: true, noUniverseReset: true },
    };
    return { format: MIGRATION_PROTOCOL, archive: absolute, archiveSha256: digest, manifestSha256, manifest, receipt };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

function isNonEmptyDirectory(path: string): boolean {
  return existsSync(path) && readdirSync(path).length > 0;
}

/**
 * Reattach an exported universe on a new host. The target is only populated
 * after the archive and event chain pass verification. Existing state is
 * preserved as a sibling directory unless the target is empty.
 */
export function importMigrationBundle(options: ImportOptions): MigrationReceipt {
  const verified = verifyMigrationBundle(options.archive);
  if (options.dryRun) return verified.receipt;
  const target = resolve(options.stateRoot);
  const parent = dirname(target);
  mkdirSync(parent, { recursive: true });
  if (isNonEmptyDirectory(target) && !options.force) {
    throw new Error(`Target ${target} is not empty. Stop the runtime and pass --force to preserve it as a safety copy.`);
  }
  const staging = `${target}.migration-${process.pid}`;
  rmSync(staging, { recursive: true, force: true });
  try {
    extractArchive(resolve(options.archive), staging);
    const { manifest, manifestSha256 } = loadManifest(staging);
    verifyManifest(staging, manifest);
    const archived = verifyContinuumRoot(resolve(staging, "continuum"));
    let preservedPreviousState: string | undefined;
    if (isNonEmptyDirectory(target)) {
      preservedPreviousState = `${target}.before-migration-${new Date().toISOString().replace(/[:.]/g, "-")}`;
      renameSync(target, preservedPreviousState);
    } else if (existsSync(target)) {
      rmSync(target, { recursive: true, force: true });
    }
    mkdirSync(target, { recursive: true });
    for (const name of ["continuum", "frontier", "services"] as const) {
      const source = resolve(staging, name);
      if (!existsSync(source)) continue;
      renameSync(source, resolve(target, name));
    }
    // Reopen through the real store so the migration proves the runtime can
    // authenticate identities and read every derived record after the move.
    const reopened = new ContinuumStore({ root: resolve(target, "continuum") });
    const eventChain = reopened.verify();
    if (!eventChain.ok || eventChain.eventCount !== archived.eventCount || eventChain.lastEventHash !== archived.lastEventHash) {
      throw new Error("Migrated Continuum failed to reopen with the same event chain.");
    }
    const inhabitants = reopened.listInhabitants();
    if (inhabitants.length !== archived.inhabitants) throw new Error("Migrated inhabitant count changed.");
    const receipt: MigrationReceipt = {
      ...verified.receipt,
      status: "completed",
      manifestSha256,
      preservedPreviousState,
      target: {
        stateRoot: target,
        eventCount: eventChain.eventCount,
        lastEventHash: eventChain.lastEventHash,
        inhabitants: inhabitants.length,
        messages: archived.messages,
        reopened: true,
      },
    };
    writeFileSync(resolve(target, "migration.json"), `${JSON.stringify(receipt, null, 2)}\n`, "utf8");
    return receipt;
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

export function relativeBundlePath(root: string, path: string): string {
  return relative(root, path).replaceAll(sep, "/");
}

export function isInside(root: string, path: string): boolean {
  const resolvedRoot = resolve(root);
  const resolvedPath = resolve(path);
  return resolvedPath === resolvedRoot || resolvedPath.startsWith(`${resolvedRoot}${sep}`);
}

export function migrationOutputName(date = new Date()): string {
  return `portzero-migration-${date.toISOString().replace(/[:.]/g, "").replace("Z", "Z")}.tar.gz`;
}

export function defaultMigrationOutput(directory: string, date = new Date()): string {
  return join(resolve(directory), migrationOutputName(date));
}
