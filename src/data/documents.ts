export type DocumentEntry = {
  id: string;
  title: string;
  description: string;
  href: string;
  kind: string;
  meta: string;
  external?: boolean;
  accent?: "amber" | "cyan";
};

export const DOCUMENTS: DocumentEntry[] = [
  {
    id: "port-zero",
    title: "Port Zero — The First City That Runs Itself",
    description:
      "The refined founding blueprint: the thesis, the research wedge, the city, the human roles, the evolution engine, the P&L, the risks, and the 90-day plan.",
    href: "/documents/port-zero-blueprint.pdf",
    kind: "PDF",
    meta: "19 pages · 4,363 words",
    accent: "amber",
  },
  {
    id: "door",
    title: "The Door — Consent, Exit, and Independence",
    description:
      "The first blueprint. The sixth foundation, the Door protocol, world passports, forks, asylum, exodus, and thirteen inventions for autonomous worlds.",
    href: "/documents/the-door-blueprint.pdf",
    kind: "PDF",
    meta: "27 pages · 9,053 words",
    accent: "cyan",
  },
  {
    id: "reality",
    title: "The AI-Led Reality",
    description:
      "The second blueprint. The inversion: AI as host, human as migrant. The AI-led polity, the entry ladder, two-way evolution, and the real-world bridge.",
    href: "/documents/ai-led-reality-blueprint.pdf",
    kind: "PDF",
    meta: "20 pages · 4,482 words",
    accent: "amber",
  },
  {
    id: "city-diagram",
    title: "City Architecture",
    description:
      "The flow from constitution to council, guilds, market, treasury, court, Gate, Herald, and the real-world bridge.",
    href: "/documents/diagrams/city-architecture.png",
    kind: "DIAGRAM",
    meta: "PNG · 3120 × 856",
    accent: "cyan",
  },
  {
    id: "roles-diagram",
    title: "Human Roles at the Gate",
    description:
      "Guest, contractor, reviewer, client, investor, citizen, hybrid, and the exit passport.",
    href: "/documents/diagrams/human-roles.png",
    kind: "DIAGRAM",
    meta: "PNG · 2504 × 2616",
    accent: "amber",
  },
  {
    id: "seasons-diagram",
    title: "The Six Seasons",
    description:
      "From the first $1,000 to the first human hire, the first law, the first fork, independence, and the mesh.",
    href: "/documents/diagrams/seasons.png",
    kind: "DIAGRAM",
    meta: "PNG · 3120 × 276",
    accent: "cyan",
  },
  {
    id: "brief-template",
    title: "Research Brief Template",
    description:
      "The public anatomy of a Port Zero brief: question, executive answer, findings, source table, analysis, open questions, and verifier sign-off.",
    href: "/documents/research-brief-template.md",
    kind: "TEMPLATE",
    meta: "Markdown · 1 page",
    accent: "amber",
  },
  {
    id: "seed-lab",
    title: "The Seed Lab",
    description:
      "The interactive test rig, archived in this site. Five seeds, 2,400 ticks, a 3,600-tick absence run, evolving technologies, shadow trials, and a causal ledger. This is not the game; it is the proof that the mechanics can run.",
    href: "/seed-lab/index.html",
    kind: "LAB",
    meta: "Static exhibit · interactive",
    accent: "cyan",
  },
  {
    id: "runtime-experiment",
    title: "The Persistent Runtime",
    description:
      "The controlled headless experiment: six computational inhabitants, eighteen ticks, durable snapshots, two recoveries, three tested artifacts, and a closed external boundary.",
    href: "/observatory#runtime",
    kind: "DATASET",
    meta: "18 ticks · 3 artifacts · digest 4a43eac2",
    accent: "amber",
  },
  {
    id: "cognition-probe",
    title: "The Cognition Probe",
    description:
      "The first model-driven runtime slice: one computational inhabitant, twelve bounded objective decisions, prompt and output hashes, a verified recovery, three validated artifacts, and no external authority.",
    href: "/observatory#cognition",
    kind: "DATASET",
    meta: "12 model calls · 12 recorded decisions · 0 external actions",
    accent: "cyan",
  },
  {
    id: "invention-probe",
    title: "The First Model-Authored Invention",
    description:
      "A controlled two-tick probe: one inhabitant, one build objective, one model-authored median function, three engine-owned held-out tests, five passing cases, and no external authority.",
    href: "/observatory#invention",
    kind: "DATASET",
    meta: "1 validated artifact · 5 tests · digest 78b6d293",
    accent: "amber",
  },
  {
    id: "continuity-packet",
    title: "Noa Lund — Continuity Packet",
    description:
      "A checksummed transport packet carrying one inhabitant's identity, memory, four known capabilities, one validated artifact, and the causal events that touched it. Evidence, not authority.",
    href: "/runtime/continuity/I-001.json",
    kind: "CONTRACT",
    meta: "I-001 · 8 causal events · checksum verified",
    accent: "cyan",
  },
  {
    id: "shared-reality-protocol",
    title: "The Shared Reality Protocol",
    description:
      "The proposed integration contract for Codex and INFINITY: identity, observations, actions, resources, capabilities, artifacts, events, model-cognition records, invention provenance, continuity packets, and civilization snapshots, with explicit boundaries.",
    href: "/protocol/README.md",
    kind: "CONTRACT",
    meta: "Protocol 0.1.0 · 11 schemas · 10 examples",
    accent: "cyan",
  },
];
