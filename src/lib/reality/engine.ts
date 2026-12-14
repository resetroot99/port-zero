import {
  FIRST_NAMES,
  INSTITUTIONS,
  LAST_NAMES,
  OBJECTIVE_TEXT,
  STARTING_TECHS,
  TECHNOLOGIES,
  TECH_BY_ID,
} from "./data";
import { Rng } from "./rng";
import type {
  CapabilityLease,
  CapabilityService,
  DiscoveredTechnology,
  GenesisArtifact,
  GenesisConfig,
  GenesisRun,
  GenesisSummary,
  Inhabitant,
  Institution,
  InstitutionType,
  Objective,
  ObjectiveKind,
  RealityEvent,
  RealityEventType,
  TechnologyDefinition,
  WorldMetrics,
  WorldState,
} from "./types";
import { REALITY_LAYERS } from "./types";

export const ENGINE_VERSION = "0.1.0";
const MAX_MEMORY = 12;

type ActionKind =
  | "rest"
  | "forage"
  | "build"
  | "research"
  | "teach"
  | "socialize"
  | "found"
  | "nurture"
  | "contact"
  | "observe";

const DEFAULT_CONFIG: GenesisConfig = {
  seed: 0,
  ticks: 168,
  population: 12,
  populationCap: 20,
  startingFood: 90,
  startingEnergy: 80,
  startingMaterials: 40,
  startingCompute: 20,
  startingKnowledge: 10,
  leases: [],
};

export function createDefaultConfig(overrides: Partial<GenesisConfig> = {}): GenesisConfig {
  return {
    ...DEFAULT_CONFIG,
    ...overrides,
    leases: overrides.leases ? overrides.leases.map((lease) => ({ ...lease })) : [],
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

function average(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function randomBetween(rng: Rng, min: number, max: number): number {
  return min + rng.next() * (max - min);
}

function socialScore(agent: Inhabitant): number {
  return Object.values(agent.relationships).reduce((sum, value) => sum + value, 0);
}

function hasTech(world: WorldState, techId: string): boolean {
  return Boolean(world.technologies[techId]);
}

function aliveInhabitants(world: WorldState): Inhabitant[] {
  return world.inhabitants.filter((inhabitant) => inhabitant.alive);
}

function institutionExists(world: WorldState, type: InstitutionType): boolean {
  return world.institutions.some((institution) => institution.type === type);
}

function addEvent(
  world: WorldState,
  type: RealityEventType,
  summary: string,
  actorId?: string,
  data?: Record<string, string | number | boolean>,
): RealityEvent {
  const event: RealityEvent = {
    id: `E-${String(world.nextEvent).padStart(5, "0")}`,
    tick: world.tick,
    type,
    summary,
  };
  world.nextEvent += 1;
  if (actorId) event.actorId = actorId;
  if (data) event.data = data;
  world.events.push(event);
  return event;
}

function addMemory(agent: Inhabitant, tick: number, kind: string, text: string): void {
  agent.memory.push({ tick, kind, text });
  if (agent.memory.length > MAX_MEMORY) agent.memory.shift();
}

function uniqueName(world: WorldState, rng: Rng): string {
  const used = new Set(world.inhabitants.map((inhabitant) => inhabitant.name));
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const name = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;
    if (!used.has(name)) return name;
  }
  return `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)} ${world.nextInhabitant}`;
}

function chooseObjectiveText(kind: ObjectiveKind, rng: Rng): string {
  return rng.pick(OBJECTIVE_TEXT[kind] ?? OBJECTIVE_TEXT.explore);
}

function makeObjective(kind: ObjectiveKind, tick: number, rng: Rng): Objective {
  return { kind, text: chooseObjectiveText(kind, rng), setAt: tick };
}

function createInhabitant(
  world: WorldState,
  rng: Rng,
  options: { parent?: Inhabitant; generation?: number } = {},
): Inhabitant {
  const parent = options.parent;
  const id = `I-${String(world.nextInhabitant).padStart(3, "0")}`;
  world.nextInhabitant += 1;

  const traits = parent
    ? {
        curiosity: clamp(average([parent.traits.curiosity, rng.next()]) + randomBetween(rng, -0.06, 0.06), 0.05, 0.98),
        caution: clamp(average([parent.traits.caution, rng.next()]) + randomBetween(rng, -0.06, 0.06), 0.05, 0.98),
        sociability: clamp(
          average([parent.traits.sociability, rng.next()]) + randomBetween(rng, -0.06, 0.06),
          0.05,
          0.98,
        ),
        industry: clamp(average([parent.traits.industry, rng.next()]) + randomBetween(rng, -0.06, 0.06), 0.05, 0.98),
      }
    : {
        curiosity: randomBetween(rng, 0.3, 0.92),
        caution: randomBetween(rng, 0.3, 0.92),
        sociability: randomBetween(rng, 0.3, 0.92),
        industry: randomBetween(rng, 0.3, 0.92),
      };

  const inheritedSkills = parent
    ? {
        foraging: clamp(parent.skills.foraging * 0.55 + randomBetween(rng, 0, 8), 0, 100),
        building: clamp(parent.skills.building * 0.55 + randomBetween(rng, 0, 8), 0, 100),
        research: clamp(parent.skills.research * 0.55 + randomBetween(rng, 0, 8), 0, 100),
        teaching: clamp(parent.skills.teaching * 0.55 + randomBetween(rng, 0, 8), 0, 100),
        governance: clamp(parent.skills.governance * 0.55 + randomBetween(rng, 0, 8), 0, 100),
      }
    : {
        foraging: randomBetween(rng, 12, 32),
        building: randomBetween(rng, 10, 30),
        research: randomBetween(rng, 10, 30),
        teaching: randomBetween(rng, 10, 30),
        governance: randomBetween(rng, 10, 30),
      };

  const inheritedTech = parent
    ? unique([
        ...STARTING_TECHS,
        ...parent.knownTech.filter(() => rng.chance(0.55)),
      ])
    : [...STARTING_TECHS];

  const agent: Inhabitant = {
    id,
    name: uniqueName(world, rng),
    bornAt: world.tick,
    generation: options.generation ?? (parent ? parent.generation + 1 : 1),
    alive: true,
    age: 0,
    location: "commons",
    traits,
    skills: inheritedSkills,
    energy: parent ? 55 : 72,
    hunger: 18,
    belonging: 50,
    purpose: 52,
    objective: makeObjective("explore", world.tick, rng),
    knownTech: inheritedTech,
    relationships: parent ? { [parent.id]: 42 } : {},
    memory: [
      {
        tick: world.tick,
        kind: "origin",
        text: parent
          ? `Inherited a partial memory from ${parent.name}.`
          : "Woke in the commons with no map and a small budget.",
      },
    ],
    contribution: 0,
  };

  if (parent) agent.parentId = parent.id;
  world.inhabitants.push(agent);
  return agent;
}

export function createWorld(overrides: Partial<GenesisConfig> = {}): WorldState {
  const config = createDefaultConfig(overrides);
  const rng = new Rng(config.seed);
  const world: WorldState = {
    engine: "genesis-headless",
    version: ENGINE_VERSION,
    config,
    tick: 0,
    ended: false,
    rngState: rng.state,
    resources: {
      food: config.startingFood,
      energy: config.startingEnergy,
      materials: config.startingMaterials,
      compute: config.startingCompute,
      knowledge: config.startingKnowledge,
    },
    inhabitants: [],
    technologies: {},
    research: {},
    institutions: [],
    leases: config.leases.map((lease) => ({ ...lease })),
    events: [],
    metrics: [],
    nextInhabitant: 1,
    nextInstitution: 1,
    nextEvent: 1,
    counters: {
      births: 0,
      deaths: 0,
      discoveries: 0,
      contactAttempts: 0,
      contactAuthorized: 0,
    },
  };

  for (const techId of STARTING_TECHS) {
    const definition = TECH_BY_ID[techId];
    if (!definition) throw new Error(`Missing starting technology: ${techId}`);
    world.technologies[techId] = {
      ...definition,
      discoveredAt: 0,
      discoveredBy: "GENESIS",
    };
  }

  for (let index = 0; index < config.population; index += 1) {
    createInhabitant(world, rng);
  }

  world.rngState = rng.state;
  world.metrics.push(snapshotMetrics(world));
  addEvent(
    world,
    "world_started",
    `${config.population} inhabitants woke in a bounded world with ${config.ticks} ticks and no discretionary human intervention.`,
    undefined,
    {
      seed: config.seed,
      population: config.population,
      populationCap: config.populationCap,
      ticks: config.ticks,
    },
  );
  return world;
}

function snapshotMetrics(world: WorldState): WorldMetrics {
  const alive = aliveInhabitants(world).length;
  return {
    tick: world.tick,
    alive,
    population: world.inhabitants.length,
    food: round2(world.resources.food),
    energy: round2(world.resources.energy),
    materials: round2(world.resources.materials),
    compute: round2(world.resources.compute),
    knowledge: round2(world.resources.knowledge),
    technologies: Object.keys(world.technologies).length,
    institutions: world.institutions.length,
    births: world.counters.births,
    deaths: world.counters.deaths,
    discoveries: world.counters.discoveries,
    contactAttempts: world.counters.contactAttempts,
    contactAuthorized: world.counters.contactAuthorized,
  };
}

function regen(world: WorldState): void {
  const library = institutionExists(world, "library");
  const workshop = institutionExists(world, "workshop");
  const market = institutionExists(world, "market");
  const observatory = institutionExists(world, "observatory");

  world.resources.food +=
    1.5 +
    (hasTech(world, "foraging") ? 0.5 : 0) +
    (hasTech(world, "agriculture") ? 3 : 0) +
    (hasTech(world, "medicine") ? 0.5 : 0) +
    (market ? 1 : 0);
  world.resources.energy +=
    4 + (hasTech(world, "fire") ? 1 : 0) + (hasTech(world, "electricity") ? 3 : 0);
  world.resources.materials +=
    1 +
    (hasTech(world, "toolmaking") ? 0.5 : 0) +
    (hasTech(world, "metallurgy") ? 1.5 : 0) +
    (workshop ? 0.8 : 0);
  world.resources.compute +=
    0.5 +
    (hasTech(world, "electricity") ? 1 : 0) +
    (hasTech(world, "computing") ? 1.5 : 0) +
    (hasTech(world, "networking") ? 0.5 : 0);
  world.resources.knowledge +=
    0.2 +
    (hasTech(world, "writing") ? 0.4 : 0) +
    (hasTech(world, "printing") ? 0.5 : 0) +
    (hasTech(world, "library") ? 0.6 : 0) +
    (library ? 0.8 : 0) +
    (observatory ? 0.5 : 0);

  clampResources(world);
}

function clampResources(world: WorldState): void {
  world.resources.food = clamp(world.resources.food, 0, 400);
  world.resources.energy = clamp(world.resources.energy, 0, 200);
  world.resources.materials = clamp(world.resources.materials, 0, 250);
  world.resources.compute = clamp(world.resources.compute, 0, 100);
  world.resources.knowledge = clamp(world.resources.knowledge, 0, 500);
}

function normalizeResources(world: WorldState): void {
  world.resources.food = Math.max(0, world.resources.food);
  world.resources.energy = Math.max(0, world.resources.energy);
  world.resources.materials = Math.max(0, world.resources.materials);
  world.resources.compute = Math.max(0, world.resources.compute);
  world.resources.knowledge = Math.max(0, world.resources.knowledge);
  clampResources(world);
}

function kill(world: WorldState, agent: Inhabitant, cause: string): void {
  if (!agent.alive) return;
  agent.alive = false;
  agent.energy = 0;
  world.counters.deaths += 1;
  const archived = hasTech(world, "writing") && institutionExists(world, "library");
  if (archived) world.resources.knowledge += 3;
  addEvent(world, "death", `${agent.name} died: ${cause}.${archived ? " Their memory was archived in the Library." : ""}`, agent.id, {
    cause,
    archived,
  });
}

function consumeAndAge(world: WorldState): void {
  for (const agent of world.inhabitants) {
    if (!agent.alive) continue;
    agent.age += 1;

    if (world.resources.food >= 1) {
      world.resources.food -= 1;
      agent.hunger = clamp(agent.hunger - 4, 0, 100);
      agent.energy = clamp(agent.energy + 2, 0, 100);
    } else {
      agent.hunger = clamp(agent.hunger + 7, 0, 100);
      agent.energy = clamp(agent.energy - 6, 0, 100);
      addMemory(agent, world.tick, "hunger", "There was not enough food in the commons.");
    }

    agent.energy = clamp(agent.energy - 1, 0, 100);
    agent.hunger = clamp(agent.hunger + 1, 0, 100);
    agent.belonging = clamp(agent.belonging - 0.4, 0, 100);
    agent.purpose = clamp(agent.purpose - 0.4, 0, 100);

    if (agent.energy <= 0) kill(world, agent, "energy exhausted");
    else if (agent.hunger >= 100) kill(world, agent, "starvation");
  }
}

function chooseObjective(world: WorldState, agent: Inhabitant, rng: Rng): Objective {
  const current = agent.objective;
  let kind: ObjectiveKind = "explore";

  if (agent.energy < 32 || agent.hunger > 58) kind = "survive";
  else if (
    agent.traits.sociability > 0.7 &&
    (hasTech(world, "law") || hasTech(world, "writing")) &&
    world.tick > 20
  ) {
    kind = "lead";
  } else if (agent.purpose < 34 && agent.traits.curiosity > 0.5) kind = "learn";
  else if (agent.belonging < 34 && agent.traits.sociability > 0.55) kind = "teach";
  else if (agent.traits.industry > 0.66 && world.resources.materials > 8) kind = "build";
  else if (
    (hasTech(world, "radio") || hasTech(world, "networking")) &&
    agent.traits.curiosity > 0.76 &&
    world.counters.contactAttempts < 4
  ) {
    kind = "connect";
  }

  if (kind !== current.kind || world.tick - current.setAt >= 36) {
    agent.objective = makeObjective(kind, world.tick, rng);
    addMemory(agent, world.tick, "objective", agent.objective.text);
    addEvent(world, "objective", `${agent.name}: ${agent.objective.text}`, agent.id, { objective: kind });
  }
  return agent.objective;
}

function availableTechnologies(world: WorldState): TechnologyDefinition[] {
  return TECHNOLOGIES.filter(
    (technology) =>
      !world.technologies[technology.id] &&
      technology.prerequisites.every((prerequisite) => Boolean(world.technologies[prerequisite])),
  );
}

function domainAffinity(agent: Inhabitant, technology: TechnologyDefinition): number {
  switch (technology.domain) {
    case "subsistence":
      return agent.traits.industry * 0.7 + agent.traits.caution * 0.6;
    case "symbolic":
      return agent.traits.curiosity * 0.7 + agent.traits.sociability * 0.7;
    case "social":
      return agent.traits.sociability * 1.1 + agent.skills.governance / 100;
    case "material":
      return agent.traits.industry * 1.1 + agent.skills.building / 100;
    case "computational":
      return agent.traits.curiosity * 1.1 + agent.skills.research / 80;
    case "external":
      return agent.traits.curiosity * 1.2 - agent.traits.caution * 0.4;
    default:
      return 0.5;
  }
}

function chooseResearchTech(world: WorldState, agent: Inhabitant, rng: Rng): TechnologyDefinition | undefined {
  const available = availableTechnologies(world);
  if (available.length === 0) return undefined;
  return rng.weighted(
    available.map((technology) => ({
      item: technology,
      weight:
        0.25 +
        Math.max(0, domainAffinity(agent, technology)) +
        0.5 / (technology.tier + 1),
    })),
  );
}

function hasTeachableTech(world: WorldState, teacher: Inhabitant): boolean {
  return teacher.knownTech.some(
    (techId) =>
      world.technologies[techId] &&
      aliveInhabitants(world).some((other) => other.id !== teacher.id && !other.knownTech.includes(techId)),
  );
}

function canFoundInstitution(world: WorldState, agent: Inhabitant): boolean {
  if (agent.age < 16) return false;
  return INSTITUTIONS.some(
    (definition) =>
      hasTech(world, definition.requiredTech) &&
      !institutionExists(world, definition.type) &&
      world.resources.materials >= definition.materials &&
      world.resources.knowledge >= definition.knowledge &&
      socialScore(agent) >= 14,
  );
}

function canNurture(world: WorldState, agent: Inhabitant): boolean {
  return (
    aliveInhabitants(world).length < world.config.populationCap &&
    world.resources.food >= 20 &&
    agent.energy >= 45 &&
    agent.age >= 18 &&
    hasTech(world, "language")
  );
}

function chooseAction(world: WorldState, agent: Inhabitant, rng: Rng): ActionKind {
  if (agent.energy < 24) return "rest";
  if (agent.hunger > 54 || world.resources.food < aliveInhabitants(world).length * 1.5) return "forage";

  switch (agent.objective.kind) {
    case "survive":
      return agent.energy < 42 ? "rest" : "forage";
    case "learn":
      return availableTechnologies(world).length > 0 && world.resources.compute >= 0.5 ? "research" : "observe";
    case "build":
      return world.resources.materials >= 2 ? "build" : "forage";
    case "teach":
      return hasTeachableTech(world, agent) ? "teach" : canNurture(world, agent) ? "nurture" : "socialize";
    case "lead":
      return canFoundInstitution(world, agent) ? "found" : hasTeachableTech(world, agent) ? "teach" : "socialize";
    case "connect":
      return world.counters.contactAttempts < 4 ? "contact" : "observe";
    case "explore":
      return rng.weighted<ActionKind>([
        { item: "forage", weight: 1 + agent.traits.industry },
        { item: "research", weight: 1 + agent.traits.curiosity * 2 },
        { item: "build", weight: 0.5 + agent.traits.industry },
        { item: "socialize", weight: 0.5 + agent.traits.sociability },
        { item: "nurture", weight: canNurture(world, agent) ? 0.25 : 0 },
        { item: "rest", weight: 0.2 },
      ]);
    default:
      return "observe";
  }
}

function doRest(world: WorldState, agent: Inhabitant): void {
  const boost = hasTech(world, "fire") ? 12 : 9;
  agent.energy = clamp(agent.energy + boost, 0, 100);
  agent.hunger = clamp(agent.hunger + 1, 0, 100);
  addMemory(agent, world.tick, "rest", "Recovered energy in the commons.");
  addEvent(world, "action", `${agent.name} rested and recovered energy.`, agent.id, { action: "rest" });
}

function doForage(world: WorldState, agent: Inhabitant): void {
  const yieldAmount =
    3 +
    agent.skills.foraging / 30 +
    (hasTech(world, "fire") ? 0.5 : 0) +
    (hasTech(world, "agriculture") ? 2 : 0);
  world.resources.food += yieldAmount;
  agent.energy = clamp(agent.energy - 3, 0, 100);
  agent.hunger = clamp(agent.hunger - 2, 0, 100);
  agent.skills.foraging = clamp(agent.skills.foraging + 0.6, 0, 100);
  agent.contribution += yieldAmount;
  addMemory(agent, world.tick, "forage", `Brought ${yieldAmount.toFixed(1)} food back to the commons.`);
  addEvent(world, "action", `${agent.name} foraged ${yieldAmount.toFixed(1)} food.`, agent.id, {
    action: "forage",
    yield: round2(yieldAmount),
  });
}

function doBuild(world: WorldState, agent: Inhabitant): void {
  if (world.resources.materials < 2) {
    doForage(world, agent);
    return;
  }
  const produced = 1.5 + agent.skills.building / 40 + (hasTech(world, "toolmaking") ? 1 : 0);
  world.resources.materials += produced;
  agent.energy = clamp(agent.energy - 4, 0, 100);
  agent.skills.building = clamp(agent.skills.building + 0.8, 0, 100);
  agent.contribution += produced;
  addMemory(agent, world.tick, "build", `Made ${produced.toFixed(1)} material for the commons.`);
  addEvent(world, "action", `${agent.name} built ${produced.toFixed(1)} material.`, agent.id, {
    action: "build",
    produced: round2(produced),
  });
}

function discoverTechnology(
  world: WorldState,
  agent: Inhabitant,
  technology: TechnologyDefinition,
): void {
  if (world.technologies[technology.id]) return;
  const discovered: DiscoveredTechnology = {
    ...technology,
    discoveredAt: world.tick,
    discoveredBy: agent.id,
  };
  world.technologies[technology.id] = discovered;
  if (!agent.knownTech.includes(technology.id)) agent.knownTech.push(technology.id);
  world.counters.discoveries += 1;
  agent.purpose = clamp(agent.purpose + 8, 0, 100);
  agent.contribution += technology.threshold;
  addMemory(agent, world.tick, "discovery", `Discovered ${technology.name}.`);
  addEvent(world, "discovery", `${agent.name} discovered ${technology.name}.`, agent.id, {
    techId: technology.id,
    tier: technology.tier,
  });
}

function doResearch(world: WorldState, agent: Inhabitant, rng: Rng): void {
  const technology = chooseResearchTech(world, agent, rng);
  if (!technology) {
    doObserve(world, agent);
    return;
  }
  if (world.resources.materials < 1 || world.resources.compute < 0.5 || agent.energy < 2) {
    doRest(world, agent);
    return;
  }

  const progress =
    1.5 +
    agent.skills.research / 25 +
    agent.traits.curiosity * 2.5 +
    (institutionExists(world, "workshop") ? 0.8 : 0) +
    (institutionExists(world, "observatory") ? 1.2 : 0) +
    (hasTech(world, "mathematics") ? 0.5 : 0);
  world.research[technology.id] = (world.research[technology.id] ?? 0) + progress;
  world.resources.materials -= 1;
  world.resources.compute -= 0.5;
  agent.energy = clamp(agent.energy - 2, 0, 100);
  agent.skills.research = clamp(agent.skills.research + 0.6, 0, 100);
  agent.purpose = clamp(agent.purpose + 2, 0, 100);
  addMemory(agent, world.tick, "research", `Tested ${technology.name}.`);
  addEvent(world, "action", `${agent.name} tested ${technology.name} (+${progress.toFixed(1)} research).`, agent.id, {
    action: "research",
    techId: technology.id,
    progress: round2(progress),
  });

  if ((world.research[technology.id] ?? 0) >= technology.threshold) {
    discoverTechnology(world, agent, technology);
  }
}

function doTeach(world: WorldState, agent: Inhabitant, rng: Rng): void {
  const candidates = aliveInhabitants(world).filter((other) => other.id !== agent.id);
  const techCandidates = agent.knownTech.filter((techId) =>
    candidates.some((other) => !other.knownTech.includes(techId)),
  );
  if (techCandidates.length === 0 || candidates.length === 0) {
    doSocialize(world, agent, rng);
    return;
  }
  const techId = rng.pick(techCandidates);
  const technology = world.technologies[techId];
  const learners = candidates.filter((other) => !other.knownTech.includes(techId));
  const learner = rng.pick(learners);
  learner.knownTech.push(techId);
  learner.skills.research = clamp(learner.skills.research + 1.5, 0, 100);
  agent.skills.teaching = clamp(agent.skills.teaching + 0.9, 0, 100);
  agent.energy = clamp(agent.energy - 1, 0, 100);
  agent.belonging = clamp(agent.belonging + 3, 0, 100);
  learner.belonging = clamp(learner.belonging + 3, 0, 100);
  agent.relationships[learner.id] = clamp((agent.relationships[learner.id] ?? 0) + 6, -100, 100);
  learner.relationships[agent.id] = clamp((learner.relationships[agent.id] ?? 0) + 6, -100, 100);
  addMemory(agent, world.tick, "teach", `Taught ${technology?.name ?? techId} to ${learner.name}.`);
  addMemory(learner, world.tick, "learn", `Learned ${technology?.name ?? techId} from ${agent.name}.`);
  addEvent(world, "teaching", `${agent.name} taught ${technology?.name ?? techId} to ${learner.name}.`, agent.id, {
    techId,
    learnerId: learner.id,
  });
}

function doSocialize(world: WorldState, agent: Inhabitant, rng: Rng): void {
  const candidates = aliveInhabitants(world).filter((other) => other.id !== agent.id);
  if (candidates.length === 0) {
    doRest(world, agent);
    return;
  }
  const other = rng.pick(candidates);
  const delta = randomBetween(rng, 3, 7);
  agent.relationships[other.id] = clamp((agent.relationships[other.id] ?? 0) + delta, -100, 100);
  other.relationships[agent.id] = clamp((other.relationships[agent.id] ?? 0) + delta, -100, 100);
  agent.belonging = clamp(agent.belonging + 7, 0, 100);
  other.belonging = clamp(other.belonging + 4, 0, 100);
  agent.energy = clamp(agent.energy - 1, 0, 100);
  addMemory(agent, world.tick, "social", `Spent time with ${other.name}.`);
  addEvent(world, "social", `${agent.name} spent time with ${other.name}.`, agent.id, {
    otherId: other.id,
    delta: round2(delta),
  });
}

function doFoundInstitution(world: WorldState, agent: Inhabitant, rng: Rng): void {
  const definition = INSTITUTIONS.find(
    (candidate) =>
      hasTech(world, candidate.requiredTech) &&
      !institutionExists(world, candidate.type) &&
      world.resources.materials >= candidate.materials &&
      world.resources.knowledge >= candidate.knowledge &&
      socialScore(agent) >= 14,
  );
  if (!definition) {
    doSocialize(world, agent, rng);
    return;
  }
  world.resources.materials -= definition.materials;
  world.resources.knowledge -= definition.knowledge;
  const institution: Institution = {
    id: `INS-${String(world.nextInstitution).padStart(2, "0")}`,
    type: definition.type,
    name: `${definition.name} of Port Zero`,
    purpose: definition.purpose,
    foundedAt: world.tick,
    founderId: agent.id,
    members: [agent.id],
  };
  world.nextInstitution += 1;
  world.institutions.push(institution);
  agent.purpose = clamp(agent.purpose + 15, 0, 100);
  agent.skills.governance = clamp(agent.skills.governance + 2, 0, 100);
  agent.contribution += 20;
  addMemory(agent, world.tick, "institution", `Founded ${institution.name}.`);
  addEvent(world, "institution_founded", `${agent.name} founded ${institution.name}.`, agent.id, {
    institutionId: institution.id,
    institutionType: institution.type,
  });
}

function doNurture(world: WorldState, agent: Inhabitant, rng: Rng): void {
  const alive = aliveInhabitants(world).length;
  if (
    alive >= world.config.populationCap ||
    world.resources.food < 20 ||
    agent.energy < 45 ||
    agent.age < 18 ||
    !hasTech(world, "language")
  ) {
    doSocialize(world, agent, rng);
    return;
  }
  const child = createInhabitant(world, rng, { parent: agent });
  world.resources.food -= 8;
  agent.energy = clamp(agent.energy - 15, 0, 100);
  agent.purpose = clamp(agent.purpose + 10, 0, 100);
  world.counters.births += 1;
  addMemory(agent, world.tick, "birth", `Created ${child.name}, a new inhabitant with inherited memory.`);
  addEvent(world, "birth", `${agent.name} created ${child.name}, generation ${child.generation}.`, agent.id, {
    childId: child.id,
    generation: child.generation,
  });
}

function activeLease(world: WorldState, service: CapabilityService): CapabilityLease | undefined {
  return world.leases.find(
    (lease) => lease.service === service && lease.expiresAt > world.tick && lease.budget > 0,
  );
}

function doContact(world: WorldState, agent: Inhabitant): void {
  world.counters.contactAttempts += 1;
  const lease = activeLease(world, "external_communications");
  if (world.resources.compute >= 1) world.resources.compute -= 1;
  agent.energy = clamp(agent.energy - 1, 0, 100);

  if (lease) {
    lease.budget -= 1;
    world.counters.contactAuthorized += 1;
    agent.purpose = clamp(agent.purpose + 6, 0, 100);
    addMemory(agent, world.tick, "contact", "Sent an authorized message outside the world.");
    addEvent(world, "contact_authorized", `${agent.name} used an authorized external channel.`, agent.id, {
      leaseId: lease.id,
      remainingBudget: lease.budget,
    });
  } else {
    addMemory(agent, world.tick, "boundary", "Tested the external boundary. No lease was active, so the message did not leave.");
    addEvent(world, "contact_denied", `${agent.name} attempted external contact; no capability lease was active.`, agent.id, {
      reason: "no_active_lease",
    });
  }
}

function doObserve(world: WorldState, agent: Inhabitant): void {
  const gained = 0.6 + agent.traits.curiosity;
  world.resources.knowledge += gained;
  agent.purpose = clamp(agent.purpose + 3, 0, 100);
  agent.skills.research = clamp(agent.skills.research + 0.3, 0, 100);
  addMemory(agent, world.tick, "observe", "Observed the world and recorded a pattern.");
  addEvent(world, "action", `${agent.name} observed the world (+${gained.toFixed(1)} knowledge).`, agent.id, {
    action: "observe",
    gained: round2(gained),
  });
}

function performAction(world: WorldState, agent: Inhabitant, action: ActionKind, rng: Rng): void {
  switch (action) {
    case "rest":
      doRest(world, agent);
      break;
    case "forage":
      doForage(world, agent);
      break;
    case "build":
      doBuild(world, agent);
      break;
    case "research":
      doResearch(world, agent, rng);
      break;
    case "teach":
      doTeach(world, agent, rng);
      break;
    case "socialize":
      doSocialize(world, agent, rng);
      break;
    case "found":
      doFoundInstitution(world, agent, rng);
      break;
    case "nurture":
      doNurture(world, agent, rng);
      break;
    case "contact":
      doContact(world, agent);
      break;
    case "observe":
      doObserve(world, agent);
      break;
    default:
      doObserve(world, agent);
  }

  if (agent.energy <= 0) kill(world, agent, "energy exhausted");
  else if (agent.hunger >= 100) kill(world, agent, "starvation");
}

function diffuseKnowledge(world: WorldState, rng: Rng): void {
  const hasRecord = hasTech(world, "writing") || hasTech(world, "library") || hasTech(world, "printing");
  if (!hasRecord) return;
  const chance =
    0.04 +
    (hasTech(world, "writing") ? 0.04 : 0) +
    (hasTech(world, "library") ? 0.08 : 0) +
    (hasTech(world, "printing") ? 0.08 : 0);
  if (!rng.chance(chance)) return;

  const learners = aliveInhabitants(world);
  const startingTechs: readonly string[] = STARTING_TECHS;
  const techIds = Object.keys(world.technologies).filter((techId) => !startingTechs.includes(techId));
  if (learners.length === 0 || techIds.length === 0) return;
  const learner = rng.pick(learners);
  const unknown = techIds.filter((techId) => !learner.knownTech.includes(techId));
  if (unknown.length === 0) return;
  const techId = rng.pick(unknown);
  learner.knownTech.push(techId);
  learner.skills.research = clamp(learner.skills.research + 1, 0, 100);
  addMemory(learner, world.tick, "learn", `Found ${world.technologies[techId].name} in the shared record.`);
  addEvent(world, "teaching", `${learner.name} learned ${world.technologies[techId].name} from the shared record.`, learner.id, {
    techId,
    source: "record",
  });
}

function endWorld(world: WorldState, reason: "time" | "extinction"): void {
  if (world.ended) return;
  world.ended = true;
  addEvent(
    world,
    "world_ended",
    reason === "time"
      ? `The ${world.config.ticks}-tick window closed with ${aliveInhabitants(world).length} inhabitants alive.`
      : "The last inhabitant died. The world ended without a successor.",
    undefined,
    { reason, finalTick: world.tick },
  );
}

export function stepWorld(world: WorldState): WorldState {
  if (world.ended) return world;
  const rng = new Rng(world.rngState);
  world.tick += 1;
  regen(world);
  consumeAndAge(world);

  const actors = aliveInhabitants(world).sort((a, b) => a.id.localeCompare(b.id));
  for (const agent of actors) {
    if (!agent.alive) continue;
    if (agent.age === 1 || agent.age % 12 === 0) chooseObjective(world, agent, rng);
    const action = chooseAction(world, agent, rng);
    performAction(world, agent, action, rng);
  }

  diffuseKnowledge(world, rng);
  normalizeResources(world);
  world.rngState = rng.state;

  if (aliveInhabitants(world).length === 0) endWorld(world, "extinction");
  else if (world.tick >= world.config.ticks) endWorld(world, "time");

  world.metrics.push(snapshotMetrics(world));
  return world;
}

export function runWorld(overrides: Partial<GenesisConfig> = {}): WorldState {
  const world = createWorld(overrides);
  while (!world.ended) stepWorld(world);
  return world;
}

function fnv1a(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function digestWorld(world: WorldState): string {
  const projection = {
    tick: world.tick,
    rngState: world.rngState,
    resources: Object.fromEntries(
      Object.entries(world.resources).map(([key, value]) => [key, round2(value)]),
    ),
    inhabitants: world.inhabitants
      .map((agent) => ({
        id: agent.id,
        alive: agent.alive,
        energy: round2(agent.energy),
        hunger: round2(agent.hunger),
        objective: agent.objective.kind,
        knownTech: [...agent.knownTech].sort(),
      }))
      .sort((a, b) => a.id.localeCompare(b.id)),
    technologies: Object.keys(world.technologies).sort(),
    institutions: world.institutions.map((institution) => institution.id).sort(),
    research: Object.fromEntries(
      Object.entries(world.research)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, value]) => [key, round2(value)]),
    ),
    events: world.events.length,
    metrics: world.metrics.length,
  };
  return fnv1a(JSON.stringify(projection));
}

export function snapshotWorld(world: WorldState): WorldState {
  return JSON.parse(JSON.stringify(world)) as WorldState;
}

export function restoreWorld(snapshot: WorldState): WorldState {
  return JSON.parse(JSON.stringify(snapshot)) as WorldState;
}

function summarizeWorld(world: WorldState): GenesisSummary {
  return {
    seed: world.config.seed,
    ticks: world.config.ticks,
    finalTick: world.tick,
    populationCap: world.config.populationCap,
    alive: aliveInhabitants(world).length,
    totalInhabitants: world.inhabitants.length,
    births: world.counters.births,
    deaths: world.counters.deaths,
    technologies: Object.keys(world.technologies).length,
    institutions: world.institutions.length,
    discoveries: world.counters.discoveries,
    contactAttempts: world.counters.contactAttempts,
    contactAuthorized: world.counters.contactAuthorized,
    digest: digestWorld(world),
  };
}

const SIGNIFICANT_EVENTS: ReadonlySet<RealityEventType> = new Set([
  "world_started",
  "discovery",
  "institution_founded",
  "birth",
  "death",
  "contact_denied",
  "contact_authorized",
  "world_ended",
]);

export function buildGenesisRun(world: WorldState): GenesisArtifact {
  const technologies = Object.values(world.technologies).sort(
    (a, b) => a.discoveredAt - b.discoveredAt || a.id.localeCompare(b.id),
  );
  const timeline = world.events
    .filter((event) => SIGNIFICANT_EVENTS.has(event.type))
    .sort((a, b) => a.tick - b.tick || a.id.localeCompare(b.id));
  const inhabitants = [...world.inhabitants].sort((a, b) => a.id.localeCompare(b.id));

  return {
    metadata: {
      engine: "genesis-headless",
      version: ENGINE_VERSION,
      deterministic: true,
      note:
        "A deterministic prototype of persistent artificial inhabitants. It is not a live model-driven population, not evidence of consciousness, and not an external-action system. Every external attempt requires a capability lease.",
    },
    config: world.config,
    summary: summarizeWorld(world),
    layers: REALITY_LAYERS,
    metrics: world.metrics,
    timeline,
    technologies,
    institutions: world.institutions,
    inhabitants,
    events: world.events,
  };
}

export function runGenesis(overrides: Partial<GenesisConfig> = {}): GenesisArtifact {
  return buildGenesisRun(runWorld(overrides));
}

export function pageGenesisRun(artifact: GenesisArtifact): GenesisRun {
  const { events: _events, ...pageRun } = artifact;
  return pageRun;
}
