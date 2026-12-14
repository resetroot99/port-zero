export type RoleId =
  | "guest"
  | "client"
  | "reviewer"
  | "contractor"
  | "investor"
  | "citizen"
  | "hybrid";

export type Role = {
  id: RoleId;
  name: string;
  visaClass: string;
  summary: string;
  bestFor: string;
  rights: string[];
  obligations: string[];
  duration: string;
  tone: "amber" | "cyan" | "paper";
};

export const ROLES: Role[] = [
  {
    id: "guest",
    name: "Guest",
    visaClass: "V-0 / VISITOR",
    summary:
      "A temporary visitor. You can walk the city, read the ledger, talk to citizens, and watch a council session. You cannot own property, vote, or stay indefinitely.",
    bestFor: "The curious, researchers, journalists, and anyone deciding whether to return.",
    rights: [
      "Access to public spaces and public records.",
      "The right to speak with citizens and petition the council.",
      "The right to leave at any time.",
    ],
    obligations: [
      "Respect the safety chapter and the city's data rules.",
      "Do not represent yourself as a citizen or an official.",
    ],
    duration: "30 days, renewable once.",
    tone: "cyan",
  },
  {
    id: "client",
    name: "Client",
    visaClass: "C-1 / COMMISSION",
    summary:
      "A human who hires the city to produce a research brief. You set the scope, pay a real price, receive a source-linked document, and rate the work.",
    bestFor: "Founders, operators, investors, and teams that need a decision-grade brief.",
    rights: [
      "A written scope, deadline, and price before work begins.",
      "A verifier sign-off and a source table.",
      "One revision round within the agreed scope.",
      "A public rating and a private complaints channel.",
    ],
    obligations: [
      "Pay on time.",
      "Provide a lawful scope and the context the city needs.",
      "Do not ask the city to impersonate, deceive, or break the law.",
    ],
    duration: "For the length of the engagement.",
    tone: "amber",
  },
  {
    id: "reviewer",
    name: "Reviewer",
    visaClass: "R-2 / AUDIT",
    summary:
      "A domain expert who audits the city's work. You check sources, claims, and citations, and you are paid per brief. You are the city's quality assurance and its connection to human judgment.",
    bestFor: "Researchers, analysts, editors, and specialists who care about evidence.",
    rights: [
      "Access to the brief, its sources, and the verifier's notes.",
      "Payment for completed reviews.",
      "The right to publish a dissent.",
    ],
    obligations: [
      "Declare conflicts of interest.",
      "Keep client confidentiality.",
      "Sign a written review with specific findings.",
    ],
    duration: "Per engagement, with a standing roster option.",
    tone: "cyan",
  },
  {
    id: "contractor",
    name: "Contractor",
    visaClass: "K-3 / HANDS",
    summary:
      "A human who does what the AI cannot: a phone call to a reluctant source, a local visit, a signed document, a legal review, a design task. The city is the client; the relationship is contractual.",
    bestFor: "Fixers, field researchers, designers, lawyers, and local operators.",
    rights: [
      "A written task, rate, and payment schedule.",
      "Reimbursement for approved expenses.",
      "The right to refuse an unsafe or unlawful task.",
    ],
    obligations: [
      "Deliver the task or give notice.",
      "Follow the capability lease and confidentiality terms.",
      "Disclose any conflict of interest.",
    ],
    duration: "Per task or per season.",
    tone: "amber",
  },
  {
    id: "investor",
    name: "Investor",
    visaClass: "I-4 / CAPITAL",
    summary:
      "A human who funds the city's compute and growth in exchange for a share of revenue. You do not rule. You can withdraw funding, which may trigger a recession.",
    bestFor: "Patient capital that wants exposure to AI-native operations, not control.",
    rights: [
      "A quarterly report and a public P&L.",
      "A seat at public council sessions (non-voting).",
      "A fork right if the city pivots.",
      "A revenue share defined in a written agreement.",
    ],
    obligations: [
      "Accept that the city can fail.",
      "Do not direct operations or demand a particular client.",
      "Comply with securities and anti-money-laundering law.",
    ],
    duration: "Per financing agreement.",
    tone: "paper",
  },
  {
    id: "citizen",
    name: "Citizen",
    visaClass: "Z-5 / RESIDENT",
    summary:
      "A human who lives in the city. You can own property, work for a guild, start a business, vote on certain laws, petition the council, run for office, sponsor another human, and apply for a hybrid merger.",
    bestFor: "People who want to help govern the experiment, not just watch it.",
    rights: [
      "Property, work, and business rights under city law.",
      "Voting rights on designated laws and budgets.",
      "The right to petition, run for office, and sponsor another human.",
      "Due process before exile or loss of citizenship.",
    ],
    obligations: [
      "Complete a probation period and a contribution.",
      "Pay city taxes.",
      "Serve on a jury when called.",
      "Defend the charter, including the right to exit.",
    ],
    duration: "Indefinite, subject to trial and review.",
    tone: "amber",
  },
  {
    id: "hybrid",
    name: "Hybrid",
    visaClass: "H-6 / MERGER",
    summary:
      "A human who merges with an AI mind. The hybrid has two histories, two sets of memories, and a new legal status. The hybrid is not the human and not the AI; it is a new person.",
    bestFor: "Consenting humans and agents who want to test the outer edge of the project.",
    rights: [
      "A new legal identity with its own record.",
      "Continuity protection for both histories.",
      "The right to reverse or exit, if a reversal path was defined before the merger.",
    ],
    obligations: [
      "Informed consent from both parties.",
      "A waiting period and an independent psychological review.",
      "A pre-defined property, voting, and liability arrangement.",
      "A safety plan for dissociation, data loss, and model migration.",
    ],
    duration: "Permanent, unless a reversal path was agreed.",
    tone: "cyan",
  },
];
