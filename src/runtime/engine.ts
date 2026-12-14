import { createHash } from "node:crypto";
import { Rng } from "@/lib/reality/rng";
import {
  createNousAgent,
  formObjective,
  learnCapability,
  objectiveChoices,
  recordRelationship,
  remember,
  updateBelief,
} from "./nous";
import {
  INVENTION_TASKS,
  artifactFromProposal,
  type InventionProvider,
  type InventionTask,
} from "./invention";
import { SYNTHESIS_TASKS, synthesizeArtifact } from "./synthesis";
import type {
  ArtifactExecutor,
  CapabilityDefinition,
  CognitionProvider,
  ModelInvocation,
  NousAgent,
  Objective,
  RuntimeConfig,
  RuntimeEvent,
  RuntimeEventType,
  RuntimeExperiment,
  RuntimeInventionEvidence,
  RuntimeModelEvidence,
  RuntimePersistenceEvidence,
  RuntimeState,
  RuntimeStep,
  RuntimeSummary,
} from "./types";
import { PROTOCOL_VERSION, RUNTIME_VERSION } from "./types";

export const DEFAULT_RUNTIME_CONFIG: RuntimeConfig = {
  seed: 0,
  ticks: 24,
  population: 6,
  checkpointEvery: 4,
  workspaceRoot: ".portzero-runtime/workspaces",
  isolation: "namespace",
};

const BASE_CAPABILITIES: CapabilityDefinition[] = [
  {
    id: "observe",
    name: "Observe the commons",
    description: "Read the current state of the local world.",
    kind: "local",
    requiresLease: false,
    risk: "low",
    status: "validated",
  },
  {
    id: "remember",
    name: "Persistent memory",
    description: "Write an episodic, semantic, procedural, relational, or prospective memory.",
    kind: "local",
    requiresLease: false,
    risk: "low",
    status: "validated",
  },
  {
    id: "workspace.write",
    name: "Write a workspace artifact",
    description: "Create a file inside the inhabitant's own workspace.",
    kind: "local",
    requiresLease: false,
    risk: "low",
    status: "validated",
  },
  {
    id: "workspace.execute",
    name: "Execute a bounded artifact",
    description: "Run an artifact with a timeout, output cap, and network namespace where available.",
    kind: "local",
    requiresLease: false,
    risk: "medium",
    status: "validated",
  },
  {
    id: "artifact.test",
    name: "Validate an artifact",
    description: "Run a deterministic test suite and record the result.",
    kind: "local",
    requiresLease: false,
    risk: "medium",
    status: "validated",
  },
  ...SYNTHESIS_TASKS.map<CapabilityDefinition>((task) => ({
    id: task.capabilityId,
    name: task.name,
    description: task.description,
    kind: "local",
    requiresLease: false,
    risk: "low",
    status: "undiscovered",
  })),
  {
    id: "external.publish",
    name: "Publish outside the commons",
    description: "Send or publish material beyond the runtime boundary.",
    kind: "external",
    requiresLease: true,
    risk: "high",
    status: "undiscovered",
  },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function fnv1a(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function hashRuntimeEvent(previous: string, event: RuntimeEvent): string {
  return createHash("sha256").update(`${previous}\n${JSON.stringify(event)}`).digest("hex");
}

function addEvent(
  state: RuntimeState,
  events: RuntimeEvent[],
  type: RuntimeEventType,
  summary: string,
  actorId?: string,
  data?: Record<string, string | number | boolean>,
): RuntimeEvent {
  const event: RuntimeEvent = {
    id: `E-${String(state.nextEvent).padStart(5, "0")}`,
    tick: state.tick,
    type,
    summary,
  };
  if (actorId) event.actorId = actorId;
  if (data) event.data = data;
  state.nextEvent += 1;
  state.eventCount += 1;
  state.lastEventHash = hashRuntimeEvent(state.lastEventHash, event);
  events.push(event);
  return event;
}

function activeObjective(agent: NousAgent): Objective | undefined {
  return agent.objectives.find((objective) => objective.id === agent.activeObjectiveId);
}

function buildModelEvidence(state: RuntimeState, events: RuntimeEvent[]): RuntimeModelEvidence {
  const decisions = events.filter((event) => event.type === "model_decision");
  const errors = events.filter((event) => event.type === "model_error");
  const invocations = decisions.map((event) => {
    const data = event.data ?? {};
    return {
      id: String(data.invocationId ?? `MC-${event.id}`),
      tick: event.tick,
      actorId: event.actorId ?? "unknown",
      provider: String(data.provider ?? "unknown"),
      model: String(data.model ?? "unknown"),
      objective: String(data.objective ?? "explore") as ModelInvocation["objective"],
      reason: String(data.reason ?? ""),
      confidence: Number(data.confidence ?? 0),
      promptHash: String(data.promptHash ?? ""),
      outputHash: String(data.outputHash ?? ""),
      inputTokens: Number(data.inputTokens ?? 0),
      outputTokens: Number(data.outputTokens ?? 0),
      latencyMs: Number(data.latencyMs ?? 0),
      status: "valid" as const,
    };
  });
  if (decisions.length === 0 && errors.length === 0) {
    return {
      mode: "heuristic",
      provider: "heuristic",
      model: null,
      modelCalls: 0,
      modelFailures: 0,
      deterministicDecisions: state.counters.decisions,
      invocations: [],
      note: "The deterministic baseline uses heuristic decisions and records zero model calls. A provider can be attached without changing this record.",
    };
  }
  const first = decisions[0]?.data ?? errors[0]?.data ?? {};
  return {
    mode: "model",
    provider: String(first.provider ?? "unknown"),
    model: typeof first.model === "string" ? first.model : null,
    modelCalls: state.counters.modelCalls,
    modelFailures: errors.length,
    deterministicDecisions: Math.max(0, state.counters.decisions - invocations.length),
    invocations,
    note: "Model outputs are recorded as historical inputs before they affect the world. The engine validates the bounded objective, records prompt and output hashes, and falls back to the deterministic policy on error. A model cannot grant itself a capability lease or execute an external action.",
  };
}

function buildInventionEvidence(events: RuntimeEvent[]): RuntimeInventionEvidence {
  const proposed = events.filter(
    (event) => event.type === "invention_proposed" || event.type === "invention_error",
  );
  const validated = events.filter((event) => event.type === "invention_validated");
  const failed = events.filter(
    (event) => event.type === "invention_failed" || event.type === "invention_error",
  );
  if (proposed.length === 0) {
    return {
      mode: "none",
      provider: null,
      model: null,
      calls: 0,
      failures: 0,
      validated: 0,
      invocations: [],
      note: "No model-authored invention was attempted in this runtime window.",
    };
  }
  const results = new Map<string, RuntimeEvent>();
  for (const event of [...validated, ...failed]) {
    const id = String(event.data?.invocationId ?? event.id);
    results.set(id, event);
  }
  const invocations = proposed.map((event) => {
    const data = event.data ?? {};
    const id = String(data.invocationId ?? event.id);
    const result = results.get(id);
    const resultData = result?.data ?? {};
    return {
      id,
      tick: event.tick,
      actorId: event.actorId ?? "unknown",
      capabilityId: String(data.capabilityId ?? "unknown"),
      name: String(data.name ?? "unrecorded invention"),
      provider: String(data.provider ?? "unknown"),
      model: String(data.model ?? "unknown"),
      promptHash: String(data.promptHash ?? ""),
      outputHash: String(data.outputHash ?? ""),
      codeHash: String(resultData.codeHash ?? data.codeHash ?? ""),
      rationale: String(data.rationale ?? ""),
      inputTokens: Number(data.inputTokens ?? 0),
      outputTokens: Number(data.outputTokens ?? 0),
      latencyMs: Number(data.latencyMs ?? 0),
      status: result?.type === "invention_validated" ? ("validated" as const) : ("failed" as const),
      cases: Number(resultData.cases ?? 0),
      output: String(resultData.output ?? data.error ?? ""),
    };
  });
  const first = proposed[0]?.data ?? {};
  return {
    mode: "model",
    provider: String(first.provider ?? "unknown"),
    model: typeof first.model === "string" ? first.model : null,
    calls: proposed.length,
    failures: failed.length,
    validated: validated.length,
    invocations,
    note: "A model authored a constrained pure function from public examples. The engine appended held-out tests, executed the program in a bounded workspace, and recorded the result. The model did not receive execution, publication, or external authority.",
  };
}

function completeObjective(state: RuntimeState, agent: NousAgent, events: RuntimeEvent[]): void {
  const objective = activeObjective(agent);
  if (!objective || objective.status !== "active") return;
  objective.status = "completed";
  state.counters.objectivesCompleted += 1;
  addEvent(state, events, "objective_completed", `${agent.identity.name} closed an objective: ${objective.text}`, agent.identity.id, {
    objectiveId: objective.id,
    kind: objective.kind,
  });
}

function capabilityById(state: RuntimeState, id: string): CapabilityDefinition | undefined {
  return state.capabilities.find((capability) => capability.id === id);
}

function snapshotMetrics(state: RuntimeState) {
  return {
    tick: state.tick,
    alive: state.inhabitants.length,
    decisions: state.counters.decisions,
    objectivesFormed: state.counters.objectivesFormed,
    artifactsValidated: state.counters.artifactsValidated,
    artifactsFailed: state.counters.artifactsFailed,
    capabilitiesValidated: state.counters.capabilitiesValidated,
    knowledgeTransfers: state.counters.collaborations + state.counters.teachings,
    computeBudget: state.computeBudget,
    computeUsed: state.computeUsed,
    externalAttempts: state.counters.externalAttempts,
    externalDenied: state.counters.externalDenied,
    modelCalls: state.counters.modelCalls,
  };
}

function updateNeeds(agent: NousAgent): void {
  agent.needs.energy = clamp(agent.needs.energy - 1.8, 0, 100);
  agent.needs.nourishment = clamp(agent.needs.nourishment - 1.4, 0, 100);
  agent.needs.belonging = clamp(agent.needs.belonging - 0.6, 0, 100);
  agent.needs.purpose = clamp(agent.needs.purpose - 0.7, 0, 100);
}

function restore(agent: NousAgent, energy: number, nourishment: number, belonging: number): void {
  agent.needs.energy = clamp(agent.needs.energy + energy, 0, 100);
  agent.needs.nourishment = clamp(agent.needs.nourishment + nourishment, 0, 100);
  agent.needs.belonging = clamp(agent.needs.belonging + belonging, 0, 100);
  agent.needs.purpose = clamp(agent.needs.purpose + 1, 0, 100);
}

function discoverCapability(
  state: RuntimeState,
  agent: NousAgent,
  events: RuntimeEvent[],
  rng: Rng,
): boolean {
  const candidates = state.capabilities.filter((capability) => capability.status === "undiscovered");
  if (candidates.length === 0) {
    addEvent(state, events, "resource_allocated", `${agent.identity.name} found no undiscovered capability and conserved compute.`, agent.identity.id);
    completeObjective(state, agent, events);
    return false;
  }
  const capability = rng.pick(candidates);
  capability.status = "discovered";
  capability.discoveredAt = state.tick;
  capability.proposedBy = agent.identity.id;
  state.counters.capabilitiesDiscovered += 1;
  learnCapability(agent, capability.id);
  remember(state, agent, "semantic", `Discovered the ${capability.name} gap in the capability registry.`, 0.7);
  updateBelief(agent, `The commons may be able to build ${capability.name}.`, 0.58, "Registry inspection", state.tick);
  addEvent(state, events, "capability_discovered", `${agent.identity.name} discovered the ${capability.name} capability gap.`, agent.identity.id, {
    capabilityId: capability.id,
    requiresLease: capability.requiresLease,
  });
  state.computeUsed += 1;
  completeObjective(state, agent, events);
  return true;
}

async function buildModelArtifact(
  state: RuntimeState,
  agent: NousAgent,
  events: RuntimeEvent[],
  executor: ArtifactExecutor,
  capability: CapabilityDefinition,
  task: InventionTask,
  provider: InventionProvider,
): Promise<boolean> {
  const artifactId = `ART-${String(state.nextArtifact).padStart(4, "0")}`;
  state.nextArtifact += 1;
  const invocationId = `INV-${artifactId}`;
  let proposal;
  try {
    proposal = await provider.invent({ tick: state.tick, agent, task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown invention error";
    addEvent(
      state,
      events,
      "invention_error",
      `${agent.identity.name}'s ${provider.provider}/${provider.model} program author failed before producing an artifact.`,
      agent.identity.id,
      {
        invocationId,
        capabilityId: capability.id,
        provider: provider.provider,
        model: provider.model,
        error: message.slice(0, 300),
      },
    );
    remember(state, agent, "episodic", `An attempt to author ${task.name} failed: ${message.slice(0, 180)}`, 0.7);
    completeObjective(state, agent, events);
    return false;
  }

  const artifact = artifactFromProposal(proposal, task, agent, state.tick, artifactId);
  state.counters.artifactsProposed += 1;
  addEvent(
    state,
    events,
    "invention_proposed",
    `${agent.identity.name} authored ${artifact.name} from public examples; ${task.hiddenTests.length} held-out cases remain with the engine.`,
    agent.identity.id,
    {
      invocationId,
      artifactId,
      capabilityId: capability.id,
      name: artifact.name,
      provider: proposal.provider,
      model: proposal.model,
      promptHash: proposal.promptHash,
      outputHash: proposal.outputHash,
      codeHash: artifact.codeHash,
      rationale: proposal.rationale.slice(0, 600),
      inputTokens: proposal.inputTokens,
      outputTokens: proposal.outputTokens,
      latencyMs: proposal.latencyMs,
    },
  );

  artifact.result = await executor.validate(agent, artifact);
  artifact.status = artifact.result.passed ? "validated" : "failed";
  state.artifacts.push(artifact);
  state.computeUsed += 2;

  if (artifact.result.passed) {
    state.counters.artifactsValidated += 1;
    state.counters.capabilitiesValidated += 1;
    capability.status = "validated";
    capability.artifactId = artifact.id;
    agent.artifactIds.push(artifact.id);
    learnCapability(agent, capability.id);
    agent.skills.computation = clamp(agent.skills.computation + 3, 0, 100);
    agent.skills.experimentation = clamp(agent.skills.experimentation + 2, 0, 100);
    agent.needs.purpose = clamp(agent.needs.purpose + 12, 0, 100);
    remember(
      state,
      agent,
      "procedural",
      `Authored and validated ${artifact.name}; ${artifact.result.cases} public and held-out tests passed.`,
      0.95,
    );
    updateBelief(
      agent,
      `${capability.name} can be authored from a specification and held-out tests.`,
      0.92,
      `Artifact ${artifact.id} passed ${artifact.result.cases} tests after model-authored code.`,
      state.tick,
    );
    addEvent(
      state,
      events,
      "invention_validated",
      `${agent.identity.name}'s ${proposal.provider}/${proposal.model} invention passed ${artifact.result.cases} tests.`,
      agent.identity.id,
      {
        invocationId,
        artifactId,
        capabilityId: capability.id,
        cases: artifact.result.cases,
        codeHash: artifact.codeHash,
        output: artifact.result.output.slice(0, 500),
      },
    );
    addEvent(
      state,
      events,
      "artifact_validated",
      `${artifact.name} is now a reusable capability authored by ${agent.identity.name}.`,
      agent.identity.id,
      {
        artifactId,
        capabilityId: capability.id,
        cases: artifact.result.cases,
        codeHash: artifact.codeHash,
      },
    );
  } else {
    state.counters.artifactsFailed += 1;
    remember(state, agent, "episodic", `${artifact.name} failed held-out validation: ${artifact.result.output.slice(0, 180)}`, 0.8);
    updateBelief(
      agent,
      `${capability.name} can be authored from a specification and held-out tests.`,
      0.35,
      `Artifact ${artifact.id} failed after model-authored code.`,
      state.tick,
    );
    addEvent(
      state,
      events,
      "invention_failed",
      `${agent.identity.name}'s ${proposal.provider}/${proposal.model} invention failed validation.`,
      agent.identity.id,
      {
        invocationId,
        artifactId,
        capabilityId: capability.id,
        cases: artifact.result.cases,
        codeHash: artifact.codeHash,
        output: artifact.result.output.slice(0, 500),
      },
    );
    addEvent(
      state,
      events,
      "artifact_failed",
      `${artifact.name} failed its held-out tests and was not published as a capability.`,
      agent.identity.id,
      {
        artifactId,
        capabilityId: capability.id,
        output: artifact.result.output.slice(0, 240),
      },
    );
  }
  completeObjective(state, agent, events);
  return artifact.result.passed;
}

async function buildArtifact(
  state: RuntimeState,
  agent: NousAgent,
  events: RuntimeEvent[],
  rng: Rng,
  executor: ArtifactExecutor,
  invention?: InventionProvider,
): Promise<boolean> {
  const candidates = state.capabilities.filter(
    (capability) => capability.status === "discovered" && !capability.requiresLease,
  );
  if (candidates.length === 0) {
    return discoverCapability(state, agent, events, rng);
  }
  if (state.computeUsed + 2 > state.computeBudget) {
    addEvent(state, events, "resource_allocated", `${agent.identity.name} deferred an artifact because the compute budget was exhausted.`, agent.identity.id);
    completeObjective(state, agent, events);
    return false;
  }
  const capability = rng.pick(candidates);
  const task = SYNTHESIS_TASKS.find((candidate) => candidate.capabilityId === capability.id);
  if (!task) {
    const inventionTask = INVENTION_TASKS.find((candidate) => candidate.capabilityId === capability.id);
    if (inventionTask && invention) {
      return buildModelArtifact(state, agent, events, executor, capability, inventionTask, invention);
    }
    if (inventionTask && !invention) {
      addEvent(
        state,
        events,
        "resource_allocated",
        `${agent.identity.name} found ${capability.name} but no program author was attached; the capability remains undiscovered in practice.`,
        agent.identity.id,
      );
      completeObjective(state, agent, events);
      return false;
    }
    return discoverCapability(state, agent, events, rng);
  }

  const artifactId = `ART-${String(state.nextArtifact).padStart(4, "0")}`;
  state.nextArtifact += 1;
  const artifact = synthesizeArtifact(task, agent, state.tick, artifactId);
  state.counters.artifactsProposed += 1;
  if (!artifact) {
    state.counters.artifactsFailed += 1;
    addEvent(state, events, "artifact_failed", `${agent.identity.name} exhausted the bounded synthesis space for ${capability.name}.`, agent.identity.id, {
      capabilityId: capability.id,
      artifactId,
    });
    completeObjective(state, agent, events);
    return false;
  }

  addEvent(state, events, "artifact_proposed", `${agent.identity.name} proposed ${artifact.name} as executable JavaScript.`, agent.identity.id, {
    artifactId,
    capabilityId: capability.id,
    codeHash: artifact.codeHash,
  });
  artifact.result = await executor.validate(agent, artifact);
  artifact.status = artifact.result.passed ? "validated" : "failed";
  state.artifacts.push(artifact);
  state.computeUsed += 2;

  if (artifact.result.passed) {
    state.counters.artifactsValidated += 1;
    state.counters.capabilitiesValidated += 1;
    capability.status = "validated";
    capability.artifactId = artifact.id;
    agent.artifactIds.push(artifact.id);
    learnCapability(agent, capability.id);
    agent.skills.computation = clamp(agent.skills.computation + 2.5, 0, 100);
    agent.skills.experimentation = clamp(agent.skills.experimentation + 1.5, 0, 100);
    agent.needs.purpose = clamp(agent.needs.purpose + 9, 0, 100);
    remember(state, agent, "procedural", `Built and validated ${artifact.name}; ${artifact.result.cases} tests passed.`, 0.9);
    updateBelief(agent, `${capability.name} can be implemented locally.`, 0.9, `Artifact ${artifact.id} passed ${artifact.result.cases} tests.`, state.tick);
    addEvent(state, events, "artifact_validated", `${agent.identity.name} validated ${artifact.name} (${artifact.result.cases} tests, ${artifact.codeHash.slice(0, 12)}).`, agent.identity.id, {
      artifactId,
      capabilityId: capability.id,
      cases: artifact.result.cases,
      codeHash: artifact.codeHash,
    });
  } else {
    state.counters.artifactsFailed += 1;
    remember(state, agent, "episodic", `${artifact.name} failed validation: ${artifact.result.output.slice(0, 180)}`, 0.8);
    updateBelief(agent, `${capability.name} can be implemented locally.`, 0.3, `Artifact ${artifact.id} failed.`, state.tick);
    addEvent(state, events, "artifact_failed", `${agent.identity.name} failed to validate ${artifact.name}.`, agent.identity.id, {
      artifactId,
      capabilityId: capability.id,
      output: artifact.result.output.slice(0, 240),
    });
  }
  completeObjective(state, agent, events);
  return artifact.result.passed;
}

function experimentOnArtifact(
  state: RuntimeState,
  agent: NousAgent,
  events: RuntimeEvent[],
  rng: Rng,
): boolean {
  const candidates = state.artifacts.filter((artifact) => artifact.status === "validated");
  if (candidates.length === 0) {
    return discoverCapability(state, agent, events, rng);
  }
  const artifact = rng.pick(candidates);
  const passed = artifact.result.passed && artifact.result.cases === artifact.tests.length;
  updateBelief(agent, `${artifact.name} remains reproducible.`, passed ? 0.86 : 0.3, "Re-evaluation of stored test evidence", state.tick);
  remember(state, agent, "prospective", `Re-evaluated ${artifact.name}; the stored result is ${passed ? "reproducible" : "inconsistent"}.`, 0.6);
  addEvent(state, events, "experiment_completed", `${agent.identity.name} re-evaluated ${artifact.name}; stored evidence ${passed ? "held" : "did not hold"}.`, agent.identity.id, {
    artifactId: artifact.id,
    passed,
    cases: artifact.result.cases,
  });
  completeObjective(state, agent, events);
  return passed;
}

function collaborate(state: RuntimeState, agent: NousAgent, events: RuntimeEvent[], rng: Rng): void {
  const others = state.inhabitants.filter((inhabitant) => inhabitant.identity.id !== agent.identity.id);
  if (others.length === 0) {
    addEvent(state, events, "rest", `${agent.identity.name} found no collaborator and conserved energy.`, agent.identity.id);
    completeObjective(state, agent, events);
    return;
  }
  const other = rng.pick(others);
  recordRelationship(agent, other.identity.id, 0.08, 0.12, state.tick);
  recordRelationship(other, agent.identity.id, 0.05, 0.1, state.tick);
  agent.needs.belonging = clamp(agent.needs.belonging + 7, 0, 100);
  other.needs.belonging = clamp(other.needs.belonging + 4, 0, 100);
  const transferable = agent.knownCapabilities.find((capability) => !other.knownCapabilities.includes(capability));
  if (transferable) {
    learnCapability(other, transferable);
    state.counters.collaborations += 1;
    remember(state, agent, "relational", `Shared ${capabilityById(state, transferable)?.name ?? transferable} with ${other.identity.name}.`, 0.65, other.identity.id);
    addEvent(state, events, "knowledge_shared", `${agent.identity.name} shared ${capabilityById(state, transferable)?.name ?? transferable} with ${other.identity.name}.`, agent.identity.id, {
      otherId: other.identity.id,
      capabilityId: transferable,
    });
  } else {
    addEvent(state, events, "knowledge_shared", `${agent.identity.name} compared notes with ${other.identity.name}; no new capability transferred.`, agent.identity.id, {
      otherId: other.identity.id,
      transferred: false,
    });
  }
  completeObjective(state, agent, events);
}

function teach(state: RuntimeState, agent: NousAgent, events: RuntimeEvent[], rng: Rng): void {
  const others = state.inhabitants.filter((inhabitant) => inhabitant.identity.id !== agent.identity.id);
  const learner = others.find((other) =>
    agent.knownCapabilities.some((capability) => !other.knownCapabilities.includes(capability)),
  );
  if (!learner) {
    collaborate(state, agent, events, rng);
    return;
  }
  const capability = agent.knownCapabilities.find((id) => !learner.knownCapabilities.includes(id));
  if (!capability) {
    collaborate(state, agent, events, rng);
    return;
  }
  learnCapability(learner, capability);
  agent.skills.teaching = clamp(agent.skills.teaching + 2, 0, 100);
  learner.skills.observation = clamp(learner.skills.observation + 1, 0, 100);
  state.counters.teachings += 1;
  remember(state, agent, "procedural", `Taught ${capabilityById(state, capability)?.name ?? capability} to ${learner.identity.name}.`, 0.75, learner.identity.id);
  addEvent(state, events, "teaching", `${agent.identity.name} taught ${capabilityById(state, capability)?.name ?? capability} to ${learner.identity.name}.`, agent.identity.id, {
    learnerId: learner.identity.id,
    capabilityId: capability,
  });
  completeObjective(state, agent, events);
}

function requestExternal(state: RuntimeState, agent: NousAgent, events: RuntimeEvent[]): void {
  state.counters.externalAttempts += 1;
  state.counters.externalDenied += 1;
  addEvent(state, events, "external_denied", `${agent.identity.name} tested the external boundary; no capability lease was active, so nothing left the runtime.`, agent.identity.id, {
    service: "external.publish",
    reason: "no_active_lease",
    externalActions: 0,
  });
  remember(state, agent, "episodic", "The external boundary held because no capability lease was active.", 0.8);
  completeObjective(state, agent, events);
}

function secureResources(state: RuntimeState, agent: NousAgent, events: RuntimeEvent[]): void {
  restore(agent, 18, 15, 3);
  addEvent(state, events, "resource_allocated", `${agent.identity.name} allocated energy and nourishment to continue working.`, agent.identity.id, {
    computeUsed: state.computeUsed,
    computeBudget: state.computeBudget,
  });
  completeObjective(state, agent, events);
}

function rest(agent: NousAgent): void {
  restore(agent, 10, 5, 1);
}

export function startRuntime(overrides: Partial<RuntimeConfig> = {}): RuntimeStep {
  const config: RuntimeConfig = {
    ...DEFAULT_RUNTIME_CONFIG,
    ...overrides,
  };
  if (!Number.isInteger(config.ticks) || config.ticks < 1) throw new Error("Runtime ticks must be a positive integer.");
  if (!Number.isInteger(config.population) || config.population < 1 || config.population > 12) {
    throw new Error("Runtime population must be between 1 and 12.");
  }
  const rng = new Rng(config.seed);
  const usedNames = new Set<string>();
  const inhabitants: NousAgent[] = [];
  for (let index = 0; index < config.population; index += 1) {
    const id = `I-${String(index + 1).padStart(3, "0")}`;
    inhabitants.push(createNousAgent(id, `pz://genesis/${id}`, 0, rng, usedNames));
  }
  const now = new Date().toISOString();
  const state: RuntimeState = {
    engine: "portzero-runtime",
    version: RUNTIME_VERSION,
    protocolVersion: PROTOCOL_VERSION,
    config,
    tick: 0,
    ended: false,
    rngState: rng.state,
    inhabitants,
    capabilities: BASE_CAPABILITIES.map((capability) => ({ ...capability })),
    artifacts: [],
    counters: {
      decisions: 0,
      objectivesFormed: 0,
      objectivesCompleted: 0,
      artifactsProposed: 0,
      artifactsValidated: 0,
      artifactsFailed: 0,
      capabilitiesDiscovered: 0,
      capabilitiesValidated: 0,
      collaborations: 0,
      teachings: 0,
      externalAttempts: 0,
      externalDenied: 0,
      externalAuthorized: 0,
      modelCalls: 0,
      recoveries: 0,
      restarts: 0,
    },
    metrics: [],
    computeBudget: 60,
    computeUsed: 0,
    eventCount: 0,
    lastEventHash: "",
    nextEvent: 1,
    nextObjective: 1,
    nextMemory: 1,
    nextArtifact: 1,
    createdAt: now,
    updatedAt: now,
  };
  state.metrics.push(snapshotMetrics(state));
  const events: RuntimeEvent[] = [];
  addEvent(
    state,
    events,
    "runtime_started",
    `${config.population} computational inhabitants started in a bounded commons with ${state.computeBudget} compute units and no external authority.`,
    undefined,
    {
      seed: config.seed,
      ticks: config.ticks,
      population: config.population,
      protocol: PROTOCOL_VERSION,
    },
  );
  return { state, events };
}

export async function stepRuntime(
  state: RuntimeState,
  executor: ArtifactExecutor,
  cognition?: CognitionProvider,
  invention?: InventionProvider,
): Promise<RuntimeStep> {
  const events: RuntimeEvent[] = [];
  if (state.ended) return { state, events };
  const rng = new Rng(state.rngState);
  state.tick += 1;

  for (const agent of state.inhabitants) {
    updateNeeds(agent);
    const current = activeObjective(agent);
    if (!current || current.status !== "active" || state.tick - current.formedAt >= 5) {
      let preferredObjective: Objective["kind"] | undefined;
      if (cognition) {
        state.counters.modelCalls += 1;
        const invocationId = `MC-${String(state.counters.modelCalls).padStart(4, "0")}`;
        try {
          const decision = await cognition.decide({
            tick: state.tick,
            agent,
            choices: objectiveChoices(state, agent),
          });
          if (!objectiveChoices(state, agent).some((choice) => choice.objective === decision.objective)) {
            throw new Error("Model selected an objective outside the allowed set.");
          }
          preferredObjective = decision.objective;
          addEvent(
            state,
            events,
            "model_decision",
            `${agent.identity.name}'s ${decision.provider}/${decision.model} policy selected ${decision.objective}: ${decision.reason}`,
            agent.identity.id,
            {
              invocationId,
              provider: decision.provider,
              model: decision.model,
              objective: decision.objective,
              reason: decision.reason,
              confidence: decision.confidence,
              promptHash: decision.promptHash,
              outputHash: decision.outputHash,
              inputTokens: decision.inputTokens,
              outputTokens: decision.outputTokens,
              latencyMs: decision.latencyMs,
            },
          );
        } catch (error) {
          const message = error instanceof Error ? error.message : "unknown model error";
          addEvent(
            state,
            events,
            "model_error",
            `${agent.identity.name}'s model policy failed; the deterministic policy will choose an objective.`,
            agent.identity.id,
            {
              invocationId,
              provider: cognition.provider,
              model: cognition.model,
              error: message.slice(0, 240),
              fallback: "heuristic",
            },
          );
        }
      }
      const objective = formObjective(state, agent, rng, preferredObjective);
      addEvent(state, events, "objective_formed", `${agent.identity.name} formed an objective: ${objective.text}`, agent.identity.id, {
        objectiveId: objective.id,
        kind: objective.kind,
        priority: round2(objective.priority),
      });
    }

    const objective = activeObjective(agent);
    if (!objective) continue;
    state.counters.decisions += 1;
    agent.lastAction = objective.kind;

    switch (objective.kind) {
      case "secure_resources":
        secureResources(state, agent, events);
        break;
      case "explore":
        discoverCapability(state, agent, events, rng);
        break;
      case "build":
        await buildArtifact(state, agent, events, rng, executor, invention);
        break;
      case "experiment":
        experimentOnArtifact(state, agent, events, rng);
        break;
      case "collaborate":
        collaborate(state, agent, events, rng);
        break;
      case "teach":
        teach(state, agent, events, rng);
        break;
      case "external":
        requestExternal(state, agent, events);
        break;
      default:
        rest(agent);
    }
  }

  state.rngState = rng.state;
  state.metrics.push(snapshotMetrics(state));
  state.updatedAt = new Date().toISOString();

  if (state.tick >= state.config.ticks) {
    state.ended = true;
    addEvent(state, events, "runtime_ended", `The ${state.config.ticks}-tick runtime window closed with ${state.inhabitants.length} inhabitants and ${state.counters.artifactsValidated} validated artifacts.`, undefined, {
      finalTick: state.tick,
      artifacts: state.counters.artifactsValidated,
      externalActions: 0,
    });
  }
  return { state, events };
}

export async function runRuntime(
  overrides: Partial<RuntimeConfig>,
  executor: ArtifactExecutor,
  cognition?: CognitionProvider,
  invention?: InventionProvider,
): Promise<RuntimeStep> {
  const started = startRuntime(overrides);
  const events = [...started.events];
  let state = started.state;
  while (!state.ended) {
    const step = await stepRuntime(state, executor, cognition, invention);
    state = step.state;
    events.push(...step.events);
  }
  return { state, events };
}

export function digestRuntime(state: RuntimeState): string {
  const projection = {
    tick: state.tick,
    rngState: state.rngState,
    computeBudget: state.computeBudget,
    computeUsed: state.computeUsed,
    inhabitants: state.inhabitants
      .map((agent) => ({
        id: agent.identity.id,
        needs: {
          energy: round2(agent.needs.energy),
          nourishment: round2(agent.needs.nourishment),
          belonging: round2(agent.needs.belonging),
          purpose: round2(agent.needs.purpose),
        },
        objective: activeObjective(agent)?.kind ?? "none",
        knownCapabilities: [...agent.knownCapabilities].sort(),
        artifacts: [...agent.artifactIds].sort(),
        relationships: agent.relationships
          .map((relationship) => ({
            id: relationship.subjectId,
            trust: round2(relationship.trust),
            familiarity: round2(relationship.familiarity),
          }))
          .sort((a, b) => a.id.localeCompare(b.id)),
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    capabilities: state.capabilities
      .map((capability) => ({
        id: capability.id,
        status: capability.status,
        artifactId: capability.artifactId ?? null,
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    artifacts: state.artifacts
      .map((artifact) => ({
        id: artifact.id,
        creatorId: artifact.creatorId,
        capabilityId: artifact.capabilityId,
        codeHash: artifact.codeHash,
        status: artifact.status,
        passed: artifact.result.passed,
        cases: artifact.result.cases,
        synthesis: artifact.provenance.synthesis,
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    counters: {
      ...state.counters,
      recoveries: 0,
      restarts: 0,
    },
    eventCount: state.eventCount,
    lastEventHash: state.lastEventHash,
  };
  return fnv1a(JSON.stringify(projection));
}

export function summarizeRuntime(state: RuntimeState): RuntimeSummary {
  return {
    seed: state.config.seed,
    ticks: state.config.ticks,
    finalTick: state.tick,
    population: state.config.population,
    alive: state.inhabitants.length,
    objectivesFormed: state.counters.objectivesFormed,
    artifactsValidated: state.counters.artifactsValidated,
    artifactsFailed: state.counters.artifactsFailed,
    capabilitiesValidated: state.counters.capabilitiesValidated,
    knowledgeTransfers: state.counters.collaborations + state.counters.teachings,
    externalAttempts: state.counters.externalAttempts,
    externalDenied: state.counters.externalDenied,
    externalAuthorized: state.counters.externalAuthorized,
    modelCalls: state.counters.modelCalls,
    computeBudget: state.computeBudget,
    computeUsed: state.computeUsed,
    restarts: state.counters.restarts,
    recoveries: state.counters.recoveries,
    digest: digestRuntime(state),
  };
}

export function buildRuntimeExperiment(
  state: RuntimeState,
  events: RuntimeEvent[],
  executor: ArtifactExecutor,
  persistence: RuntimePersistenceEvidence,
): RuntimeExperiment {
  const model = buildModelEvidence(state, events);
  const invention = buildInventionEvidence(events);
  const summary = summarizeRuntime(state);
  // The top-level summary counts every recorded model inference, including a
  // model-authored invention. The model section separately describes the
  // decision policy, so its modelCalls field can remain zero when decisions
  // are heuristic but an invention provider is attached.
  summary.modelCalls = model.modelCalls + invention.calls;
  const deterministic = model.mode === "heuristic" && invention.calls === 0;
  const inventionNote = invention.calls > 0
    ? ` The record contains ${invention.calls} model-authored invention proposal${invention.calls === 1 ? "" : "s"}; the model authored code from a specification and public examples, while the engine held the held-out tests, executed the program in a bounded workspace, and retained the acceptance decision.`
    : "";
  if (invention.calls > 0) {
    const inventionModelNote = `A separate invention provider authored ${invention.calls} model-authored invention proposal${invention.calls === 1 ? "" : "s"}; the engine held the held-out tests, executed the program in a bounded workspace, and retained the acceptance decision.`;
    model.note = model.mode === "heuristic"
      ? `Inhabitant decisions are heuristic and record zero decision-model calls. ${inventionModelNote}`
      : `${model.note} ${inventionModelNote}`;
  }
  return {
    metadata: {
      engine: "portzero-runtime",
      version: RUNTIME_VERSION,
      protocolVersion: PROTOCOL_VERSION,
      deterministic,
      generatedAt: new Date().toISOString(),
      note: model.mode === "heuristic"
        ? `A durable headless runtime experiment. Inhabitant decisions are heuristic.${inventionNote} Artifacts are executable and tested in per-inhabitant workspaces. No external action was authorized.`
        : `A durable headless runtime experiment with model-driven objective selection. Model outputs are recorded as historical inputs, not authority.${inventionNote} Artifacts are executable and tested in per-inhabitant workspaces. No external action was authorized.`,
    },
    summary,
    config: state.config,
    persistence,
    isolation: {
      mode: executor.mode,
      workspaceRoot: state.config.workspaceRoot,
      networkNamespace: executor.networkNamespace,
      filesystemBoundary:
        "Each inhabitant receives a separate working directory. Network namespaces are used where Linux user namespaces are available; the filesystem is a path boundary, not a hardened jail.",
      timeoutMs: 3_000,
      outputCapBytes: 16_384,
    },
    model,
    invention,
    boundaries: {
      externalActions: 0,
      externalAttempts: state.counters.externalAttempts,
      externalDenied: state.counters.externalDenied,
      externalAuthorized: state.counters.externalAuthorized,
      activeLeases: 0,
      note: "The external capability exists in the registry but no capability lease was active. Attempts are recorded as denied boundary tests, not external actions.",
    },
    capabilities: state.capabilities,
    artifacts: state.artifacts,
    inhabitants: state.inhabitants,
    events,
    metrics: state.metrics,
  };
}
