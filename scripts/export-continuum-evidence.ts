/**
 * Export a bounded local Continuum run as public evidence and as the static
 * fallback used by /continuum/. This script does not invent data: it reads the
 * durable store, verifies the event chain, and copies only public fields.
 *
 * Usage:
 *   pnpm tsx scripts/export-continuum-evidence.ts \
 *     --root /tmp/pz-continuum \
 *     --frontier-root /tmp/pz-continuum-frontier \
 *     --out public/runtime/continuum \
 *     --snapshot public/runtime/continuum.json \
 *     --data src/data/continuum.json \
 *     --cycles 9 --steps 8 --max-model-calls 8 --max-tokens 60000 --max-wall-minutes 8
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { ContinuumStore } from "../src/continuum/store";
import { publicProjectsFromDisk } from "../src/continuum/supervisor";

function arg(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] ?? fallback : fallback;
}

function numberArg(name: string, fallback: number): number {
  const value = Number(arg(name, String(fallback)));
  return Number.isFinite(value) ? value : fallback;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function redact(value: unknown, key = ""): unknown {
  if (/(token|secret|api[-_]?key|authorization|password)/i.test(key)) return "[redacted]";
  if (Array.isArray(value)) return value.map((entry) => redact(entry));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([entryKey, entryValue]) => [entryKey, redact(entryValue, entryKey)]));
  }
  return value;
}

function writeJson(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

const root = resolve(arg("root", ".portzero-continuum"));
const frontierRoot = resolve(arg("frontier-root", ".portzero-frontier"));
const outDir = resolve(arg("out", "public/runtime/continuum"));
const snapshotPath = resolve(arg("snapshot", "public/runtime/continuum.json"));
const dataPath = resolve(arg("data", "src/data/continuum.json"));
const cycles = numberArg("cycles", 9);
const steps = numberArg("steps", 8);
const maxModelCalls = numberArg("max-model-calls", 8);
const maxTokens = numberArg("max-tokens", 60_000);
const maxWallMinutes = numberArg("max-wall-minutes", 8);
const label = arg("label", "bounded-local-run-2026-12-14");

if (!existsSync(root)) throw new Error(`Continuum root does not exist: ${root}`);
const store = new ContinuumStore({ root });
const chain = store.verify();
if (!chain.ok) throw new Error("Refusing to export evidence from a broken event chain.");
const projects = publicProjectsFromDisk(frontierRoot);
const world = store.publicWorld({
  host: "manus-cloud-sandbox",
  processStartedAt: store.stateView.createdAt,
  supervisor: "stopped",
  projects,
  services: 0,
  artifacts: 0,
  externalActions: 0,
  externalAuthorized: 0,
  activeLeases: 0,
});
const events = store.eventsSince(1_000).map((event) => redact(event) as Record<string, unknown>);
const inhabitants = store.listInhabitants().map(({ tokenHash: _tokenHash, ...rest }) => rest);
const capabilities = store.listCapabilityRequests();
const budgets = {
  global: {
    tokenLimit: store.stateView.globalTokenLimit,
    tokensUsed: store.stateView.globalTokensUsed,
    usdLimit: store.stateView.globalUsdLimit,
    usdUsed: store.stateView.globalUsdUsed,
  },
  inhabitants: store.listInhabitants().map((entry) => {
    const budget = store.budgetStatus(entry.id);
    return {
      id: entry.id,
      tokenLimit: budget.tokenLimit,
      tokensUsed: budget.tokensUsed,
      usdLimit: budget.usdLimit,
      usdUsed: budget.usdUsed,
      status: budget.status,
    };
  }),
};
const endedAt = events.at(-1)?.at ?? new Date().toISOString();
const limitations = [
  "This is a bounded local run on the Manus cloud sandbox, not 24/7 operation and not the 168-hour experiment.",
  "The sandbox hibernates when inactive. Continuous availability requires the operator-controlled systemd/Caddy deployment in deploy/.",
  "No browser was attached in this run, no internal DNS server was started, and no external action or capability lease was authorized.",
  "The model was gpt-6-luna through the Manus proxy. Its outputs are recorded as historical inputs, not authority.",
  "One capability request was filed through the inhabitant API to exercise the review lifecycle. It was operator-seeded, not model-authored.",
  "The two inhabitants completed their bounded project windows. This is not evidence of consciousness, legal personhood, or production safety.",
  "The Compose, Caddy, Forgejo, and Verdaccio files are statically validated deployment artifacts; they were not running on this host.",
];
const conformancePath = resolve(outDir, "conformance.json");
const conformance = existsSync(conformancePath)
  ? JSON.parse(readFileSync(conformancePath, "utf8")) as { format?: string; ok?: boolean; passed?: number; failed?: number; startedAt?: string; finishedAt?: string; target?: string }
  : undefined;
const summary = {
  format: "portzero.continuum-evidence/1",
  version: "0.1.0",
  status: "bounded-local-run",
  label,
  generatedAt: new Date().toISOString(),
  measurement: {
    startedAt: store.stateView.createdAt,
    endedAt,
    cycles,
    maxStepsPerWindow: steps,
    maxModelCallsPerWindow: maxModelCalls,
    maxTokensPerWindow: maxTokens,
    maxWallMinutesPerWindow: maxWallMinutes,
    browserAttached: false,
    internalDnsStarted: false,
    supervisor: "bounded-cycles",
    host: "manus-cloud-sandbox",
  },
  model: {
    provider: "manus-proxy",
    model: "gpt-6-luna",
    pricingAssumption: { inputUsdPerMillion: 0.1, outputUsdPerMillion: 0.5 },
    note: "The runtime measured actual usage from provider responses. Prices are the operator's configured assumptions, not a bill.",
  },
  availability: world.availability,
  counts: world.counts,
  eventChain: chain,
  inhabitants,
  projects,
  budgets,
  capabilities,
  recentEvents: world.recentEvents,
  boundaries: world.boundaries,
  limitations,
  conformance: conformance
    ? { format: conformance.format, ok: conformance.ok, passed: conformance.passed, failed: conformance.failed, startedAt: conformance.startedAt, finishedAt: conformance.finishedAt, target: conformance.target }
    : undefined,
  evidence: {
    events: "/runtime/continuum/events.jsonl",
    inhabitants: "/runtime/continuum/inhabitants.json",
    projects: "/runtime/continuum/projects.json",
    budgets: "/runtime/continuum/budgets.json",
    capabilities: "/runtime/continuum/capabilities.json",
    conformance: "/runtime/continuum/conformance.json",
    snapshot: "/runtime/continuum.json",
  },
};
const snapshot = {
  format: "portzero.continuum-public-snapshot/1",
  version: "0.1.0",
  generatedAt: summary.generatedAt,
  status: summary.status,
  label,
  availability: world.availability,
  counts: world.counts,
  inhabitants,
  projects,
  budgets,
  capabilityRequests: world.capabilityRequests,
  recentEvents: world.recentEvents,
  boundaries: world.boundaries,
  eventChain: chain,
  limitations,
  evidence: summary.evidence,
};

mkdirSync(outDir, { recursive: true });
writeFileSync(resolve(outDir, "events.jsonl"), `${events.map((event) => JSON.stringify(event)).join("\n")}\n`, "utf8");
writeJson(resolve(outDir, "inhabitants.json"), inhabitants);
writeJson(resolve(outDir, "projects.json"), projects);
writeJson(resolve(outDir, "budgets.json"), budgets);
writeJson(resolve(outDir, "capabilities.json"), capabilities);
writeJson(resolve(outDir, "summary.json"), summary);
writeJson(snapshotPath, snapshot);
writeJson(dataPath, snapshot);

const hashFiles = ["events.jsonl", "inhabitants.json", "projects.json", "budgets.json", "capabilities.json", "summary.json"];
if (existsSync(conformancePath)) hashFiles.push("conformance.json");
const hashes = hashFiles
  .map((name) => `${sha256(readFileSync(resolve(outDir, name), "utf8"))}  ${name}`)
  .join("\n");
writeFileSync(resolve(outDir, "SHA256SUMS"), `${hashes}\n`, "utf8");

console.log(JSON.stringify({
  ok: true,
  root,
  frontierRoot,
  output: outDir,
  snapshot: snapshotPath,
  data: dataPath,
  events: events.length,
  inhabitants: inhabitants.length,
  projects: projects.length,
  capabilities: capabilities.length,
  chain,
  limitations,
}, null, 2));
