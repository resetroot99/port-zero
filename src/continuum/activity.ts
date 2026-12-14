import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { canonicalJson } from "../frontier/knowledge";

export const MEANINGFUL_ACTIVITY_PROTOCOL = "portzero.meaningful-activity/1";

export interface ActivityOptions {
  continuumRoot: string;
  frontierRoot: string;
  inhabitantId: string;
  from?: string;
  to?: string;
}

export interface ActivityReport {
  format: typeof MEANINGFUL_ACTIVITY_PROTOCOL;
  version: "0.1.0";
  generatedAt: string;
  inhabitantId: string;
  window: { from?: string; to?: string };
  observedModelCalls: number;
  distinctActions: number;
  projectSteps: number;
  completedProjects: number;
  validatedArtifacts: number;
  sourcedKnowledgeRecords: number;
  collaborationMessages: number;
  evidenceBackedCapabilityProposals: number;
  failures: number;
  repeatedNoopCalls: number;
  /** A model call is not itself an outcome. */
  meaningful: boolean;
  reasons: string[];
  evidence: string[];
  note: string;
}

function readArray<T = unknown>(path: string): T[] {
  if (!existsSync(path)) return [];
  const value = JSON.parse(readFileSync(path, "utf8")) as unknown;
  return Array.isArray(value) ? value as T[] : [];
}

function readJsonl<T = unknown>(path: string): T[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8").split("\n").filter(Boolean).flatMap((line, index) => {
    try {
      return [JSON.parse(line) as T];
    } catch {
      throw new Error(`${path} line ${index + 1} is not valid JSON.`);
    }
  });
}

function inWindow(at: unknown, from?: string, to?: string): boolean {
  if (typeof at !== "string") return true;
  if (from && at < from) return false;
  if (to && at > to) return false;
  return true;
}

/**
 * Separate model activity from civilizational activity. Repeated model calls,
 * repetitive tool calls, or a model saying it succeeded do not satisfy this
 * predicate. At least one independently inspectable outcome must exist:
 * a validated artifact, sourced knowledge, a completed project, a causal
 * collaboration message, or an evidence-backed capability proposal.
 */
export function assessMeaningfulActivity(options: ActivityOptions): ActivityReport {
  const continuumRoot = resolve(options.continuumRoot);
  const frontierRoot = resolve(options.frontierRoot);
  const inhabitantId = options.inhabitantId;
  const projects = existsSync(resolve(frontierRoot, "projects"))
    ? readdirSync(resolve(frontierRoot, "projects")).filter((file) => file.endsWith(".json"))
        .map((file) => JSON.parse(readFileSync(resolve(frontierRoot, "projects", file), "utf8")) as Record<string, unknown>)
        .filter((project) => project.inhabitantId === inhabitantId && inWindow(project.updatedAt, options.from, options.to))
    : [];
  const steps = projects.flatMap((project) => Array.isArray(project.steps) ? project.steps as Array<Record<string, unknown>> : []);
  const actions = new Set<string>();
  let repeatedNoopCalls = 0;
  let previous = "";
  for (const step of steps) {
    const action = step.action as Record<string, unknown> | undefined;
    if (!action) continue;
    const name = String(action.action ?? "");
    actions.add(name);
    const key = `${name}:${canonicalJson(action.args ?? {})}`;
    if (key === previous) repeatedNoopCalls += 1;
    previous = key;
  }
  const modelCalls = steps.filter((step) => step.model && typeof step.model === "object").length;
  const completedProjects = projects.filter((project) => project.status === "completed" && project.objectiveStatus === "completed").length;
  const failures = steps.filter((step) => step.error || (step.result && (step.result as Record<string, unknown>).ok === false)).length;

  const artifacts = existsSync(resolve(frontierRoot, "artifacts"))
    ? readdirSync(resolve(frontierRoot, "artifacts")).flatMap((entry) => {
        const path = resolve(frontierRoot, "artifacts", entry, "artifact.json");
        if (!existsSync(path)) return [];
        const artifact = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
        return artifact.inhabitantId === inhabitantId && inWindow(artifact.updatedAt, options.from, options.to) ? [artifact] : [];
      })
    : [];
  const validatedArtifacts = artifacts.filter((artifact) => artifact.status === "validated" && Array.isArray(artifact.tests) && artifact.tests.length > 0).length;

  const knowledge = readJsonl<Record<string, unknown>>(resolve(frontierRoot, "knowledge", `${inhabitantId}.jsonl`))
    .filter((record) => inWindow(record.at, options.from, options.to));
  const sourcedKnowledgeRecords = knowledge.filter((record) => Array.isArray(record.sourceRefs) && record.sourceRefs.length > 0).length;

  const messages = readArray<Record<string, unknown>>(resolve(continuumRoot, "messages.json"))
    .filter((message) => (message.from === inhabitantId || message.to === inhabitantId) && inWindow(message.at, options.from, options.to));
  const collaborationMessages = messages.filter((message) => message.from === inhabitantId && typeof message.body === "string" && message.body.trim().length > 0).length;

  const capabilities = readArray<Record<string, unknown>>(resolve(continuumRoot, "capability-requests.json"))
    .filter((request) => request.inhabitantId === inhabitantId && inWindow(request.at, options.from, options.to));
  const evidenceBackedCapabilityProposals = capabilities.filter((request) =>
    Array.isArray(request.research) && request.research.length > 0 &&
    Array.isArray(request.permissions) && request.permissions.length > 0 &&
    typeof request.purpose === "string" && request.purpose.trim().length > 0,
  ).length;

  const reasons: string[] = [];
  const evidence: string[] = [];
  if (validatedArtifacts > 0) reasons.push(`${validatedArtifacts} validated executable artifact(s) with recorded tests`);
  if (sourcedKnowledgeRecords > 0) reasons.push(`${sourcedKnowledgeRecords} knowledge record(s) with source references`);
  if (completedProjects > 0) reasons.push(`${completedProjects} completed project(s)`);
  if (collaborationMessages > 0) reasons.push(`${collaborationMessages} causal message(s) authored by the inhabitant`);
  if (evidenceBackedCapabilityProposals > 0) reasons.push(`${evidenceBackedCapabilityProposals} evidence-backed capability proposal(s)`);
  if (reasons.length === 0) reasons.push("No independently inspectable outcome: model calls, repeated actions, or unsupported prose alone do not count.");
  for (const project of projects) evidence.push(`project:${String(project.id ?? "unknown")}:${String(project.status ?? "unknown")}`);
  for (const artifact of artifacts) evidence.push(`artifact:${String(artifact.id ?? "unknown")}:${String(artifact.status ?? "unknown")}`);
  for (const record of knowledge) evidence.push(`knowledge:${String(record.id ?? "unknown")}`);
  for (const message of messages.filter((message) => message.from === inhabitantId)) evidence.push(`message:${String(message.id ?? "unknown")}`);
  for (const request of capabilities) evidence.push(`capability:${String(request.id ?? "unknown")}:${String(request.status ?? "unknown")}`);

  return {
    format: MEANINGFUL_ACTIVITY_PROTOCOL,
    version: "0.1.0",
    generatedAt: new Date().toISOString(),
    inhabitantId,
    window: { ...(options.from ? { from: options.from } : {}), ...(options.to ? { to: options.to } : {}) },
    observedModelCalls: modelCalls,
    distinctActions: actions.size,
    projectSteps: steps.length,
    completedProjects,
    validatedArtifacts,
    sourcedKnowledgeRecords,
    collaborationMessages,
    evidenceBackedCapabilityProposals,
    failures,
    repeatedNoopCalls,
    meaningful: reasons.some((reason) => !reason.startsWith("No independently inspectable outcome")),
    reasons,
    evidence: evidence.slice(0, 100),
    note: "This predicate measures inspectable outcomes in durable state. It is not a claim of consciousness, continuous operation, or first contact.",
  };
}
