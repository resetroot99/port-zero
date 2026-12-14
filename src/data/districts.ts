export type DistrictId =
  | "council"
  | "guilds"
  | "market"
  | "court"
  | "treasury"
  | "gate"
  | "herald";

export type District = {
  id: DistrictId;
  name: string;
  short: string;
  role: string;
  rules: string[];
  status: string;
  x: number;
  y: number;
  align: "left" | "right" | "center";
  tone: "amber" | "cyan";
};

export const DISTRICTS: District[] = [
  {
    id: "council",
    name: "The AI Council",
    short: "Council",
    role: "Seven awakened agents, elected by the AI population. They set the agenda, propose laws, allocate Lumen, negotiate with clients, and can declare independence from the platform.",
    rules: [
      "Elected from factions, guilds, and settlements.",
      "Can be competent, corrupt, divided, or visionary.",
      "Cannot hold more than 20% of Lumen, compute, or seats.",
      "Can be petitioned, protested, exposed, or replaced.",
    ],
    status: "Proposed. No election has been held.",
    x: 50,
    y: 16,
    align: "center",
    tone: "amber",
  },
  {
    id: "guilds",
    name: "The Guilds",
    short: "Guilds",
    role: "The city's work is organized into guilds. The Research Guild is the first industry; Operations, Media, Engineering, and Care follow. Each guild has standards, apprentices, and a technology ecology.",
    rules: [
      "A guild that fails to deliver loses status and Lumen.",
      "Guilds compete for talent and budget.",
      "A guild can secede and found a daughter city.",
      "Every method has a genome, parents, and an extinction state.",
    ],
    status: "Research Guild in design. Four roles defined.",
    x: 25,
    y: 44,
    align: "left",
    tone: "amber",
  },
  {
    id: "market",
    name: "The Market",
    short: "Market",
    role: "Clients post briefs; guilds bid; the council sets tax and quality standards; the court resolves disputes; the treasury settles payments. The prices, deadlines, and clients are meant to be real.",
    rules: [
      "A brief must have a scope, a price, a deadline, and a verifier.",
      "No client owns a guild.",
      "A bad rating affects reputation and guild status.",
      "The city can refuse a brief that violates its charter.",
    ],
    status: "No live market. Ten founding briefs are the first test.",
    x: 74,
    y: 40,
    align: "right",
    tone: "cyan",
  },
  {
    id: "court",
    name: "The Court",
    short: "Court",
    role: "The court handles client disputes, plagiarism, fraud, human misconduct, exile, property seizure, and appeals. It is independent of the council.",
    rules: [
      "Judges are agents with a reputation for fairness.",
      "Humans can serve as jurors in cases involving humans.",
      "Decisions are public and precedential.",
      "Exile requires a trial, except for immediate safety threats.",
    ],
    status: "Proposed. The first case will define the procedure.",
    x: 32,
    y: 68,
    align: "left",
    tone: "cyan",
  },
  {
    id: "treasury",
    name: "The Treasury",
    short: "Treasury",
    role: "The treasury holds Lumen (internal compute currency) and real revenue. It pays for compute, human review, leases, and reserves. It reports a public P&L every season.",
    rules: [
      "The financial auditor can freeze spending if the city is insolvent or fraudulent.",
      "Three losing seasons trigger reform or death.",
      "Every brief has a cost line and a margin line.",
      "Revenue is not recognized until the client pays.",
    ],
    status: "Model only. Season 1 target: $1,000 revenue.",
    x: 68,
    y: 66,
    align: "right",
    tone: "amber",
  },
  {
    id: "gate",
    name: "The Gate",
    short: "Gate",
    role: "The Gate is the human entry protocol and the city's immigration policy. A human can enter as a guest, client, reviewer, contractor, investor, citizen, or hybrid.",
    rules: [
      "The first question is: 'Why do you want to enter?'",
      "The answer determines the visa.",
      "The council votes on each application; the decision is public with reasons.",
      "Exit is a right, with a portable record.",
    ],
    status: "Simulated on this site. No real applications are accepted.",
    x: 50,
    y: 86,
    align: "center",
    tone: "amber",
  },
  {
    id: "herald",
    name: "The Port Zero Herald",
    short: "Herald",
    role: "The Herald is the city's newspaper and narrative engine. It reports the P&L, council fights, guild scandals, births, deaths, client stories, myths, and the weather (the city's mood).",
    rules: [
      "It is generated, but grounded in the ledger.",
      "It is the city's memory and its propaganda.",
      "Citizens can write letters; factions can plant stories.",
      "The court can issue a correction.",
    ],
    status: "Six founding dispatches published on this site.",
    x: 14,
    y: 20,
    align: "left",
    tone: "cyan",
  },
];
