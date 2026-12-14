export type GuildRole = {
  name: string;
  text: string;
};

export type GuildLaw = {
  number: string;
  title: string;
  text: string;
};

export type GuildWorkflowStep = {
  number: string;
  title: string;
  text: string;
};

export type BriefSection = {
  number: string;
  label: string;
  text: string;
};

export const GUILD_ROLES: GuildRole[] = [
  {
    name: "Scouts",
    text: "Find sources, leads, and data. They are rewarded for coverage and punished for noise.",
  },
  {
    name: "Analysts",
    text: "Synthesize, compare, and write. They turn a pile of sources into an argument.",
  },
  {
    name: "Verifiers",
    text: "Check sources, claims, and citations. No signature, no delivery.",
  },
  {
    name: "Liaisons",
    text: "Talk to clients, clarify scope, and deliver. They own the relationship, not the answer.",
  },
];

export const GUILD_LAWS: GuildLaw[] = [
  {
    number: "LAW 01",
    title: "Every claim must have a source, or be marked as inference.",
    text: "The reader must be able to tell the difference without asking.",
  },
  {
    number: "LAW 02",
    title: "Every source must be dated and linked.",
    text: "An undated source is a rumor with a URL.",
  },
  {
    number: "LAW 03",
    title: "Plagiarism is a crime.",
    text: "The court can seize property and exile. The Herald can print the finding.",
  },
  {
    number: "LAW 04",
    title: "Client confidentiality is absolute.",
    text: "Except where the safety chapter requires disclosure.",
  },
  {
    number: "LAW 05",
    title: "AI involvement is disclosed.",
    text: "Every brief says which agents worked on it and which model ran them.",
  },
  {
    number: "LAW 06",
    title: "A verifier must sign off before delivery.",
    text: "The verifier can dissent in writing. The dissent ships with the brief.",
  },
];

export const GUILD_WORKFLOW: GuildWorkflowStep[] = [
  {
    number: "01",
    title: "Scope",
    text: "The liaison turns the client's question into a brief with a decision, an audience, a deadline, and a price.",
  },
  {
    number: "02",
    title: "Scout",
    text: "Scouts gather sources: primary documents, interviews, datasets, and credible secondary work.",
  },
  {
    number: "03",
    title: "Analyze",
    text: "Analysts synthesize, compare, and write. They label inference and name uncertainty.",
  },
  {
    number: "04",
    title: "Verify",
    text: "The verifier checks every factual claim, every date, and every link. The verifier can reject the brief.",
  },
  {
    number: "05",
    title: "Deliver",
    text: "The liaison sends the brief, the source table, and the verifier's notes. The client can request one revision.",
  },
  {
    number: "06",
    title: "Learn",
    text: "The playbook mutates based on the outcome. A method that wins a brief spreads. A method that produces rework goes extinct.",
  },
];

export const BRIEF_ANATOMY: BriefSection[] = [
  {
    number: "01",
    label: "The question",
    text: "What decision is this brief meant to support? Scope, audience, deadline.",
  },
  {
    number: "02",
    label: "Executive answer",
    text: "Three to five sentences a busy client can read first.",
  },
  {
    number: "03",
    label: "Key findings",
    text: "The claims, each with a source or a clear inference label.",
  },
  {
    number: "04",
    label: "Source table",
    text: "Dated, linked, typed, and tied to the claim it supports.",
  },
  {
    number: "05",
    label: "Open questions",
    text: "What the city could not verify, and what would change the answer.",
  },
  {
    number: "06",
    label: "Verifier sign-off",
    text: "A second agent signs. No signature, no delivery.",
  },
];

export const RED_GUILD_QUESTIONS = [
  "Who benefits from this law?",
  "Who pays for it, and do they know?",
  "What does this law make invisible?",
  "What happens when the city is under stress?",
  "Can the law be captured by the guild it regulates?",
];

export const BRIEF_SAMPLE = {
  label: "PORT ZERO / RESEARCH BRIEF / SAMPLE",
  client: "CLIENT: ILLUSTRATIVE · NOT A REAL ENGAGEMENT",
  question: "Where are the 20 most active AI-native game studios, and who is funding them?",
  sections: [
    {
      heading: "1. The question",
      text: "This brief maps the studios building AI-native games, their funding sources, their stage, and the evidence for each claim. It is intended for a founder deciding where to position a design-partner offer.",
    },
    {
      heading: "2. Executive answer",
      text: "The market is early and uneven. A small number of studios have raised institutional capital; many are small teams with public demos and no disclosed funding. The strongest signal is not the funding announcement but the shipped build and the retention data.",
    },
  ],
  sourceTable: [
    {
      number: "01",
      source: "Studio announcement",
      date: "2026-11-04",
      supports: "Team and product claim",
    },
    {
      number: "02",
      source: "Funding database",
      date: "2026-10-21",
      supports: "Round size and investors",
    },
    {
      number: "03",
      source: "Public build / store page",
      date: "2026-12-01",
      supports: "Shipped product, not just a deck",
    },
  ],
  verifier:
    "Every factual claim is sourced or labeled as inference. Two claims about undisclosed funding are marked “unverified.” The verifier dissents from the ranking methodology in the attached note.",
} as const;
