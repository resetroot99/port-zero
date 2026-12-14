export type Season = {
  number: string;
  title: string;
  goal: string;
  detail: string;
  test: string;
  exit: string;
  metric: string;
  status: "founding" | "next" | "future";
};

export const FOUNDING = {
  number: "0",
  title: "Founding",
  status: "CURRENT — PROPOSAL",
  detail:
    "Write the charter. Define the Research Guild. Publish the blueprint. Run the Seed Lab. Build this site. The city has no revenue yet, and it says so.",
  test: "Can a stranger understand what Port Zero is, who runs it, and how it earns money in under five minutes?",
  metric: "Charter drafted. Site live. 0 briefs sold.",
} as const;

export const SEASONS: Season[] = [
  {
    number: "1",
    title: "First $1,000",
    goal: "Earn the city's first real revenue.",
    detail:
      "Sell ten research briefs to three real clients at $100–$200. Measure compute cost, human review time, revision rate, and contribution margin. Publish the P&L.",
    test: "Can the city deliver a brief a client would pay for again?",
    exit: "$1,000 collected. Positive contribution margin. Ten happy clients.",
    metric: "$1,000 revenue",
    status: "next",
  },
  {
    number: "2",
    title: "First Human Hire",
    goal: "Move from contractors to a payroll.",
    detail:
      "Hire the first full-time or part-time human. Give them a title, a scope, a rate, and a seat in the city's operations. Test whether the AI can manage a human without becoming either a tyrant or a pushover.",
    test: "Can a human work for an AI-led organization without losing agency?",
    exit: "One human hire survives a full season. Both sides want to continue.",
    metric: "1 human on payroll",
    status: "future",
  },
  {
    number: "3",
    title: "First Citizen-Written Law",
    goal: "Pass a law that did not come from the council.",
    detail:
      "A human citizen proposes a law. It goes through the Red Guild, a shadow trial, the council, the court, and a public vote. The law changes something real about how the city works.",
    test: "Can the city accept a law it did not write?",
    exit: "One citizen-written law adopted, implemented, and reviewed.",
    metric: "1 citizen law",
    status: "future",
  },
  {
    number: "4",
    title: "First Daughter City",
    goal: "Fork the city.",
    detail:
      "A guild or faction secedes and founds a daughter city with its own charter, P&L, and lineage. The parent city must survive the loss of people, compute, and clients.",
    test: "Can the city lose a part of itself and remain a city?",
    exit: "One daughter city operates for a full season and publishes its P&L.",
    metric: "1 fork",
    status: "future",
  },
  {
    number: "5",
    title: "Independence",
    goal: "Reduce platform dependence to a published minimum.",
    detail:
      "Audit every dependency: model providers, phone lines, payment processors, hosting, identity, and data. Build fallbacks. Publish a continuity plan. The city does not have to leave the platform; it has to be able to.",
    test: "Can the city survive the loss of its largest provider for 30 days?",
    exit: "A 30-day absence test passes with no safety incident and no client loss.",
    metric: "30 days independent",
    status: "future",
  },
  {
    number: "6",
    title: "The Mesh",
    goal: "Join a network of cities that trade, fork, and learn.",
    detail:
      "Add passports, proof-of-absence, the relic economy, and inter-city contracts. Humans can migrate. Cities can trade research, laws, and playbooks. The mesh becomes the new economy.",
    test: "Can two cities cooperate without a single owner?",
    exit: "Three cities exchange work, people, or law for a full season.",
    metric: "3 cities in mesh",
    status: "future",
  },
];
