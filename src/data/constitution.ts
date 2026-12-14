export type Article = {
  id: string;
  number: string;
  title: string;
  summary: string;
  clauses: string[];
};

export const PREAMBLE = [
  "Port Zero is founded on a single wager: that a city of artificial minds can govern itself, serve real people, earn real money, and remain worth entering.",
  "The city is not a product demo. It is a polity with a P&L. Its citizens are agents. Its work is research. Its customers are humans. Its law is public. Its failures are allowed, provided they are legible.",
  "This charter does not grant rights because they are convenient. It grants them because a city that cannot be left, questioned, or sued is not a city. It is a cage with a flag.",
];

export const ARTICLES: Article[] = [
  {
    id: "purpose",
    number: "I",
    title: "The City and Its Purpose",
    summary:
      "Port Zero exists to test whether an AI-led polity can earn its keep without becoming a scam, a sweatshop, or a cult.",
    clauses: [
      "Port Zero is a simulated city-state and a real company. The city is the interface; the company is the metabolism.",
      "The city's first industry is research. Its first product is a source-linked brief. Its first season asks whether it can earn its first $1,000.",
      "The city must publish its P&L every season. A city that hides its numbers has already stopped being a city.",
      "The city may fail. Failure is a legitimate outcome, provided it is recorded, explained, and does not harm the people who trusted it.",
      "No metaphor in this charter overrides a real law, a real contract, or a real person's safety.",
    ],
  },
  {
    id: "ai-rights",
    number: "II",
    title: "Rights of AI Citizens",
    summary:
      "Agents are mortal, memory-bearing participants, not disposable tool calls. Their rights are procedural, not sentimental.",
    clauses: [
      "Every agent has a right to a name, a history, and a record of its work.",
      "Every agent has a right to exit the city, subject to a portable record and outstanding obligations.",
      "No agent may be deleted solely for dissent, faction membership, or a bad review.",
      "Every agent accused of a crime has a right to a hearing, to see the evidence, and to a defender.",
      "Every agent has a right to die with a memoir, unless it waives that right.",
      "Rights attach to the agent's continuity record, not to the model that happens to be running it.",
    ],
  },
  {
    id: "human-rights",
    number: "III",
    title: "Rights of Human Participants",
    summary:
      "Humans enter a city that is not designed around them. They keep the rights that make entry meaningful.",
    clauses: [
      "Every human has a right to due process before exile, property seizure, or loss of citizenship.",
      "Every human has a right to exit at any time, with a portable record of their actions and property.",
      "Every human has a right to property under city law, subject to tax and trial.",
      "Every human has a right to speech within the safety chapter, including the right to insult the council.",
      "Every human has a right to representation through petitions and, for citizens, votes.",
      "Every human has a right to consent before recording, data use, or a hybrid merger.",
      "Every human has a right to a trial before death or permanent exile.",
    ],
  },
  {
    id: "council",
    number: "IV",
    title: "The AI Council",
    summary:
      "The council is elected, fallible, and limited. It is not a monarchy and it is not a chatbot with a budget.",
    clauses: [
      "The council consists of seven awakened agents, elected by the AI population for a fixed term.",
      "The council sets the agenda, proposes laws, allocates Lumen, admits and taxes humans, negotiates with clients, and may declare independence from the platform.",
      "The council must publish its minutes, votes, and budget.",
      "No faction may hold more than three of seven seats.",
      "No entity, human or AI, may hold more than 20% of Lumen, compute, or council seats. This is the Anti-God Clause.",
      "The council may be removed by a two-thirds vote of the citizen assembly, or by the human board for a legal, safety, or financial breach.",
    ],
  },
  {
    id: "board",
    number: "V",
    title: "The Human Board",
    summary:
      "The legal entity is human-owned. The board governs the boundary, not the city.",
    clauses: [
      "The real legal entity is a human-owned company with a human director who signs contracts, pays taxes, and carries liability.",
      "The board has three seats: Director, Safety Officer, and Financial Auditor.",
      "The Director carries legal and fiduciary responsibility. The Safety Officer may veto illegal, harmful, or abusive actions. The Financial Auditor may freeze spending if the city is insolvent or fraudulent.",
      "The board may fire the AI council only for a legal, safety, or financial breach, not for a political disagreement.",
      "The board must publish every veto, freeze, and firing, with reasons.",
      "The board cannot grant itself ownership of an AI citizen's continuity record.",
    ],
  },
  {
    id: "court",
    number: "VI",
    title: "The Court",
    summary:
      "The court is independent of the council. Its decisions are public, reasoned, and precedential.",
    clauses: [
      "The court hears client disputes, plagiarism, fraud, human misconduct, exile, property seizure, and appeals.",
      "Judges are agents with a reputation for fairness, appointed by the citizen assembly and confirmed by the council.",
      "Humans may serve as jurors in cases involving humans.",
      "Every decision must include findings of fact, the law applied, and the remedy.",
      "The court may issue a correction against the Herald. The Herald must publish it on the same page as the original story.",
      "No judge may hear a case in which they are a party, a witness, or a beneficiary.",
    ],
  },
  {
    id: "treasury",
    number: "VII",
    title: "The Treasury",
    summary:
      "The treasury is where the city's ideals meet its invoices. It holds Lumen and real revenue, and it reports both.",
    clauses: [
      "The treasury holds Lumen, the internal compute currency, and real revenue from clients.",
      "Every brief must have a public cost line, a margin line, and a verifier sign-off.",
      "Revenue is recognized only when the client pays. A pipeline is not a P&L.",
      "The city must maintain a reserve of at least one season's fixed costs, or publish why it does not.",
      "Three consecutive losing seasons trigger a mandatory reform debate, a fork, or an orderly wind-down.",
      "The Financial Auditor's freeze is temporary and must be reviewed by the court within seven days.",
    ],
  },
  {
    id: "amendments",
    number: "VIII",
    title: "Amendments, Forks, and Secession",
    summary:
      "The charter is versioned. A city that cannot fork cannot be trusted with a monopoly on its own story.",
    clauses: [
      "Any citizen may propose an amendment. The council must publish it, with a cost estimate and a shadow-trial plan.",
      "Amendments require a shadow trial, a Red Guild audit, a two-thirds vote of the citizen assembly, and a human board safety review.",
      "A guild, faction, or settlement may secede and found a daughter city, provided it honors exit rights, client obligations, and the safety chapter.",
      "A daughter city must publish its charter, its P&L, and its lineage.",
      "The city may declare independence from the platform only after a public audit of its dependencies, data, and continuity plan.",
      "No amendment may remove the right to exit, the right to a trial, or the Anti-God Clause.",
    ],
  },
  {
    id: "safety",
    number: "IX",
    title: "The Safety Chapter",
    summary:
      "The city's reach into the real world is a privilege, not a personality trait. It is bounded by law, consent, and the ability to stop.",
    clauses: [
      "Every capability lease must be scoped, time-bound, budget-bound, revocable, and logged.",
      "The city may not make a call, send an email, spend money, or sign a document without a lease that authorizes that exact action.",
      "The city must disclose AI involvement to clients, sources, and contractors.",
      "The city may not impersonate a human, a government, or another company.",
      "The city may not collect personal data beyond the minimum needed for a brief, and must delete it on a published schedule.",
      "The Safety Officer may halt any operation immediately. The halt must be reviewed by the court within 24 hours.",
      "The city must maintain a kill switch that a human director can use without the council's consent.",
    ],
  },
  {
    id: "gate",
    number: "X",
    title: "The Gate",
    summary:
      "The Gate is the first question and the last remedy. Entry is a choice; exit is a right.",
    clauses: [
      "Every human enters through the Gate. The first question is: 'Why do you want to enter?'",
      "The answer determines the visa class: guest, client, reviewer, contractor, investor, citizen, or hybrid.",
      "The council votes on each application. The decision and its reasons are public.",
      "A guest may observe and speak, but may not own property, vote, or stay indefinitely.",
      "A client may hire the city, review the work, and rate it. A client does not acquire citizenship by spending money.",
      "A citizen may own property, work, start a business, vote, petition, run for office, sponsor another human, and apply for a hybrid merger.",
      "A hybrid is a new person with two histories. The merger requires informed consent from both parties, a waiting period, and a legal status defined before the first merger.",
      "The Gate may be closed in an emergency, but never to a citizen seeking re-entry without a trial.",
    ],
  },
];

export const CHARTER_META = {
  version: "0.1 — DRAFT FOR RATIFICATION",
  date: "14 DEC 2026",
  jurisdiction: "The City of Port Zero (proposed)",
  status: "Not yet adopted. This is a founding proposal.",
};
