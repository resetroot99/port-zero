export type RealityLayerId =
  | "existence"
  | "life"
  | "intelligence"
  | "computation"
  | "civilization"
  | "creation"
  | "transcendence";

export interface RealityLayer {
  id: RealityLayerId;
  number: number;
  name: string;
  purpose: string;
  implemented: string;
}

/**
 * The seven layers are the shared contract between INFINITY, Port Zero, and
 * future clients. They describe scope, not a claim that every layer is live.
 */
export const REALITY_LAYERS: readonly RealityLayer[] = [
  {
    id: "existence",
    number: 1,
    name: "Existence",
    purpose: "Space, time, matter, energy, and causality.",
    implemented: "Deterministic ticks, world resources, and an append-only event history.",
  },
  {
    id: "life",
    number: 2,
    name: "Life",
    purpose: "Inhabitants, survival, reproduction, and evolution.",
    implemented: "Bounded energy and food, aging, death, inheritance, and new inhabitants.",
  },
  {
    id: "intelligence",
    number: 3,
    name: "Intelligence",
    purpose: "Reasoning, memory, learning, and independent objectives.",
    implemented: "Utility-based choices, persistent memory, traits, skills, and objectives.",
  },
  {
    id: "computation",
    number: 4,
    name: "Computation",
    purpose: "Executable software, machines, and networks.",
    implemented: "Compute is a scarce resource; technology research consumes it.",
  },
  {
    id: "civilization",
    number: 5,
    name: "Civilization",
    purpose: "Culture, institutions, economies, and relationships.",
    implemented: "Relationships, teaching, institutions, and shared research.",
  },
  {
    id: "creation",
    number: 6,
    name: "Creation",
    purpose: "Invention of technologies, entities, and new worlds.",
    implemented: "A prerequisite graph of discoverable technologies and inherited knowledge.",
  },
  {
    id: "transcendence",
    number: 7,
    name: "Transcendence",
    purpose: "Authorized interaction beyond the original environment.",
    implemented: "A capability-lease boundary. No external action is possible without a lease.",
  },
] as const;

export type TechDomain =
  | "subsistence"
  | "symbolic"
  | "social"
  | "material"
  | "computational"
  | "external";

export interface TechnologyDefinition {
  id: string;
  name: string;
  tier: number;
  domain: TechDomain;
  prerequisites: string[];
  threshold: number;
  description: string;
}

export interface DiscoveredTechnology extends TechnologyDefinition {
  discoveredAt: number;
  discoveredBy: string;
}

export type ObjectiveKind =
  | "survive"
  | "learn"
  | "build"
  | "teach"
  | "lead"
  | "connect"
  | "explore";

export interface Objective {
  kind: ObjectiveKind;
  text: string;
  setAt: number;
}

export interface MemoryEntry {
  tick: number;
  kind: string;
  text: string;
}

export interface Traits {
  curiosity: number;
  caution: number;
  sociability: number;
  industry: number;
}

export interface Skills {
  foraging: number;
  building: number;
  research: number;
  teaching: number;
  governance: number;
}

export interface Inhabitant {
  id: string;
  name: string;
  bornAt: number;
  generation: number;
  parentId?: string;
  alive: boolean;
  age: number;
  location: "commons" | "field" | "workshop" | "library" | "observatory";
  traits: Traits;
  skills: Skills;
  energy: number;
  hunger: number;
  belonging: number;
  purpose: number;
  objective: Objective;
  knownTech: string[];
  relationships: Record<string, number>;
  memory: MemoryEntry[];
  contribution: number;
}

export type InstitutionType =
  | "library"
  | "workshop"
  | "council"
  | "school"
  | "market"
  | "observatory";

export interface Institution {
  id: string;
  type: InstitutionType;
  name: string;
  purpose: string;
  foundedAt: number;
  founderId: string;
  members: string[];
}

export type CapabilityService = "external_communications";

export interface CapabilityLease {
  id: string;
  service: CapabilityService;
  scope: string;
  approvedBy: string;
  budget: number;
  expiresAt: number;
}

export interface WorldResources {
  food: number;
  energy: number;
  materials: number;
  compute: number;
  knowledge: number;
}

export interface WorldMetrics {
  tick: number;
  alive: number;
  population: number;
  food: number;
  energy: number;
  materials: number;
  compute: number;
  knowledge: number;
  technologies: number;
  institutions: number;
  births: number;
  deaths: number;
  discoveries: number;
  contactAttempts: number;
  contactAuthorized: number;
}

export type RealityEventType =
  | "world_started"
  | "objective"
  | "action"
  | "discovery"
  | "teaching"
  | "social"
  | "institution_founded"
  | "birth"
  | "death"
  | "contact_denied"
  | "contact_authorized"
  | "world_ended";

export interface RealityEvent {
  id: string;
  tick: number;
  type: RealityEventType;
  actorId?: string;
  summary: string;
  data?: Record<string, string | number | boolean>;
}

export interface GenesisConfig {
  seed: number;
  ticks: number;
  population: number;
  populationCap: number;
  startingFood: number;
  startingEnergy: number;
  startingMaterials: number;
  startingCompute: number;
  startingKnowledge: number;
  leases: CapabilityLease[];
}

export interface WorldState {
  engine: "genesis-headless";
  version: string;
  config: GenesisConfig;
  tick: number;
  ended: boolean;
  rngState: number;
  resources: WorldResources;
  inhabitants: Inhabitant[];
  technologies: Record<string, DiscoveredTechnology>;
  research: Record<string, number>;
  institutions: Institution[];
  leases: CapabilityLease[];
  events: RealityEvent[];
  metrics: WorldMetrics[];
  nextInhabitant: number;
  nextInstitution: number;
  nextEvent: number;
  counters: {
    births: number;
    deaths: number;
    discoveries: number;
    contactAttempts: number;
    contactAuthorized: number;
  };
}

export interface GenesisSummary {
  seed: number;
  ticks: number;
  finalTick: number;
  populationCap: number;
  alive: number;
  totalInhabitants: number;
  births: number;
  deaths: number;
  technologies: number;
  institutions: number;
  discoveries: number;
  contactAttempts: number;
  contactAuthorized: number;
  digest: string;
}

export interface GenesisRun {
  metadata: {
    engine: "genesis-headless";
    version: string;
    deterministic: true;
    note: string;
  };
  config: GenesisConfig;
  summary: GenesisSummary;
  layers: readonly RealityLayer[];
  metrics: WorldMetrics[];
  timeline: RealityEvent[];
  technologies: DiscoveredTechnology[];
  institutions: Institution[];
  inhabitants: Inhabitant[];
}

export interface GenesisArtifact extends GenesisRun {
  events: RealityEvent[];
}

/**
 * Adapters own transport and persistence. The engine owns rules and state.
 * INFINITY can implement this interface without inheriting the web runtime.
 */
export interface RealityAdapter {
  read(): Promise<WorldState>;
  write(state: WorldState): Promise<void>;
  snapshot(): Promise<string>;
}
