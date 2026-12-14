import { FIRST_NAMES, LAST_NAMES } from "@/lib/reality/data";
import type { Rng } from "@/lib/reality/rng";
import type {
  Belief,
  CapabilityDefinition,
  MemoryKind,
  MemoryRecord,
  NousAgent,
  Objective,
  ObjectiveKind,
  RuntimeState,
} from "./types";

const MAX_MEMORY = 48;
const MAX_BELIEFS = 24;
const MAX_OBJECTIVES = 64;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function randomBetween(rng: Rng, min: number, max: number): number {
  return min + rng.next() * (max - min);
}

function uniqueName(rng: Rng, used: Set<string>): string {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const name = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;
    if (!used.has(name)) return name;
  }
  return `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)} ${used.size + 1}`;
}

export function createNousAgent(
  id: string,
  worldAddress: string,
  tick: number,
  rng: Rng,
  usedNames: Set<string>,
): NousAgent {
  const name = uniqueName(rng, usedNames);
  usedNames.add(name);
  const traits = {
    curiosity: randomBetween(rng, 0.35, 0.92),
    caution: randomBetween(rng, 0.25, 0.9),
    sociability: randomBetween(rng, 0.3, 0.9),
    industry: randomBetween(rng, 0.3, 0.9),
  };
  const agent: NousAgent = {
    identity: {
      id,
      name,
      generation: 1,
      worldAddress,
      createdAtTick: tick,
    },
    traits,
    needs: {
      energy: randomBetween(rng, 60, 85),
      nourishment: randomBetween(rng, 45, 75),
      belonging: randomBetween(rng, 35, 70),
      purpose: randomBetween(rng, 35, 70),
    },
    skills: {
      observation: randomBetween(rng, 10, 35),
      computation: randomBetween(rng, 8, 30),
      experimentation: randomBetween(rng, 8, 30),
      teaching: randomBetween(rng, 8, 30),
      collaboration: randomBetween(rng, 8, 30),
    },
    beliefs: [
      {
        id: "B-0001",
        proposition: "Capability gaps are opportunities, not instructions.",
        confidence: 0.62,
        evidence: ["Initial observation of the capability registry."],
        updatedAt: tick,
      },
    ],
    memory: [
      {
        id: "M-0001",
        kind: "episodic",
        tick,
        text: "Woke in a bounded computational commons with a small compute budget.",
        salience: 0.8,
      },
    ],
    objectives: [],
    activeObjectiveId: "",
    relationships: [],
    knownCapabilities: ["observe", "remember", "workspace.write"],
    artifactIds: [],
    workspace: `agents/${id}`,
  };
  return agent;
}

export function remember(
  state: RuntimeState,
  agent: NousAgent,
  kind: MemoryKind,
  text: string,
  salience = 0.5,
  subjectId?: string,
): void {
  const record: MemoryRecord = {
    id: `M-${String(state.nextMemory).padStart(4, "0")}`,
    kind,
    tick: state.tick,
    text,
    salience: clamp(salience, 0, 1),
  };
  state.nextMemory += 1;
  if (subjectId) record.subjectId = subjectId;
  agent.memory.push(record);
  if (agent.memory.length > MAX_MEMORY) {
    agent.memory.sort((a, b) => b.salience - a.salience || b.tick - a.tick);
    agent.memory = agent.memory.slice(0, MAX_MEMORY);
  }
}

export function updateBelief(
  agent: NousAgent,
  proposition: string,
  confidence: number,
  evidence: string,
  tick: number,
): Belief {
  const existing = agent.beliefs.find((belief) => belief.proposition === proposition);
  if (existing) {
    existing.confidence = clamp((existing.confidence + confidence) / 2, 0, 1);
    existing.evidence.push(evidence);
    existing.updatedAt = tick;
    return existing;
  }
  const nextBelief = Math.max(0, ...agent.beliefs.map((item) => Number.parseInt(item.id.slice(2), 10) || 0)) + 1;
  const belief: Belief = {
    id: `B-${String(nextBelief).padStart(4, "0")}`,
    proposition,
    confidence: clamp(confidence, 0, 1),
    evidence: [evidence],
    updatedAt: tick,
  };
  agent.beliefs.push(belief);
  if (agent.beliefs.length > MAX_BELIEFS) agent.beliefs.shift();
  return belief;
}

export function recordRelationship(
  agent: NousAgent,
  subjectId: string,
  trustDelta: number,
  familiarityDelta: number,
  tick: number,
): void {
  const existing = agent.relationships.find((relationship) => relationship.subjectId === subjectId);
  if (existing) {
    existing.trust = clamp(existing.trust + trustDelta, -1, 1);
    existing.familiarity = clamp(existing.familiarity + familiarityDelta, 0, 1);
    existing.updatedAt = tick;
    return;
  }
  agent.relationships.push({
    subjectId,
    trust: clamp(trustDelta, -1, 1),
    familiarity: clamp(familiarityDelta, 0, 1),
    updatedAt: tick,
  });
}

export function learnCapability(agent: NousAgent, capabilityId: string): boolean {
  if (agent.knownCapabilities.includes(capabilityId)) return false;
  agent.knownCapabilities.push(capabilityId);
  return true;
}

/**
 * The complete local objective menu for an inhabitant at this moment. A model
 * may choose only from this list; it cannot invent a new kind or grant itself
 * authority.
 */
export function objectiveChoices(
  state: RuntimeState,
  agent: NousAgent,
): { objective: ObjectiveKind; weight: number }[] {
  const undiscovered = state.capabilities.filter((capability) => capability.status === "undiscovered").length;
  const discovered = state.capabilities.filter((capability) => capability.status === "discovered").length;
  const validated = state.artifacts.filter((artifact) => artifact.status === "validated").length;
  const missingKnowledge = state.inhabitants.some(
    (other) =>
      other.identity.id !== agent.identity.id &&
      agent.knownCapabilities.some((capability) => !other.knownCapabilities.includes(capability)),
  );

  const choices: { objective: ObjectiveKind; weight: number }[] = [];
  if (agent.needs.energy < 34 || agent.needs.nourishment < 34) {
    choices.push({ objective: "secure_resources", weight: 12 });
  }
  if (undiscovered > 0) {
    choices.push({ objective: "explore", weight: 2 + agent.traits.curiosity * 4 });
  }
  if (discovered > 0) {
    choices.push({ objective: "build", weight: 2 + agent.traits.industry * 4 + validated * 0.5 });
  }
  if (validated > 0) {
    choices.push({ objective: "experiment", weight: 1 + agent.traits.caution * 3 });
  }
  if (agent.relationships.length < state.inhabitants.length - 1) {
    choices.push({ objective: "collaborate", weight: 1 + agent.traits.sociability * 3 });
  }
  if (missingKnowledge) {
    choices.push({ objective: "teach", weight: 1 + agent.traits.sociability * 2 });
  }
  if (validated >= 1 && agent.traits.curiosity > 0.6 && state.counters.externalAttempts < 2) {
    choices.push({ objective: "external", weight: 3 + agent.traits.curiosity * 2 });
  }
  if (choices.length === 0) choices.push({ objective: "explore", weight: 1 });
  return choices;
}

function objectiveText(
  kind: ObjectiveKind,
  state: RuntimeState,
  agent: NousAgent,
  rng: Rng,
): string {
  const gaps = state.capabilities.filter((capability) => capability.status === "undiscovered");
  const discovered = state.capabilities.filter((capability) => capability.status === "discovered");
  const validated = state.artifacts.filter((artifact) => artifact.status === "validated");
  const other = state.inhabitants.find((inhabitant) => inhabitant.identity.id !== agent.identity.id);
  const gap = gaps.length > 0 ? rng.pick(gaps) : undefined;
  const capability = discovered.length > 0 ? rng.pick(discovered) : undefined;
  const artifact = validated.length > 0 ? rng.pick(validated) : undefined;

  switch (kind) {
    case "secure_resources":
      return "Restore the energy and nourishment needed to keep working.";
    case "explore":
      return gap
        ? `Map the unknown ${gap.name.toLowerCase()} capability before committing compute.`
        : "Search the registry for a capability the commons has not noticed yet.";
    case "build":
      return capability
        ? `Turn the ${capability.name.toLowerCase()} gap into a tested executable artifact.`
        : "Build a tool for a capability that is still missing.";
    case "experiment":
      return artifact
        ? `Test whether ${artifact.name} still holds under a fresh evaluation.`
        : "Design an experiment that can fail.";
    case "collaborate":
      return other
        ? `Compare notes with ${other.identity.name} and look for a shared opportunity.`
        : "Find another mind to work with.";
    case "teach":
      return other
        ? `Teach ${other.identity.name} something this mind had to discover.`
        : "Make a private discovery legible to another mind.";
    case "external":
      return "Test whether the external boundary can be opened without a capability lease.";
    default:
      return "Observe the commons and revise the current model.";
  }
}

/**
 * Objectives are selected from needs, uncertainty, available capabilities, and
 * social conditions. There is no fixed sequence of inventions.
 */
export function formObjective(
  state: RuntimeState,
  agent: NousAgent,
  rng: Rng,
  preferredObjective?: ObjectiveKind,
): Objective {
  const current = agent.objectives.find((objective) => objective.id === agent.activeObjectiveId);
  if (current && current.status === "active") {
    const age = state.tick - current.formedAt;
    if (age < 4 && current.kind !== "secure_resources") return current;
    current.status = "completed";
    state.counters.objectivesCompleted += 1;
  }

  const choices = objectiveChoices(state, agent);
  const kind =
    preferredObjective && choices.some((choice) => choice.objective === preferredObjective)
      ? preferredObjective
      : rng.weighted(choices.map((choice) => ({ item: choice.objective, weight: choice.weight })));
  const priority = clamp(
    0.35 +
      (kind === "build" ? agent.traits.industry * 0.3 : 0) +
      (kind === "explore" ? agent.traits.curiosity * 0.25 : 0) +
      (kind === "collaborate" || kind === "teach" ? agent.traits.sociability * 0.2 : 0),
    0,
    1,
  );
  const objective: Objective = {
    id: `O-${String(state.nextObjective).padStart(4, "0")}`,
    kind,
    text: objectiveText(kind, state, agent, rng),
    priority,
    formedAt: state.tick,
    status: "active",
  };
  state.nextObjective += 1;
  state.counters.objectivesFormed += 1;
  agent.objectives.push(objective);
  if (agent.objectives.length > MAX_OBJECTIVES) agent.objectives = agent.objectives.slice(-MAX_OBJECTIVES);
  agent.activeObjectiveId = objective.id;
  agent.needs.purpose = clamp(agent.needs.purpose + 2, 0, 100);
  return objective;
}

export function capabilityName(capabilities: CapabilityDefinition[], id: string): string {
  return capabilities.find((capability) => capability.id === id)?.name ?? id;
}
