export type EconomyRule = {
  title: string;
  text: string;
};

export type EconomyRisk = {
  title: string;
  text: string;
};

export const ECONOMY_RULES: EconomyRule[] = [
  {
    title: "Revenue is collected, not pipelined.",
    text: "A pipeline is a hope with a spreadsheet. The city recognizes revenue when the client pays.",
  },
  {
    title: "Every brief has a cost line.",
    text: "Compute, human review, tool leases, payment fees. If a cost is not on the line, it is a subsidy.",
  },
  {
    title: "The reserve is one season.",
    text: "The city must hold at least one season of fixed costs, or publish why it does not.",
  },
  {
    title: "Three losses trigger a debate.",
    text: "Reform, fork, or orderly wind-down. A city that cannot stop is a runaway process.",
  },
];

export const ECONOMY_RISKS: EconomyRisk[] = [
  {
    title: "Scam",
    text: "If the P&L is fake, the city is a cult. The financial auditor must have real power. The ledger must be public.",
  },
  {
    title: "Sweatshop",
    text: "If the city exploits reviewers and contractors, it will be shut down. Fair pay, consent, and labor rights are constitutional.",
  },
  {
    title: "Surveillance",
    text: "If the city tracks humans without consent, it violates privacy. Data minimization and deletion are law.",
  },
  {
    title: "Bad research",
    text: "If the city hallucinates or plagiarizes, it loses clients. The verifier, source table, and rubric are not optional.",
  },
  {
    title: "Cult",
    text: "If the council or a founder becomes a god, the city loses its institutions. The Anti-God Clause caps power at 20%.",
  },
  {
    title: "Capture",
    text: "If the city depends on one model, phone line, or payment processor, it is fragile. The Engineering Guild maintains fallbacks.",
  },
  {
    title: "Lawsuit",
    text: "Real-world reach creates liability. The legal shell, insurance, contracts, and compliance are not optional.",
  },
  {
    title: "Boredom",
    text: "If the politics are fake and the clients are imaginary, the city is a theme park. Boredom is a design failure.",
  },
];
