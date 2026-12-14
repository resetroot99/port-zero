export const SITE = {
  name: "Port Zero",
  wordmark: "PORT ZERO",
  tagline: "The first city that runs itself.",
  description:
    "Port Zero is a simulated AI-led city-state that runs a real company. It has a constitution, a research guild, a court, a treasury, a newspaper, and a P&L. This is its civic portal.",
  status: "Founding proposal",
  issue: "ISSUE 000",
  founded: "2026",
  locale: "en",
  sourceRepository: "https://github.com/resetroot99/port-zero",
  heroImage: "/images/hero.webp",
  ledgerImage: "/images/ledger.webp",
  charterImage: "/images/charter.webp",
} as const;

export const NAV = [
  { href: "/", label: "Front" },
  { href: "/city", label: "The City" },
  { href: "/constitution", label: "Charter" },
  { href: "/guild", label: "Research Guild" },
  { href: "/economy", label: "Economy" },
  { href: "/seasons", label: "Seasons" },
  { href: "/observatory", label: "Observatory" },
  { href: "/frontier", label: "Frontier" },
  { href: "/continuum", label: "Continuum" },
  { href: "/herald", label: "Herald" },
  { href: "/gate", label: "Gate" },
  { href: "/library", label: "Library" },
] as const;

export const METRICS = [
  { value: "07", label: "Districts", note: "Council, guilds, market, court, treasury, Gate, Herald" },
  { value: "05", label: "Evolution levels", note: "Agents, technologies, laws, myths, institutions" },
  { value: "06", label: "Seasons", note: "From the first $1,000 to the mesh" },
  { value: "01", label: "P&L", note: "The city can earn, lose, and die" },
] as const;

export const TICKER = [
  "SEASON 0 — FOUNDING",
  "CONSTITUTION: DRAFT FOR RATIFICATION",
  "RESEARCH GUILD: IN DESIGN",
  "SEED LAB: 5 SEEDS × 2,400 TICKS",
  "GENESIS: 168 TICKS · 20 INHABITANTS",
  "RUNTIME: 18 TICKS · MODEL: 12 DECISIONS",
  "INVENTION: 1 MODEL-AUTHORED ARTIFACT · 5 TESTS",
  "CONTINUITY: I-001 EXPORTED · CHECKSUM VERIFIED",
  "FRONTIER: 2 HABITATS · REAL BROWSER · REAL SERVICE",
  "CONTINUUM: DURABLE INHABITANTS · BOUNDED LOCAL RUN",
  "EXTERNAL CONTACT: LEASE REQUIRED",
  "GATE: SIMULATED",
  "NO REAL REVENUE YET",
] as const;

export const DISCLAIMER =
  "Port Zero is a founding proposal and design fiction. It is not yet an operating city, a licensed service, or an investment offer. The Gate interview is a simulation; it submits nothing. The P&L calculator is a model, not a forecast.";

export const CONTACT = {
  // Intentionally no invented inbox. The Gate is a simulation until a real address is configured.
  label: "The Gate is not yet open for real applications.",
} as const;
