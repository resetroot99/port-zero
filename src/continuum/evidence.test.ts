import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const EVIDENCE = resolve(process.cwd(), "public/runtime/continuum");
const SNAPSHOT = resolve(process.cwd(), "public/runtime/continuum.json");

interface PublicEvent {
  format: string;
  version: string;
  id: string;
  at: string;
  type: string;
  actor: string;
  subject?: string;
  data: Record<string, unknown>;
  prevHash: string;
  hash: string;
}

interface Summary {
  format: string;
  status: string;
  counts: Record<string, number>;
  eventChain: { ok: boolean; eventCount: number; lastEventHash: string };
  budgets: { global: { tokensUsed: number; usdUsed: number } };
  conformance: { ok: boolean; passed: number; failed: number };
  boundaries: { externalActions: number; activeLeases: number; modelAuthority: string };
  limitations: string[];
}

function sha256(value: string | Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

const summary = readJson<Summary>(resolve(EVIDENCE, "summary.json"));
const snapshot = readJson<Record<string, any>>(SNAPSHOT);
const events = readFileSync(resolve(EVIDENCE, "events.jsonl"), "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line) as PublicEvent);

describe("published Continuum evidence", () => {
  it("hashes exactly the files listed in SHA256SUMS", () => {
    const sums = readFileSync(resolve(EVIDENCE, "SHA256SUMS"), "utf8").trim().split("\n");
    expect(sums).toHaveLength(7);
    for (const line of sums) {
      const [expected, file] = line.split(/\s+/);
      expect(file).toMatch(/^[a-z.-]+$/);
      expect(existsSync(resolve(EVIDENCE, file!))).toBe(true);
      expect(sha256(readFileSync(resolve(EVIDENCE, file!)))).toBe(expected);
    }
  });

  it("publishes a valid causal hash chain with unique event ids", () => {
    expect(summary.eventChain.ok).toBe(true);
    expect(events).toHaveLength(summary.eventChain.eventCount);
    expect(events).toHaveLength(33);
    expect(new Set(events.map((event) => event.id)).size).toBe(events.length);

    let previous = "";
    for (const event of events) {
      expect(event.format).toBe("portzero.continuum-event/1");
      expect(event.prevHash).toBe(previous);
      const { hash, ...payload } = event;
      expect(sha256(JSON.stringify(payload))).toBe(hash);
      previous = hash;
    }
    expect(previous).toBe(summary.eventChain.lastEventHash);
    expect(previous).toBe("64349292fc9334ae009ee0affb3e25fab949a704b1e0effd8e0fa54dd7193ba7");
  });

  it("keeps snapshot counts, budgets, and conformance consistent with the summary", () => {
    expect(snapshot.format).toBe("portzero.continuum-public-snapshot/1");
    expect(snapshot.status).toBe("bounded-local-run");
    expect(snapshot.counts).toEqual(summary.counts);
    expect(snapshot.eventChain).toEqual(summary.eventChain);
    expect(snapshot.budgets.global.tokensUsed).toBe(summary.budgets.global.tokensUsed);
    expect(snapshot.budgets.global.usdUsed).toBe(summary.budgets.global.usdUsed);
    expect(snapshot.counts.inhabitants).toBe(2);
    expect(snapshot.counts.projects).toBe(2);
    expect(snapshot.counts.activeProjects).toBe(0);
    expect(snapshot.counts.capabilityRequests).toBe(1);
    expect(snapshot.recentEvents.length).toBeLessThanOrEqual(20);
    expect(summary.conformance).toMatchObject({ ok: true, passed: 13, failed: 0 });
    expect(summary.boundaries.externalActions).toBe(0);
    expect(summary.boundaries.activeLeases).toBe(0);
    expect(summary.boundaries.modelAuthority).toBe("none");
  });

  it("reports the measured model spend and explicit bounded-run limits", () => {
    expect(summary.budgets.global.tokensUsed).toBe(6616);
    expect(summary.budgets.global.usdUsed).toBeCloseTo(0.0026464, 7);
    expect(summary.limitations.join(" ")).toContain("not 24/7");
    expect(summary.limitations.join(" ")).toContain("not the 168-hour experiment");
    expect(summary.limitations.join(" ")).toContain("operator-seeded");
  });

  it("does not leak bearer tokens, token hashes, or local runtime paths", () => {
    const published = [
      readFileSync(resolve(EVIDENCE, "events.jsonl"), "utf8"),
      readFileSync(resolve(EVIDENCE, "inhabitants.json"), "utf8"),
      readFileSync(resolve(EVIDENCE, "projects.json"), "utf8"),
      readFileSync(resolve(EVIDENCE, "budgets.json"), "utf8"),
      readFileSync(resolve(EVIDENCE, "capabilities.json"), "utf8"),
      readFileSync(resolve(EVIDENCE, "summary.json"), "utf8"),
      readFileSync(resolve(EVIDENCE, "conformance.json"), "utf8"),
      readFileSync(SNAPSHOT, "utf8"),
    ].join("\n");
    expect(published).not.toMatch(/\/tmp\//);
    expect(published).not.toMatch(/tokenHash/i);
    expect(published).not.toMatch(/pz-admin-token|pz-tokens\.json/);
    expect(published).not.toMatch(/authorization["']?\s*:\s*["']?Bearer/i);
  });
});
