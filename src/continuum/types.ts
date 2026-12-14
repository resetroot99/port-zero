export const CONTINUUM_VERSION = "0.1.0";
export const CONTINUUM_EVENT_PROTOCOL = "portzero.continuum-event/1";
export const CONTINUUM_INHABITANT_PROTOCOL = "portzero.inhabitant/1";
export const CONTINUUM_MESSAGE_PROTOCOL = "portzero.message/1";
export const CONTINUUM_CAPABILITY_PROTOCOL = "portzero.capability-request/1";
export const CONTINUUM_BUDGET_PROTOCOL = "portzero.budget/1";
export const CONTINUUM_EXPERIMENT_PROTOCOL = "portzero.continuum-experiment/1";

export type InhabitantStatus = "active" | "paused" | "retired";
export type CapabilityRequestStatus = "proposed" | "under_review" | "approved" | "rejected" | "implemented";
export type CapabilityRequestKind = "capability" | "resource" | "permission" | "integration";

export interface InhabitantRecord {
  format: typeof CONTINUUM_INHABITANT_PROTOCOL;
  version: string;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  status: InhabitantStatus;
  habitatId: string;
  tokenHash: string;
  model: {
    provider: string;
    model: string;
    effort: string;
  };
  budgetId: string;
  metadata: Record<string, string>;
}

export interface ContinuumEvent {
  format: typeof CONTINUUM_EVENT_PROTOCOL;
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

export interface ContinuumMessage {
  format: typeof CONTINUUM_MESSAGE_PROTOCOL;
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
  /**
   * Optional participant metadata. Older messages and messages between two
   * inhabitants omit these fields and remain valid under portzero.message/1.
   * A human participant is addressed as `human.<humanId>`; the prefix is a
   * routing namespace, not an authentication credential.
   */
  fromKind?: "inhabitant" | "human";
  toKind?: "inhabitant" | "human" | "all";
  fromName?: string;
  toName?: string;
  /** Stable key supplied by the authenticated SRP bridge for replay safety. */
  idempotencyKey?: string;
}

export interface CapabilityRequest {
  format: typeof CONTINUUM_CAPABILITY_PROTOCOL;
  version: string;
  id: string;
  at: string;
  updatedAt: string;
  inhabitantId: string;
  title: string;
  kind: CapabilityRequestKind;
  limitation: string;
  purpose: string;
  implementation: string;
  estimatedCost: string;
  permissions: string[];
  /** The bounded subset actually approved by an independent reviewer. */
  grantedPermissions?: string[];
  permissionPolicy?: string;
  risks: string[];
  research: string[];
  status: CapabilityRequestStatus;
  decision?: {
    at: string;
    reviewer: string;
    status: "approved" | "rejected" | "implemented";
    note: string;
    independent: boolean;
    grantedPermissions?: string[];
  };
  eventId: string;
}

export interface BudgetAccount {
  format: typeof CONTINUUM_BUDGET_PROTOCOL;
  version: string;
  id: string;
  inhabitantId: string;
  periodStart: string;
  periodEnd: string;
  tokenLimit: number;
  tokensUsed: number;
  usdLimit: number;
  usdUsed: number;
  status: "active" | "suspended";
  updatedAt: string;
}

export type ExperimentStatus = "running" | "completed" | "stopped";

/**
 * A host-owned bounded observation window. This is deliberately separate from
 * the rolling per-inhabitant budget: it measures spending from the moment the
 * operator starts the experiment and stops the runtime at a fixed ceiling,
 * regardless of what the model would prefer to do next.
 */
export interface ContinuumExperiment {
  format: typeof CONTINUUM_EXPERIMENT_PROTOCOL;
  version: string;
  id: string;
  status: ExperimentStatus;
  createdAt: string;
  startedAt: string;
  endsAt: string;
  stoppedAt?: string;
  durationHours: number;
  hardUsdLimit: number;
  startGlobalUsdUsed: number;
  startGlobalTokensUsed: number;
  stopReason?: string;
}

export interface ExperimentView {
  format: typeof CONTINUUM_EXPERIMENT_PROTOCOL;
  version: string;
  configuredHours: number;
  configuredUsdLimit: number;
  requireExperiment: boolean;
  active: boolean;
  experiment?: ContinuumExperiment;
  spentUsd: number;
  remainingUsd: number;
  elapsedSeconds: number;
  remainingSeconds: number;
  globalUsdUsed: number;
  globalUsdLimit: number;
}

export interface ContinuumState {
  format: "portzero.continuum/1";
  version: string;
  createdAt: string;
  updatedAt: string;
  eventCount: number;
  lastEventHash: string;
  globalTokenLimit: number;
  globalTokensUsed: number;
  globalUsdLimit: number;
  globalUsdUsed: number;
  /** Set once so a hard-cap overrun is recorded exactly once. */
  globalUsdLimitReached?: boolean;
  /** Operator overrides that survive a runtime restart. */
  providerWeights?: Record<string, number>;
  recoveryCount: number;
  restartCount: number;
}

export interface PublicInhabitant {
  id: string;
  name: string;
  status: InhabitantStatus;
  habitatId: string;
  createdAt: string;
  model: {
    provider: string;
    model: string;
  };
}

export interface PublicProject {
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

export interface PublicWorld {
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
  inhabitants: PublicInhabitant[];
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
  projects: PublicProject[];
  budgets: {
    global: {
      tokenLimit: number;
      tokensUsed: number;
      usdLimit: number;
      usdUsed: number;
    };
    inhabitants: {
      id: string;
      tokenLimit: number;
      tokensUsed: number;
      usdLimit: number;
      usdUsed: number;
    }[];
  };
  capabilityRequests: {
    id: string;
    inhabitantId: string;
    title: string;
    kind: CapabilityRequestKind;
    status: CapabilityRequestStatus;
    at: string;
  }[];
  recentEvents: {
    id: string;
    at: string;
    type: string;
    actor: string;
    subject?: string;
  }[];
  boundaries: {
    externalActions: number;
    externalAuthorized: number;
    activeLeases: number;
    publicReadOnly: boolean;
    modelAuthority: "none";
  };
}
