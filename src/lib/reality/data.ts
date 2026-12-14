import type { InstitutionType, TechnologyDefinition } from "./types";

/**
 * The graph is a seed, not a script. Agents choose what to research; the
 * prerequisite edges only define what can become available next.
 */
export const TECHNOLOGIES: readonly TechnologyDefinition[] = [
  {
    id: "foraging",
    name: "Foraging",
    tier: 0,
    domain: "subsistence",
    prerequisites: [],
    threshold: 0,
    description: "Read a landscape for food and water.",
  },
  {
    id: "language",
    name: "Symbolic language",
    tier: 0,
    domain: "symbolic",
    prerequisites: [],
    threshold: 0,
    description: "Share a durable model of the world with another mind.",
  },
  {
    id: "fire",
    name: "Controlled fire",
    tier: 1,
    domain: "subsistence",
    prerequisites: ["foraging"],
    threshold: 10,
    description: "Convert fuel into heat and extend the working day.",
  },
  {
    id: "storytelling",
    name: "Storytelling",
    tier: 1,
    domain: "symbolic",
    prerequisites: ["language"],
    threshold: 10,
    description: "Carry memory across generations without direct experience.",
  },
  {
    id: "toolmaking",
    name: "Toolmaking",
    tier: 1,
    domain: "material",
    prerequisites: ["foraging"],
    threshold: 12,
    description: "Shape durable objects that extend what a hand can do.",
  },
  {
    id: "agriculture",
    name: "Agriculture",
    tier: 2,
    domain: "subsistence",
    prerequisites: ["fire", "toolmaking"],
    threshold: 28,
    description: "Manage a food surplus instead of finding one.",
  },
  {
    id: "writing",
    name: "Writing",
    tier: 2,
    domain: "symbolic",
    prerequisites: ["storytelling", "toolmaking"],
    threshold: 32,
    description: "Store knowledge outside a living memory.",
  },
  {
    id: "metallurgy",
    name: "Metallurgy",
    tier: 3,
    domain: "material",
    prerequisites: ["fire", "toolmaking"],
    threshold: 50,
    description: "Separate and shape metals with controlled heat.",
  },
  {
    id: "law",
    name: "Written law",
    tier: 3,
    domain: "social",
    prerequisites: ["writing"],
    threshold: 52,
    description: "Make a rule that outlives the person who proposed it.",
  },
  {
    id: "mathematics",
    name: "Mathematics",
    tier: 3,
    domain: "computational",
    prerequisites: ["writing"],
    threshold: 55,
    description: "Reason about quantity, pattern, and proof.",
  },
  {
    id: "currency",
    name: "Currency",
    tier: 4,
    domain: "social",
    prerequisites: ["writing", "agriculture"],
    threshold: 80,
    description: "Represent a claim on future exchange.",
  },
  {
    id: "library",
    name: "Library",
    tier: 4,
    domain: "symbolic",
    prerequisites: ["writing", "law"],
    threshold: 85,
    description: "Make stored knowledge addressable by strangers.",
  },
  {
    id: "printing",
    name: "Printing",
    tier: 4,
    domain: "symbolic",
    prerequisites: ["writing", "metallurgy"],
    threshold: 90,
    description: "Copy a record faster than a hand can write it.",
  },
  {
    id: "medicine",
    name: "Medicine",
    tier: 5,
    domain: "subsistence",
    prerequisites: ["agriculture", "writing"],
    threshold: 120,
    description: "Intervene in the causes of suffering instead of only its symptoms.",
  },
  {
    id: "electricity",
    name: "Electricity",
    tier: 5,
    domain: "computational",
    prerequisites: ["metallurgy", "mathematics"],
    threshold: 130,
    description: "Move energy through a conductor as a controllable signal.",
  },
  {
    id: "radio",
    name: "Radio",
    tier: 6,
    domain: "computational",
    prerequisites: ["electricity", "printing"],
    threshold: 170,
    description: "Send a signal without a physical road.",
  },
  {
    id: "computing",
    name: "Computing",
    tier: 6,
    domain: "computational",
    prerequisites: ["electricity", "mathematics"],
    threshold: 190,
    description: "Make a machine follow a general procedure.",
  },
  {
    id: "networking",
    name: "Networking",
    tier: 7,
    domain: "computational",
    prerequisites: ["computing", "writing"],
    threshold: 260,
    description: "Let many machines share one addressable world.",
  },
  {
    id: "machine_learning",
    name: "Machine learning",
    tier: 8,
    domain: "computational",
    prerequisites: ["computing", "mathematics"],
    threshold: 340,
    description: "Improve a procedure from experience rather than instruction alone.",
  },
  {
    id: "agent_runtime",
    name: "Agent runtime",
    tier: 9,
    domain: "computational",
    prerequisites: ["machine_learning", "networking"],
    threshold: 430,
    description: "Give a new mind a persistent process, a workspace, and a budget.",
  },
  {
    id: "reality_bridge",
    name: "Reality bridge",
    tier: 10,
    domain: "external",
    prerequisites: ["agent_runtime", "networking"],
    threshold: 540,
    description: "Request an authorized action outside the simulation.",
  },
] as const;

export const STARTING_TECHS = ["foraging", "language"] as const;

export const TECH_BY_ID: Record<string, TechnologyDefinition> = Object.fromEntries(
  TECHNOLOGIES.map((technology) => [technology.id, technology]),
);

export interface InstitutionDefinition {
  type: InstitutionType;
  name: string;
  purpose: string;
  requiredTech: string;
  materials: number;
  knowledge: number;
}

export const INSTITUTIONS: readonly InstitutionDefinition[] = [
  {
    type: "library",
    name: "The Library",
    purpose: "Keep shared knowledge addressable across generations.",
    requiredTech: "writing",
    materials: 8,
    knowledge: 10,
  },
  {
    type: "workshop",
    name: "The Workshop",
    purpose: "Turn materials into tools and experiments into objects.",
    requiredTech: "toolmaking",
    materials: 10,
    knowledge: 4,
  },
  {
    type: "council",
    name: "The Council",
    purpose: "Resolve disputes and make rules that outlive their authors.",
    requiredTech: "law",
    materials: 6,
    knowledge: 12,
  },
  {
    type: "school",
    name: "The School",
    purpose: "Teach skills and technologies to new inhabitants.",
    requiredTech: "storytelling",
    materials: 6,
    knowledge: 8,
  },
  {
    type: "market",
    name: "The Market",
    purpose: "Coordinate exchange without a central planner.",
    requiredTech: "currency",
    materials: 10,
    knowledge: 10,
  },
  {
    type: "observatory",
    name: "The Observatory",
    purpose: "Study the world and record what the city cannot yet explain.",
    requiredTech: "mathematics",
    materials: 12,
    knowledge: 16,
  },
] as const;

export const FIRST_NAMES = [
  "Ari",
  "Mira",
  "Solen",
  "Nia",
  "Vale",
  "Orin",
  "Kesh",
  "Luma",
  "Rhea",
  "Tavi",
  "Ilya",
  "Sera",
  "Noa",
  "Juno",
  "Cael",
  "Maren",
  "Oren",
  "Yara",
  "Pax",
  "Elis",
  "Dara",
  "Noor",
  "Ivo",
  "Anya",
] as const;

export const LAST_NAMES = [
  "Voss",
  "Sol",
  "Aren",
  "Rook",
  "Mercer",
  "Hale",
  "Ives",
  "Sable",
  "Wren",
  "Orr",
  "Lund",
  "Kade",
  "Moss",
  "Vey",
  "Thorne",
  "Aster",
  "Brisk",
  "Calder",
  "Dune",
  "Ember",
] as const;

export const OBJECTIVE_TEXT: Record<string, string[]> = {
  survive: [
    "Secure enough food and energy to see the next cycle.",
    "Build a buffer before the next scarcity.",
  ],
  learn: [
    "Test an idea that no one in the city has tested.",
    "Turn curiosity into a capability the city can keep.",
  ],
  build: [
    "Make something durable enough to outlast the maker.",
    "Turn surplus materials into a tool or a place.",
  ],
  teach: [
    "Give another mind a capability it did not have.",
    "Make knowledge travel farther than a single memory.",
  ],
  lead: [
    "Found an institution that can outlive its founder.",
    "Turn a repeated dispute into a rule.",
  ],
  connect: [
    "Test whether the boundary to the outside world can be crossed lawfully.",
    "Look for a channel beyond the city without breaking the lease.",
  ],
  explore: [
    "Follow the most interesting uncertainty.",
    "Map a part of the world no one has named.",
  ],
};
