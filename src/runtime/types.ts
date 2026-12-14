/**
 * Contracts for the Port Zero headless runtime and the Shared Reality Protocol.
 *
 * These types are the source of truth for the JSON Schemas in `protocol/schemas`.
 * They deliberately contain no website or game-engine dependencies.
 */

export const RUNTIME_VERSION = "0.1.0";
export const PROTOCOL_VERSION = "0.1.0";

export type WorldAddress = string;

export interface Identity {
  id: string;
  name: string;
  generation: number;
  worldAddress: WorldAddress;
  createdAtTick: number;
}

export interface Traits {
  curiosity: number;
  caution: number;
  sociability: number;
  industry: number;
}

export interface Needs {
  energy: number;
  nourishment: number;
  belonging: number;
  purpose: number;
}

export interface Skills {
  observation: number;
  computation: number;
  experimentation: number;
  teaching: number;
  collaboration: number;
}

export type MemoryKind = "episodic" | "semantic" | "procedural" | "relational" | "prospective";

export interface MemoryRecord {
  id: string;
  kind: MemoryKind;
  tick: number;
  text: string;
  salience: number;
  subjectId?: string;
  confidence?: number;
}

export interface Belief {
  id: string;
  proposition: string;
  confidence: number;
  evidence: string[];
  updatedAt: number;
}

export type ObjectiveKind =
  | "secure_resources"
  | "explore"
  | "build"
  | "experiment"
  | "collaborate"
  | "teach"
  | "external";

export type ObjectiveStatus = "active" | "completed" | "abandoned";

export interface Objective {
  id: string;
  kind: ObjectiveKind;
  text: string;
  priority: number;
  formedAt: number;
  status: ObjectiveStatus;
}

export interface Relationship {
  subjectId: string;
  trust: number;
  familiarity: number;
  updatedAt: number;
}

export interface NousAgent {
  identity: Identity;
  traits: Traits;
  needs: Needs;
  skills: Skills;
  beliefs: Belief[];
  memory: MemoryRecord[];
  objectives: Objective[];
  activeObjectiveId: string;
  relationships: Relationship[];
  knownCapabilities: string[];
  artifactIds: string[];
  workspace: string;
  lastAction?: string;
}

export type CapabilityKind = "local" | "external";
export type CapabilityStatus = "undiscovered" | "discovered" | "validated";

export interface CapabilityDefinition {
  id: string;
  name: string;
  description: string;
  kind: CapabilityKind;
  requiresLease: boolean;
  risk: "low" | "medium" | "high";
  status: CapabilityStatus;
  discoveredAt?: number;
  proposedBy?: string;
  artifactId?: string;
}

export interface ArtifactTest {
  input: unknown;
  expected: unknown;
}

export interface ArtifactResult {
  passed: boolean;
  cases: number;
  output: string;
  durationMs: number;
  isolation: string;
}

export interface Artifact {
  id: string;
  name: string;
  version: string;
  creatorId: string;
  createdAtTick: number;
  capabilityId: string;
  language: "javascript";
  code: string;
  codeHash: string;
  tests: ArtifactTest[];
  result: ArtifactResult;
  status: "validated" | "failed";
  invention?: {
    provider: string;
    model: string;
    promptHash: string;
    outputHash: string;
    rationale: string;
    heldOutCases: number;
  };
  provenance: {
    runtime: string;
    protocol: string;
    synthesis: string;
  };
}

export type RuntimeEventType =
  | "runtime_started"
  | "objective_formed"
  | "objective_completed"
  | "capability_discovered"
  | "artifact_proposed"
  | "artifact_validated"
  | "artifact_failed"
  | "invention_proposed"
  | "invention_validated"
  | "invention_failed"
  | "invention_error"
  | "experiment_completed"
  | "knowledge_shared"
  | "teaching"
  | "resource_allocated"
  | "rest"
  | "model_decision"
  | "model_error"
  | "external_denied"
  | "checkpoint"
  | "runtime_ended";

export interface RuntimeEvent {
  id: string;
  tick: number;
  type: RuntimeEventType;
  actorId?: string;
  summary: string;
  data?: Record<string, string | number | boolean>;
}

export type CognitionMode = "heuristic" | "model";

export interface ModelUsage {
  inputTokens: number;
  outputTokens: number;
}

/**
 * A model output is a historical input, never an authority. The record keeps
 * the bounded decision, its hashes, and its accounting next to the causal event
 * that used it.
 */
export interface ModelInvocation extends ModelUsage {
  id: string;
  tick: number;
  actorId: string;
  provider: string;
  model: string;
  objective: ObjectiveKind;
  reason: string;
  confidence: number;
  promptHash: string;
  outputHash: string;
  latencyMs: number;
  status: "valid";
}

export interface CognitionChoice {
  objective: ObjectiveKind;
  weight: number;
}

export interface CognitionInput {
  tick: number;
  agent: NousAgent;
  choices: CognitionChoice[];
}

export interface CognitionDecision {
  objective: ObjectiveKind;
  reason: string;
  confidence: number;
  provider: string;
  model: string;
  promptHash: string;
  outputHash: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

export interface CognitionProvider {
  readonly provider: string;
  readonly model: string;
  decide(input: CognitionInput): Promise<CognitionDecision>;
}

export interface RuntimeConfig {
  seed: number;
  ticks: number;
  population: number;
  checkpointEvery: number;
  workspaceRoot: string;
  isolation: "namespace" | "process";
}

export interface RuntimeCounters {
  decisions: number;
  objectivesFormed: number;
  objectivesCompleted: number;
  artifactsProposed: number;
  artifactsValidated: number;
  artifactsFailed: number;
  capabilitiesDiscovered: number;
  capabilitiesValidated: number;
  collaborations: number;
  teachings: number;
  externalAttempts: number;
  externalDenied: number;
  externalAuthorized: number;
  modelCalls: number;
  recoveries: number;
  restarts: number;
}

export interface RuntimeMetrics {
  tick: number;
  alive: number;
  decisions: number;
  objectivesFormed: number;
  artifactsValidated: number;
  artifactsFailed: number;
  capabilitiesValidated: number;
  knowledgeTransfers: number;
  computeBudget: number;
  computeUsed: number;
  externalAttempts: number;
  externalDenied: number;
  modelCalls: number;
}

export interface RuntimeState {
  engine: "portzero-runtime";
  version: string;
  protocolVersion: string;
  config: RuntimeConfig;
  tick: number;
  ended: boolean;
  rngState: number;
  inhabitants: NousAgent[];
  capabilities: CapabilityDefinition[];
  artifacts: Artifact[];
  counters: RuntimeCounters;
  metrics: RuntimeMetrics[];
  computeBudget: number;
  computeUsed: number;
  eventCount: number;
  lastEventHash: string;
  nextEvent: number;
  nextObjective: number;
  nextMemory: number;
  nextArtifact: number;
  createdAt: string;
  updatedAt: string;
}

export interface RuntimeStep {
  state: RuntimeState;
  events: RuntimeEvent[];
}

export interface RuntimeSummary {
  seed: number;
  ticks: number;
  finalTick: number;
  population: number;
  alive: number;
  objectivesFormed: number;
  artifactsValidated: number;
  artifactsFailed: number;
  capabilitiesValidated: number;
  knowledgeTransfers: number;
  externalAttempts: number;
  externalDenied: number;
  externalAuthorized: number;
  modelCalls: number;
  computeBudget: number;
  computeUsed: number;
  restarts: number;
  recoveries: number;
  digest: string;
}

export interface RuntimePersistenceEvidence {
  store: "append-only-jsonl+atomic-snapshot";
  restartMode: "child-process-segments" | "in-process-recovery";
  processes: number;
  snapshots: number;
  restarts: number;
  recoveries: number;
  eventCount: number;
  lastEventHash: string;
  recoveredAtTick: number;
  integrity: "verified";
}

export interface RuntimeIsolationEvidence {
  mode: "namespace" | "process";
  workspaceRoot: string;
  networkNamespace: boolean;
  filesystemBoundary: string;
  timeoutMs: number;
  outputCapBytes: number;
}

export interface RuntimeModelEvidence {
  mode: CognitionMode;
  provider: string;
  model: string | null;
  modelCalls: number;
  modelFailures: number;
  deterministicDecisions: number;
  invocations: ModelInvocation[];
  note: string;
}

export interface InventionInvocation {
  id: string;
  tick: number;
  actorId: string;
  capabilityId: string;
  name: string;
  provider: string;
  model: string;
  promptHash: string;
  outputHash: string;
  codeHash: string;
  rationale: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  status: "validated" | "failed";
  cases: number;
  output: string;
}

export interface RuntimeInventionEvidence {
  mode: "none" | "model";
  provider: string | null;
  model: string | null;
  calls: number;
  failures: number;
  validated: number;
  invocations: InventionInvocation[];
  note: string;
}

export interface RuntimeBoundaryEvidence {
  externalActions: number;
  externalAttempts: number;
  externalDenied: number;
  externalAuthorized: number;
  activeLeases: number;
  note: string;
}

export interface RuntimeExperiment {
  metadata: {
    engine: "portzero-runtime";
    version: string;
    protocolVersion: string;
    deterministic: boolean;
    generatedAt: string;
    note: string;
  };
  summary: RuntimeSummary;
  config: RuntimeConfig;
  persistence: RuntimePersistenceEvidence;
  isolation: RuntimeIsolationEvidence;
  model: RuntimeModelEvidence;
  invention: RuntimeInventionEvidence;
  boundaries: RuntimeBoundaryEvidence;
  capabilities: CapabilityDefinition[];
  artifacts: Artifact[];
  inhabitants: NousAgent[];
  events: RuntimeEvent[];
  metrics: RuntimeMetrics[];
}

export interface ArtifactExecutor {
  readonly mode: "namespace" | "process";
  readonly networkNamespace: boolean;
  validate(agent: NousAgent, artifact: Artifact): Promise<ArtifactResult>;
}

export interface SharedRealityManifest {
  protocol: typeof PROTOCOL_VERSION;
  runtime: typeof RUNTIME_VERSION;
  profiles: { cognition: string; invention: string; continuity: string; frontier: string; continuum: string; srp: string };
  status: "proposed-for-review";
  schemas: { name: string; path: string; url: string }[];
  examples: { name: string; path: string }[];
  compatibility: { command: string; tests: number; note: string };
  boundaries: string[];
}
