export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];
export interface JsonObject {
  [key: string]: JsonValue;
}

export interface BudgetStatus {
  inhabitantId: string;
  tokenLimit: number;
  tokensUsed: number;
  tokenRemaining: number;
  usdLimit: number;
  usdUsed: number;
  usdRemaining: number;
  globalTokenLimit: number;
  globalTokensUsed: number;
  globalTokenRemaining: number;
  status: "active" | "suspended";
}

export interface ContinuumInhabitant {
  id: string;
  name: string;
  status: "active" | "paused" | "retired";
  habitatId: string;
  createdAt: string;
  model: {
    provider: string;
    model: string;
  };
}

export interface ContinuumProject {
  id: string;
  inhabitantId: string;
  habitatId: string;
  status: "active" | "paused" | "completed" | "failed";
  pauseReason?: string;
  objective?: string;
  objectiveStatus?: "active" | "completed" | "abandoned";
  steps: number;
  modelCalls: number;
  inputTokens: number;
  outputTokens: number;
  services: number;
  artifacts: number;
  updatedAt: string;
}

export interface ContinuumEvent {
  format: "portzero.continuum-event/1";
  version: string;
  id: string;
  at: string;
  type: string;
  actor: string;
  subject?: string;
  data: JsonObject;
  prevHash: string;
  hash: string;
}

export interface ContinuumMessage {
  format: "portzero.continuum-message/1";
  version: string;
  id: string;
  at: string;
  from: string;
  to: string;
  thread: string;
  subject: string;
  body: string;
  readBy: string[];
  causalEventId?: string;
}

export type CapabilityKind = "capability" | "resource" | "permission" | "integration";
export type CapabilityStatus = "proposed" | "under_review" | "approved" | "rejected" | "implemented";

export interface CapabilityRequest {
  format: "portzero.capability-request/1";
  version: string;
  id: string;
  at: string;
  updatedAt: string;
  inhabitantId: string;
  title: string;
  kind: CapabilityKind;
  limitation: string;
  purpose: string;
  implementation: string;
  estimatedCost: string;
  permissions: string[];
  risks: string[];
  research: string[];
  status: CapabilityStatus;
  decision?: {
    at: string;
    reviewer: string;
    status: "approved" | "rejected" | "implemented";
    note: string;
    independent: boolean;
  };
  eventId: string;
}

export interface ContinuumService {
  id: string;
  habitatId: string;
  name: string;
  url: string;
  status: string;
  dnsNames: string[];
  [key: string]: JsonValue | undefined;
}

export interface ContinuumArtifact {
  id: string;
  name: string;
  description: string;
  habitatId: string;
  inhabitantId: string;
  createdAt: string;
  updatedAt: string;
  language: string;
  sourceHash: string;
  bytes: number;
  dependencies: string[];
  permissions: string[];
  tests: Array<{ command: string; exitCode: number; at?: string }>;
  status: string;
  lineage: JsonValue;
  adoptions: JsonValue[];
  resourceRequirements: JsonValue;
}

export interface EventChainStatus {
  ok: boolean;
  eventCount: number;
  lastEventHash: string;
}

export interface SupervisorStatus {
  format: "portzero.continuum-supervisor/1";
  running: boolean;
  startedAt: string;
  uptimeSeconds: number;
  intervalMs: number;
  maxConcurrent: number;
  cycles: number;
  lastCycleAt?: string;
  inhabitants: number;
  activeInhabitants: number;
  projects: ContinuumProject[];
  lastError?: string;
}

export interface ContinuumWorld {
  format: "portzero.world/1";
  version: string;
  generatedAt: string;
  availability: {
    mode: "continuous" | "bounded";
    supervisor: "running" | "stopped";
    processStartedAt: string;
    uptimeSeconds: number;
    host: string;
    recoveryCount: number;
    restartCount: number;
  };
  inhabitants: ContinuumInhabitant[];
  counts: {
    inhabitants: number;
    activeInhabitants: number;
    projects: number;
    activeProjects: number;
    services: number;
    artifacts: number;
    messages: number;
    capabilityRequests: number;
    openCapabilityRequests: number;
  };
  projects: ContinuumProject[];
  budgets: {
    global: { tokenLimit: number; tokensUsed: number; usdLimit: number; usdUsed: number };
    inhabitants: Array<{ id: string; tokenLimit: number; tokensUsed: number; usdLimit: number; usdUsed: number }>;
  };
  capabilityRequests: Array<{
    id: string;
    inhabitantId: string;
    title: string;
    kind: CapabilityKind;
    status: CapabilityStatus;
    at: string;
  }>;
  recentEvents: Array<{ id: string; at: string; type: string; actor: string; subject?: string }>;
  boundaries: {
    externalActions: number;
    externalAuthorized: number;
    activeLeases: number;
    publicReadOnly: boolean;
    modelAuthority: "none";
  };
}

export interface ContinuumHealth {
  ok: boolean;
  format: "portzero.continuum-health/1";
  generatedAt: string;
  service: string;
  processStartedAt: string;
  eventChain: EventChainStatus;
  supervisor: SupervisorStatus;
}

export interface ContinuumEventsPage {
  format: "portzero.continuum-events/1";
  generatedAt: string;
  events: ContinuumEvent[];
}

export interface ContinuumIdentity {
  inhabitant: ContinuumInhabitant;
  budget: BudgetStatus;
  messages: number;
  capabilities: number;
}

export interface CreateMessageInput {
  to: string;
  subject: string;
  body: string;
  thread?: string;
}

export interface CreateCapabilityInput {
  title: string;
  kind?: CapabilityKind;
  limitation: string;
  purpose: string;
  implementation: string;
  estimatedCost?: string;
  permissions?: string[];
  risks?: string[];
  research?: string[];
}

export interface CreateInhabitantInput {
  id?: string;
  name: string;
  habitatId: string;
  model?: { provider?: string; model?: string; effort?: string };
  metadata?: Record<string, string>;
}

export interface CreateInhabitantResult {
  inhabitant: ContinuumInhabitant;
  token: string;
  warning: string;
}

export interface AdminStatus {
  supervisor: SupervisorStatus;
  eventChain: EventChainStatus;
  state: JsonObject;
  budgets: BudgetStatus[];
}
