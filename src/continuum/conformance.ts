import { createHash } from "node:crypto";

export interface ConformanceCheck {
  id: string;
  name: string;
  ok: boolean;
  detail: string;
}

export interface ConformanceReport {
  format: "portzero.conformance-report/1";
  version: "0.1.0";
  target: string;
  startedAt: string;
  finishedAt: string;
  passed: number;
  failed: number;
  ok: boolean;
  checks: ConformanceCheck[];
  caveat: string;
}

export interface ConformanceOptions {
  inhabitantToken?: string;
  fetchImpl?: typeof fetch;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function eventHash(event: Record<string, unknown>): string {
  return sha256(JSON.stringify({ ...event, hash: undefined }));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Executable SRP checks for a running Port Zero control plane. A passing report
 * proves that one implementation exposes the expected public contracts at this
 * moment. It does not prove that INFINITY/Codex has implemented the same
 * contracts, and it is not a security audit.
 */
export async function runConformance(baseUrl: string, options: ConformanceOptions = {}): Promise<ConformanceReport> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const target = baseUrl.replace(/\/+$/, "");
  const startedAt = new Date().toISOString();
  const checks: ConformanceCheck[] = [];
  const add = (id: string, name: string, ok: boolean, detail: string) => checks.push({ id, name, ok, detail });
  const get = async (path: string, token?: string): Promise<{ status: number; body: unknown }> => {
    const response = await fetchImpl(`${target}${path}`, {
      headers: {
        accept: "application/json",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      signal: AbortSignal.timeout(10_000),
    });
    const text = await response.text();
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
    return { status: response.status, body };
  };

  try {
    const response = await get("/api/public/world");
    const body = response.body;
    const ok = response.status === 200 && isRecord(body) && body.format === "portzero.world/1";
    add("world-format", "Public world is a portzero.world/1 record", ok, `HTTP ${response.status}`);
    if (ok && isRecord(body)) {
      const inhabitants = Array.isArray(body.inhabitants) ? body.inhabitants : [];
      const projects = Array.isArray(body.projects) ? body.projects : [];
      const counts = isRecord(body.counts) ? body.counts : {};
      const unique = new Set(inhabitants.map((entry) => (isRecord(entry) ? entry.id : undefined)));
      add(
        "world-consistency",
        "Inhabitant identities are unique and counts agree with records",
        unique.size === inhabitants.length && counts.inhabitants === inhabitants.length && counts.projects === projects.length,
        `${inhabitants.length} inhabitants, ${projects.length} projects, ${unique.size} unique ids`,
      );
      const identities = inhabitants.every((entry) =>
        isRecord(entry) &&
        typeof entry.id === "string" &&
        typeof entry.name === "string" &&
        typeof entry.habitatId === "string" &&
        ["active", "paused", "retired"].includes(String(entry.status)),
      );
      add("identity", "Every public identity has id, name, habitat, and status", identities, "public identity fields");
      const authorityClosed = isRecord(body.boundaries) && body.boundaries.modelAuthority === "none" && body.boundaries.publicReadOnly === true;
      add("authority", "Public world declares no model authority and read-only observation", authorityClosed, JSON.stringify(body.boundaries ?? null));
    }
  } catch (error) {
    add("world-format", "Public world is reachable", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const response = await get("/api/public/events?limit=1000");
    const body = response.body;
    const events = isRecord(body) && Array.isArray(body.events) ? body.events : [];
    add("events-format", "Public events are a bounded portzero.continuum-events/1 record", response.status === 200 && isRecord(body) && body.format === "portzero.continuum-events/1", `HTTP ${response.status}`);
    let previous = "";
    let chainOk = true;
    let hashOk = true;
    for (const event of events) {
      if (!isRecord(event)) {
        chainOk = false;
        break;
      }
      if (event.prevHash !== previous) chainOk = false;
      if (event.hash !== eventHash(event)) hashOk = false;
      previous = String(event.hash);
    }
    add("event-chain", "Event prevHash links form a chain", chainOk, `${events.length} events checked`);
    add("event-hashes", "Every event hash matches its canonical payload", hashOk, `${events.length} hashes checked`);
  } catch (error) {
    add("events-format", "Public events are reachable", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const response = await get("/api/public/health");
    const body = response.body;
    const chain = isRecord(body) && isRecord(body.eventChain) ? body.eventChain : {};
    add("health", "Health endpoint reports a verified event chain", response.status === 200 && isRecord(body) && body.ok === true && chain.ok === true, `HTTP ${response.status}`);
  } catch (error) {
    add("health", "Health endpoint is reachable", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const response = await get("/api/public/capabilities");
    const body = response.body;
    const requests = isRecord(body) && Array.isArray(body.requests) ? body.requests : [];
    const valid = requests.every((request) =>
      isRecord(request) &&
      typeof request.id === "string" &&
      typeof request.limitation === "string" &&
      typeof request.purpose === "string" &&
      typeof request.implementation === "string" &&
      Array.isArray(request.permissions) &&
      Array.isArray(request.risks) &&
      Array.isArray(request.research),
    );
    add("capability-request", "Capability proposals include purpose, implementation, permissions, risks, and research", response.status === 200 && valid, `${requests.length} proposals`);
    const decisions = requests
      .filter((request) => isRecord(request) && ["approved", "implemented"].includes(String(request.status)))
      .every((request) => isRecord(request) && isRecord(request.decision) && request.decision.independent === true);
    add("independent-review", "Approved or implemented capabilities carry independent-review evidence", decisions, "reviewer must differ from requester");
  } catch (error) {
    add("capability-request", "Capability proposals are reachable", false, error instanceof Error ? error.message : String(error));
  }

  try {
    const response = await get("/api/public/artifacts");
    const body = response.body;
    const artifacts = isRecord(body) && Array.isArray(body.artifacts) ? body.artifacts : [];
    const valid = artifacts.every((artifact) =>
      isRecord(artifact) &&
      typeof artifact.id === "string" &&
      typeof artifact.sourceHash === "string" &&
      /^[a-f0-9]{64}$/.test(artifact.sourceHash) &&
      ["validated", "unvalidated", "failed"].includes(String(artifact.status)) &&
      isRecord(artifact.permissions) &&
      artifact.permissions.externalActions === false,
    );
    add("artifact-exchange", "Artifacts carry a content hash and a closed external-action permission", response.status === 200 && valid, `${artifacts.length} artifacts`);
  } catch (error) {
    add("artifact-exchange", "Artifact exchange is reachable", false, error instanceof Error ? error.message : String(error));
  }

  if (options.inhabitantToken) {
    try {
      const me = await get("/api/me", options.inhabitantToken);
      const budget = await get("/api/me/budget", options.inhabitantToken);
      const body = me.body;
      const budgetBody = budget.body;
      add(
        "authenticated-identity",
        "An inhabitant bearer token resolves to one identity and a budget ledger",
        me.status === 200 && isRecord(body) && isRecord(body.inhabitant) && typeof body.inhabitant.id === "string" && budget.status === 200 && isRecord(budgetBody) && isRecord(budgetBody.budget),
        `HTTP ${me.status}/${budget.status}`,
      );
      const messages = await get("/api/me/messages?box=inbox&limit=5", options.inhabitantToken);
      add("memory-continuity", "The authenticated inhabitant can retrieve persistent messages", messages.status === 200 && isRecord(messages.body) && Array.isArray(messages.body.messages), `HTTP ${messages.status}`);
    } catch (error) {
      add("authenticated-identity", "Authenticated interaction is reachable", false, error instanceof Error ? error.message : String(error));
    }
  } else {
    add("authenticated-identity", "Authenticated interaction was not exercised", true, "No inhabitant token supplied; this check is skipped, not passed as evidence.");
  }

  const failed = checks.filter((check) => !check.ok).length;
  return {
    format: "portzero.conformance-report/1",
    version: "0.1.0",
    target,
    startedAt,
    finishedAt: new Date().toISOString(),
    passed: checks.length - failed,
    failed,
    ok: failed === 0,
    checks,
    caveat:
      "This report proves that one running implementation exposes these contracts at this moment. It does not prove that Codex/INFINITY has implemented the protocol, that the runtime is 24/7 available, or that the system is secure.",
  };
}
