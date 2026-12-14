import { createHash, randomBytes } from "node:crypto";
import {
  appendFileSync,
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
} from "node:fs";
import { resolve } from "node:path";

export const KNOWLEDGE_PROTOCOL = "portzero.knowledge/1";
export const KNOWLEDGE_VERSION = "0.1.0";

export type KnowledgeKind =
  | "observation"
  | "result"
  | "decision"
  | "objective"
  | "failure"
  | "source"
  | "memory";

export type KnowledgeStatus = "active" | "disputed" | "archived";

export interface KnowledgeSource {
  type: "project" | "event" | "artifact" | "message" | "file" | "url" | "memory";
  id: string;
  sha256?: string;
  uri?: string;
}

export interface KnowledgeProvenance {
  provider: string;
  model: string;
  effort?: string;
}

export interface KnowledgeRecord {
  format: typeof KNOWLEDGE_PROTOCOL;
  version: string;
  id: string;
  at: string;
  inhabitantId: string;
  projectId?: string;
  kind: KnowledgeKind;
  text: string;
  sourceRefs: KnowledgeSource[];
  model?: KnowledgeProvenance;
  confidence: number;
  status: KnowledgeStatus;
  /** A newer record that deliberately replaces this one, without deleting it. */
  supersedes?: string;
  prevHash: string;
  hash: string;
}

export interface KnowledgeInput {
  inhabitantId: string;
  kind: KnowledgeKind;
  text: string;
  sourceRefs?: KnowledgeSource[];
  projectId?: string;
  model?: KnowledgeProvenance;
  confidence?: number;
  status?: KnowledgeStatus;
  supersedes?: string;
  at?: string;
  id?: string;
}

export interface KnowledgeStoreOptions {
  root: string;
  directory?: string;
}

const KINDS: KnowledgeKind[] = ["observation", "result", "decision", "objective", "failure", "source", "memory"];
const STATUSES: KnowledgeStatus[] = ["active", "disputed", "archived"];
const SOURCE_TYPES: KnowledgeSource["type"][] = ["project", "event", "artifact", "message", "file", "url", "memory"];

function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Stable JSON so a record can be verified after a host or model change. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((entry) => canonicalJson(entry)).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
}

function knowledgeHash(record: Omit<KnowledgeRecord, "hash"> | KnowledgeRecord): string {
  const copy = { ...record } as Record<string, unknown>;
  delete copy.hash;
  return sha256(canonicalJson(copy));
}

function validText(value: unknown, label: string, max: number): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${label} is required.`);
  if (value.length > max) throw new Error(`${label} must be at most ${max} characters.`);
  return value.trim();
}

function validateSource(source: KnowledgeSource): KnowledgeSource {
  if (!SOURCE_TYPES.includes(source.type)) throw new Error(`Unknown knowledge source type: ${String(source.type)}`);
  return {
    type: source.type,
    id: validText(source.id, "Knowledge source id", 300),
    ...(source.sha256 ? { sha256: validText(source.sha256, "Knowledge source sha256", 64) } : {}),
    ...(source.uri ? { uri: validText(source.uri, "Knowledge source uri", 2_000) } : {}),
  };
}

/**
 * Append-only, per-inhabitant knowledge. The file is deliberately independent
 * of any model provider or host. Every record commits to the previous record,
 * carries source references and the model that produced it (when applicable),
 * and can be superseded without erasing the earlier claim.
 */
export class KnowledgeStore {
  readonly root: string;
  readonly directory: string;

  constructor(options: KnowledgeStoreOptions) {
    this.root = resolve(options.root);
    this.directory = resolve(options.directory ?? resolve(this.root, "knowledge"));
    mkdirSync(this.directory, { recursive: true });
  }

  pathFor(inhabitantId: string): string {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(inhabitantId)) throw new Error("Invalid inhabitant id for knowledge storage.");
    return resolve(this.directory, `${inhabitantId}.jsonl`);
  }

  list(inhabitantId: string): KnowledgeRecord[] {
    const path = this.pathFor(inhabitantId);
    if (!existsSync(path)) return [];
    return readFileSync(path, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line, index) => {
        try {
          return JSON.parse(line) as KnowledgeRecord;
        } catch {
          throw new Error(`Knowledge record ${index + 1} for ${inhabitantId} is not valid JSON.`);
        }
      });
  }

  verify(inhabitantId: string): { ok: boolean; records: number; lastHash: string; error?: string } {
    let previous = "";
    const ids = new Set<string>();
    const records = this.list(inhabitantId);
    for (const [index, record] of records.entries()) {
      if (record.format !== KNOWLEDGE_PROTOCOL) return { ok: false, records: records.length, lastHash: previous, error: `Record ${index + 1} has an unknown format.` };
      if (record.inhabitantId !== inhabitantId) return { ok: false, records: records.length, lastHash: previous, error: `Record ${index + 1} belongs to another inhabitant.` };
      if (record.prevHash !== previous) return { ok: false, records: records.length, lastHash: previous, error: `Record ${index + 1} breaks the knowledge chain.` };
      if (ids.has(record.id)) return { ok: false, records: records.length, lastHash: previous, error: `Record ${index + 1} repeats an id.` };
      if (record.hash !== knowledgeHash(record)) return { ok: false, records: records.length, lastHash: previous, error: `Record ${index + 1} failed its hash check.` };
      ids.add(record.id);
      previous = record.hash;
    }
    return { ok: true, records: records.length, lastHash: previous };
  }

  record(input: KnowledgeInput): KnowledgeRecord {
    const inhabitantId = validText(input.inhabitantId, "Inhabitant id", 80);
    if (!KINDS.includes(input.kind)) throw new Error(`Unknown knowledge kind: ${String(input.kind)}`);
    if (input.status && !STATUSES.includes(input.status)) throw new Error(`Unknown knowledge status: ${String(input.status)}`);
    if (input.confidence !== undefined && (!Number.isFinite(input.confidence) || input.confidence < 0 || input.confidence > 1)) {
      throw new Error("Knowledge confidence must be between 0 and 1.");
    }
    const records = this.list(inhabitantId);
    const id = input.id ?? `kn-${randomBytes(8).toString("hex")}`;
    const existing = records.find((record) => record.id === id);
    if (existing) return existing;
    if (input.supersedes && !records.some((record) => record.id === input.supersedes)) {
      throw new Error(`Knowledge record ${input.supersedes} cannot be superseded because it does not exist.`);
    }
    const at = input.at ?? new Date().toISOString();
    if (Number.isNaN(Date.parse(at))) throw new Error("Knowledge timestamp must be an ISO date.");
    const base: Omit<KnowledgeRecord, "hash"> = {
      format: KNOWLEDGE_PROTOCOL,
      version: KNOWLEDGE_VERSION,
      id,
      at,
      inhabitantId,
      ...(input.projectId ? { projectId: validText(input.projectId, "Project id", 120) } : {}),
      kind: input.kind,
      text: validText(input.text, "Knowledge text", 4_000),
      sourceRefs: (input.sourceRefs ?? []).slice(0, 20).map(validateSource),
      ...(input.model ? { model: {
        provider: validText(input.model.provider, "Model provider", 120),
        model: validText(input.model.model, "Model id", 200),
        ...(input.model.effort ? { effort: validText(input.model.effort, "Model effort", 40) } : {}),
      } } : {}),
      confidence: input.confidence ?? 0.8,
      status: input.status ?? "active",
      ...(input.supersedes ? { supersedes: input.supersedes } : {}),
      prevHash: records.at(-1)?.hash ?? "",
    };
    const record: KnowledgeRecord = { ...base, hash: knowledgeHash(base) };
    mkdirSync(this.directory, { recursive: true });
    const path = this.pathFor(inhabitantId);
    appendFileSync(path, `${JSON.stringify(record)}\n`, "utf8");
    const descriptor = openSync(path, "r");
    try {
      fsyncSync(descriptor);
    } finally {
      closeSync(descriptor);
    }
    return record;
  }

  /** Active records exclude explicitly archived claims and claims superseded by a newer active record. */
  active(inhabitantId: string): KnowledgeRecord[] {
    const records = this.list(inhabitantId);
    const superseded = new Set(records.filter((record) => record.status === "active" && record.supersedes).map((record) => record.supersedes as string));
    return records.filter((record) => record.status === "active" && !superseded.has(record.id));
  }

  search(inhabitantId: string, query: string, limit = 8): KnowledgeRecord[] {
    const terms = query.toLowerCase().split(/\s+/).filter((term) => term.length > 1);
    return this.active(inhabitantId)
      .map((record) => {
        const text = `${record.kind} ${record.text} ${record.sourceRefs.map((source) => `${source.type}:${source.id}`).join(" ")}`.toLowerCase();
        const score = terms.reduce((total, term) => total + (text.includes(term) ? 1 : 0), 0);
        return { record, score };
      })
      .filter((entry) => terms.length === 0 || entry.score > 0)
      .sort((left, right) => right.score - left.score || right.record.at.localeCompare(left.record.at))
      .slice(0, Math.max(1, Math.min(limit, 50)))
      .map((entry) => entry.record);
  }

  /** Bounded prompt material; the full ledger remains on disk and is never rewritten by a model. */
  digest(inhabitantId: string, maxChars = 2_400): string {
    const records = this.active(inhabitantId).slice(-12).reverse();
    if (records.length === 0) return "No durable knowledge has been recorded yet.";
    const lines: string[] = [];
    let used = 0;
    for (const record of records) {
      const source = record.sourceRefs.length ? ` sources=${record.sourceRefs.map((ref) => `${ref.type}:${ref.id}`).join(",")}` : "";
      const line = `- [${record.kind}] ${record.text}${source}`;
      if (used + line.length > maxChars) break;
      lines.push(line);
      used += line.length + 1;
    }
    return lines.join("\n");
  }

  /**
   * Import the legacy plain-JSONL notes once. The source file hash and note
   * position make the operation idempotent across restarts and migrations.
   */
  importLegacyMemory(inhabitantId: string, memoryPath: string): { imported: number; skipped: number; fileSha256: string } {
    if (!existsSync(memoryPath)) return { imported: 0, skipped: 0, fileSha256: "" };
    const content = readFileSync(memoryPath);
    const fileSha256 = sha256(content);
    let imported = 0;
    let skipped = 0;
    for (const [index, line] of content.toString("utf8").split("\n").entries()) {
      if (!line.trim()) continue;
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(line) as Record<string, unknown>;
      } catch {
        skipped += 1;
        continue;
      }
      const text = typeof parsed.text === "string" ? parsed.text : "";
      if (!text.trim()) {
        skipped += 1;
        continue;
      }
      const sourceId = `legacy:${fileSha256.slice(0, 16)}:${index + 1}`;
      const id = `kn-legacy-${sha256(`${inhabitantId}:${sourceId}`).slice(0, 16)}`;
      if (this.list(inhabitantId).some((record) => record.id === id)) {
        skipped += 1;
        continue;
      }
      this.record({
        id,
        inhabitantId,
        kind: text.toLowerCase().startsWith("objective") ? "objective" : "memory",
        text,
        at: typeof parsed.at === "string" && !Number.isNaN(Date.parse(parsed.at)) ? parsed.at : new Date().toISOString(),
        projectId: typeof parsed.projectId === "string" ? parsed.projectId : undefined,
        sourceRefs: [
          { type: "memory", id: sourceId, sha256: fileSha256 },
          ...(typeof parsed.projectId === "string" ? [{ type: "project" as const, id: parsed.projectId }] : []),
        ],
        confidence: 0.9,
      });
      imported += 1;
    }
    return { imported, skipped, fileSha256 };
  }

  /** Deterministic inventory used by capsules and migration verification. */
  inventory(inhabitantId: string): { records: number; lastHash: string; sha256: string } {
    const path = this.pathFor(inhabitantId);
    const records = this.list(inhabitantId);
    return {
      records: records.length,
      lastHash: records.at(-1)?.hash ?? "",
      sha256: existsSync(path) ? sha256(readFileSync(path)) : "",
    };
  }

  inhabitants(): string[] {
    if (!existsSync(this.directory)) return [];
    return readdirSync(this.directory).filter((file) => file.endsWith(".jsonl")).map((file) => file.slice(0, -6)).sort();
  }
}
