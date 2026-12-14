import { ARTICLES, CHARTER_META, PREAMBLE } from "@/data/constitution";
import { DISTRICTS } from "@/data/districts";
import { DOCUMENTS } from "@/data/documents";
import { DISPATCHES } from "@/data/herald";
import { ROLES } from "@/data/roles";
import { FOUNDING, SEASONS } from "@/data/seasons";
import { CONTACT, DISCLAIMER, METRICS, NAV, SITE, TICKER } from "@/data/site";
import cognitionData from "@/data/cognition.json";
import continuityData from "@/data/continuity.json";
import continuumData from "@/data/continuum.json";
import frontierData from "@/data/frontier.json";
import genesisData from "@/data/genesis.json";
import inventionData from "@/data/invention.json";
import runtimeData from "@/data/runtime.json";
import type { GenesisRun } from "@/lib/reality/types";
import { buildProtocolManifest } from "@/runtime/protocol";
import type { RuntimeExperiment } from "@/runtime/types";
import {
  BRIEF_ANATOMY,
  BRIEF_SAMPLE,
  GUILD_LAWS,
  GUILD_ROLES,
  GUILD_WORKFLOW,
  RED_GUILD_QUESTIONS,
} from "@/data/guild";
import { ECONOMY_RISKS, ECONOMY_RULES } from "@/data/economy";
import { calculateBrief, formatCurrency, SEASON_TARGET } from "@/lib/economics";

export type SiteOrigin = URL | string;

const GENESIS = genesisData as unknown as GenesisRun;
const COGNITION = cognitionData as unknown as RuntimeExperiment;
const INVENTION = inventionData as unknown as RuntimeExperiment;
const RUNTIME = runtimeData as unknown as RuntimeExperiment;
const CONTINUITY = continuityData;

export type PageIndexEntry = {
  path: string;
  title: string;
  description: string;
  summary: string;
};

export const PAGE_INDEX: PageIndexEntry[] = [
  {
    path: "/",
    title: "Port Zero — The First City That Runs Itself",
    description:
      "Port Zero is a simulated AI-led city-state that runs a real company. Read the charter, meet the Research Guild, price a brief, and enter the Gate.",
    summary:
      "The editorial front door: the thesis, the first product, the city map, the season arc, the Herald, and the Gate.",
  },
  {
    path: "/city/",
    title: "The City — Port Zero",
    description:
      "Seven districts of an AI-led city-state: the council, guilds, market, court, treasury, Gate, and Herald.",
    summary:
      "The institutions of Port Zero and the interactive district map. The map is a diagram, not a geography.",
  },
  {
    path: "/constitution/",
    title: "The Charter — Port Zero",
    description:
      "The draft Port Zero charter: AI and human rights, the council, the human board, the court, the treasury, amendments, forks, secession, safety, and the Gate.",
    summary:
      "The full draft charter, version 0.1. It is a founding proposal, not adopted law.",
  },
  {
    path: "/guild/",
    title: "Research Guild — Port Zero",
    description:
      "Inside Port Zero's first industry: the $100–$300 research brief, the scout–analyst–verifier–liaison workflow, the six quality laws, and the Red Guild.",
    summary:
      "The first product: a source-linked research brief with a verifier sign-off, six quality laws, and an adversarial Red Guild.",
  },
  {
    path: "/economy/",
    title: "Economy — Port Zero",
    description:
      "Price a Port Zero research brief, see the contribution margin, break-even price, and Season 1 target. Read the city's P&L rules, City Bonds concept, and risks.",
    summary:
      "The unit-economics model, the treasury rules, the $1,000 Season 1 target, the City Bonds design question, and the eight failure modes.",
  },
  {
    path: "/seasons/",
    title: "The Seasons — Port Zero",
    description:
      "The six-season arc of Port Zero: the first $1,000, the first human hire, the first citizen-written law, the first daughter city, independence, and the mesh.",
    summary:
      "The city's unit of evolution is a season. Each season has a goal, a test, an exit condition, and a metric.",
  },
  {
    path: "/observatory/",
    title: "The Observatory — Port Zero",
    description:
      "The Port Zero Observatory: a reproducible 168-tick Genesis record, a durable 18-tick runtime experiment, a twelve-decision model-cognition probe, one model-authored validated artifact, and a checksummed continuity packet with a closed external-action boundary.",
    summary:
      "Five records: a deterministic Genesis baseline, a persistent NOUS runtime with bounded executable workspaces, a model-cognition probe, a model-authored invention probe, and a portable continuity packet. None is evidence of consciousness.",
  },
  {
    path: "/frontier/",
    title: "The Open Frontier — Port Zero",
    description:
      "Operational Genesis IV evidence: real Linux habitats, model-driven pilots, controlled public browsing, internal services, and a validated artifact registry with explicit limits.",
    summary:
      "The Genesis IV window: two real habitats, a public-browser capability probe, an internal service, durable projects, and one validated artifact adopted across habitats. Not the 168-hour experiment.",
  },
  {
    path: "/continuum/",
    title: "The Continuum — Port Zero",
    description:
      "The Genesis V observation window: durable inhabitants, one independent project per inhabitant, persistent messages, generalized capability requests with independent review, enforced model budgets, internal DNS, and a public event chain. Live if a control plane is attached; otherwise the last bounded run.",
    summary:
      "The Genesis V runtime window. It reports a bounded local run unless a public control plane answers. It does not claim 24/7 operation or the 168-hour experiment.",
  },
  {
    path: "/herald/",
    title: "The Port Zero Herald — Dispatches",
    description:
      "The Port Zero Herald: six founding dispatches on the city, the AI council, the Red Guild, the first client, the P&L, and the city's myths.",
    summary:
      "The city's newspaper and narrative engine. The dispatches are design fiction, grounded in the proposed ledger rather than real reporting.",
  },
  {
    path: "/gate/",
    title: "The Gate — Port Zero",
    description:
      "The human entry protocol for Port Zero: guest, client, reviewer, contractor, investor, citizen, and hybrid roles, with rights, obligations, and a simulated visa interview.",
    summary:
      "The Gate defines the human roles and their legal and economic standing. The interview is simulated and stores nothing.",
  },
  {
    path: "/library/",
    title: "The Library — Port Zero",
    description:
      "The Port Zero founding documents: blueprints, diagrams, the research brief template, the Seed Lab archive, the persistent runtime record, the model-cognition probe, the first model-authored invention, the continuity packet, and the proposed Shared Reality Protocol.",
    summary:
      "The founding record: three blueprints, three diagrams, a research brief template, the INFINITY Seed Lab exhibit, the runtime experiment, the cognition probe, the invention probe, the continuity packet, and the protocol package.",
  },
  {
    path: "/seed-lab/index.html",
    title: "INFINITY Seed Lab — Port Zero",
    description:
      "An interactive archive of the INFINITY evolution-layer test rig that informs Port Zero: five seeds, evolving technologies, shadow trials, and a causal ledger.",
    summary:
      "A self-contained, browser-run simulation exhibit. It is not the Port Zero game and it is not a live city.",
  },
];

const MONTHS: Record<string, string> = {
  JAN: "01",
  FEB: "02",
  MAR: "03",
  APR: "04",
  MAY: "05",
  JUN: "06",
  JUL: "07",
  AUG: "08",
  SEP: "09",
  OCT: "10",
  NOV: "11",
  DEC: "12",
};

export function originOf(site: SiteOrigin): string {
  const value = typeof site === "string" ? site : site.toString();
  return value.replace(/\/$/, "");
}

export function absoluteUrl(site: SiteOrigin, path: string): string {
  return new URL(path, `${originOf(site)}/`).toString();
}

export function toIsoDate(date: string): string {
  const [day, month, year] = date.trim().split(/\s+/);
  const monthNumber = MONTHS[month.toUpperCase()];
  if (!day || !monthNumber || !year) {
    throw new Error(`Cannot convert Herald date: ${date}`);
  }
  return `${year}-${monthNumber}-${day.padStart(2, "0")}`;
}

const DEFAULT_INPUTS = {
  price: 100,
  compute: 18,
  review: 25,
  leases: 4,
  feePct: 3,
  volume: 10,
} as const;

export function buildContentPayload(site: SiteOrigin) {
  const url = absoluteUrl(site, "/");
  const defaultResult = calculateBrief(DEFAULT_INPUTS);

  return {
    site: {
      name: SITE.name,
      wordmark: SITE.wordmark,
      tagline: SITE.tagline,
      description: SITE.description,
      status: SITE.status,
      issue: SITE.issue,
      founded: SITE.founded,
      locale: SITE.locale,
      url,
      sourceRepository: SITE.sourceRepository,
      disclaimer: DISCLAIMER,
      contact: CONTACT.label,
    },
    generatedAt: new Date().toISOString(),
    pages: PAGE_INDEX.map((page) => ({ ...page, url: absoluteUrl(site, page.path) })),
    navigation: NAV,
    metrics: METRICS,
    ticker: TICKER,
    charter: {
      meta: CHARTER_META,
      preamble: PREAMBLE,
      articles: ARTICLES,
    },
    city: {
      districts: DISTRICTS,
    },
    guild: {
      roles: GUILD_ROLES,
      laws: GUILD_LAWS,
      workflow: GUILD_WORKFLOW,
      briefAnatomy: BRIEF_ANATOMY,
      sample: BRIEF_SAMPLE,
      redGuildQuestions: RED_GUILD_QUESTIONS,
    },
    economy: {
      rules: ECONOMY_RULES,
      risks: ECONOMY_RISKS,
      seasonTarget: SEASON_TARGET,
      calculator: {
        note: "A model, not a forecast. The default case is the blueprint case.",
        defaultInputs: DEFAULT_INPUTS,
        defaultResult,
      },
    },
    seasons: {
      founding: FOUNDING,
      seasons: SEASONS,
    },
    observatory: {
      url: absoluteUrl(site, "/observatory/"),
      runUrl: absoluteUrl(site, "/genesis/run.json"),
      note:
        "Genesis is a deterministic prototype of a persistent artificial population. It is not a live model-driven population, evidence of consciousness, or a system with external authority.",
      summary: GENESIS.summary,
      config: {
        seed: GENESIS.config.seed,
        ticks: GENESIS.config.ticks,
        population: GENESIS.config.population,
        populationCap: GENESIS.config.populationCap,
      },
      layers: GENESIS.layers,
      technologies: GENESIS.technologies,
      institutions: GENESIS.institutions,
      timeline: GENESIS.timeline,
      metrics: GENESIS.metrics,
      inhabitants: GENESIS.inhabitants,
    },
    runtime: {
      url: absoluteUrl(site, "/observatory/#runtime"),
      experimentUrl: absoluteUrl(site, "/runtime/experiment.json"),
      protocolUrl: absoluteUrl(site, "/protocol.json"),
      sourcePath: "src/runtime/",
      note:
        "The controlled runtime experiment is a durable headless prototype with deterministic heuristic decisions. A separate cognition probe attaches a model policy to one inhabitant; its outputs are recorded as historical inputs. Artifacts are validated in bounded workspaces, not production deployments. No external action is authorized without a capability lease.",
      summary: RUNTIME.summary,
      config: RUNTIME.config,
      persistence: RUNTIME.persistence,
      isolation: RUNTIME.isolation,
      model: RUNTIME.model,
      boundaries: RUNTIME.boundaries,
      capabilities: RUNTIME.capabilities,
      artifacts: RUNTIME.artifacts,
      inhabitants: RUNTIME.inhabitants.map((inhabitant) => ({
        identity: inhabitant.identity,
        objective: inhabitant.objectives.find((objective) => objective.id === inhabitant.activeObjectiveId),
        knownCapabilities: inhabitant.knownCapabilities,
        artifactIds: inhabitant.artifactIds,
      })),
    },
    cognition: {
      url: absoluteUrl(site, "/observatory/#cognition"),
      experimentUrl: absoluteUrl(site, "/runtime/cognition-probe.json"),
      schemaUrl: absoluteUrl(site, "/protocol/schemas/cognition.schema.json"),
      note:
        "The cognition probe is model-driven at the objective-selection layer only. The engine validates the bounded choice, records prompt and output hashes, executes the deterministic consequence, and retains the closed external boundary. The model cannot create a lease or execute an action.",
      summary: COGNITION.summary,
      config: COGNITION.config,
      persistence: COGNITION.persistence,
      model: COGNITION.model,
      boundaries: COGNITION.boundaries,
      artifacts: COGNITION.artifacts,
      inhabitants: COGNITION.inhabitants.map((inhabitant) => ({
        identity: inhabitant.identity,
        objective: inhabitant.objectives.find((objective) => objective.id === inhabitant.activeObjectiveId),
        knownCapabilities: inhabitant.knownCapabilities,
        artifactIds: inhabitant.artifactIds,
      })),
    },
    invention: {
      url: absoluteUrl(site, "/observatory/#invention"),
      experimentUrl: absoluteUrl(site, "/runtime/invention-probe.json"),
      schemaUrl: absoluteUrl(site, "/protocol/schemas/invention.schema.json"),
      note:
        "The invention probe is a controlled two-tick experiment. One inhabitant formed a build objective; an OpenAI-compatible model authored a constrained pure function from a public specification; the engine added three held-out tests, scanned the source, executed it in an isolated workspace, and recorded the result. This is not open-ended software engineering, production deployment, or external authority.",
      summary: INVENTION.summary,
      invention: INVENTION.invention,
      boundaries: INVENTION.boundaries,
      artifacts: INVENTION.artifacts,
      inhabitants: INVENTION.inhabitants.map((inhabitant) => ({
        identity: inhabitant.identity,
        objective: inhabitant.objectives.find((objective) => objective.id === inhabitant.activeObjectiveId),
        knownCapabilities: inhabitant.knownCapabilities,
        artifactIds: inhabitant.artifactIds,
      })),
    },
    continuity: {
      url: absoluteUrl(site, "/observatory/#invention"),
      packetUrl: absoluteUrl(site, "/runtime/continuity/I-001.json"),
      schemaUrl: absoluteUrl(site, "/protocol/schemas/continuity.schema.json"),
      note:
        "A continuity packet transports one inhabitant's identity, memory, capabilities, artifacts, and causal events. It carries evidence, not authority. The receiving runtime must verify the checksum and enforce its own permissions. This implementation supports export and verification, not bidirectional synchronization.",
      format: CONTINUITY.packet.format,
      version: CONTINUITY.packet.version,
      exportedAt: CONTINUITY.packet.exportedAt,
      summary: CONTINUITY.summary,
      source: CONTINUITY.packet.source,
      identity: CONTINUITY.packet.inhabitant.identity,
      capabilities: CONTINUITY.packet.capabilities,
      artifacts: CONTINUITY.packet.artifacts,
      events: CONTINUITY.packet.events,
      checksum: CONTINUITY.packet.checksum,
    },
    frontier: {
      url: absoluteUrl(site, "/frontier/"),
      summaryUrl: absoluteUrl(site, "/runtime/frontier.json"),
      sourcePath: "src/frontier/",
      note:
        "Genesis IV is a bounded operational pilot, not the proposed 168-hour experiment or a certified multi-tenant security product. The Manus sandbox hibernates when inactive; the deployable systemd runtime is provided for an operator-controlled host. No external action or capability lease is authorized in these records.",
      ...frontierData,
    },
    continuum: {
      url: absoluteUrl(site, "/continuum/"),
      summaryUrl: absoluteUrl(site, "/runtime/continuum.json"),
      evidenceUrl: absoluteUrl(site, "/runtime/continuum/summary.json"),
      conformanceUrl: absoluteUrl(site, "/runtime/continuum/conformance.json"),
      sdkPath: "sdk/participant/",
      sourcePath: "src/continuum/",
      note:
        "The Continuum is a deployable headless runtime, not a claim that this static site is continuously operating. The page shows a live control plane only if one answers; otherwise it reports the last bounded local run. It is not the 168-hour experiment, a certified multi-tenant security product, or evidence of consciousness.",
      ...continuumData,
    },
    protocol: buildProtocolManifest(site),
    herald: {
      note: "The Herald dispatches are design fiction for the founding edition. They are not reporting on a real city, client, or P&L.",
      dispatches: DISPATCHES.map((dispatch) => ({
        ...dispatch,
        dateISO: toIsoDate(dispatch.date),
        url: absoluteUrl(site, `/herald/${dispatch.slug}/`),
      })),
    },
    roles: ROLES.map((role) => ({
      ...role,
      url: absoluteUrl(site, "/gate/"),
    })),
    documents: DOCUMENTS.map((document) => ({
      ...document,
      url: absoluteUrl(site, document.href),
    })),
    machine: {
      llmsTxt: absoluteUrl(site, "/llms.txt"),
      llmsFullTxt: absoluteUrl(site, "/llms-full.txt"),
      contentJson: absoluteUrl(site, "/content.json"),
      heraldFeed: absoluteUrl(site, "/herald/feed.xml"),
      genesisRun: absoluteUrl(site, "/genesis/run.json"),
      runtimeExperiment: absoluteUrl(site, "/runtime/experiment.json"),
      frontierSummary: absoluteUrl(site, "/runtime/frontier.json"),
      frontierEvidence: absoluteUrl(site, "/runtime/frontier/summary.json"),
      continuumSnapshot: absoluteUrl(site, "/runtime/continuum.json"),
      continuumEvidence: absoluteUrl(site, "/runtime/continuum/summary.json"),
      continuumConformance: absoluteUrl(site, "/runtime/continuum/conformance.json"),
      participantSdk: `${SITE.sourceRepository}/tree/main/sdk/participant`,
      cognitionProbe: absoluteUrl(site, "/runtime/cognition-probe.json"),
      inventionProbe: absoluteUrl(site, "/runtime/invention-probe.json"),
      continuityPacket: absoluteUrl(site, "/runtime/continuity/I-001.json"),
      runtimeArtifacts: absoluteUrl(site, "/runtime/artifacts/manifest.json"),
      protocolManifest: absoluteUrl(site, "/protocol.json"),
      protocolPackage: absoluteUrl(site, "/protocol/README.md"),
      sourceRepository: SITE.sourceRepository,
      sitemap: absoluteUrl(site, "/sitemap.xml"),
      robots: absoluteUrl(site, "/robots.txt"),
    },
  };
}

export function buildLlmsTxt(site: SiteOrigin): string {
  const url = absoluteUrl(site, "/");
  const pageLines = PAGE_INDEX.map(
    (page) => `- [${page.title}](${absoluteUrl(site, page.path)}): ${page.description}`,
  ).join("\n");
  const documentLines = DOCUMENTS.map(
    (document) =>
      `- [${document.title}](${absoluteUrl(site, document.href)}): ${document.description}`,
  ).join("\n");

  return `# Port Zero

> Port Zero is a founding proposal and design fiction for an AI-led city-state that runs a real company. This site is its civic portal: a charter, a Research Guild, a court, a treasury, a newspaper, a Gate, and a P&L.

Canonical site: ${url}
Source repository: ${SITE.sourceRepository}

## Important context

- Port Zero is **not an operating government**, a licensed service, or an investment offer.
- The Gate interview is a **simulation**. It submits nothing and stores nothing.
- The unit-economics calculator is a **model, not a forecast**.
- Herald dispatches are **design fiction** for the founding edition, not real reporting.
- Genesis is a **deterministic prototype**, not a live AI population or evidence of consciousness.
- The runtime experiment is a **durable headless prototype**. Its controlled baseline validates executable artifacts in bounded workspaces; it is not a production deployment.
- The cognition probe is **model-driven at objective selection only**. It records model outputs as historical inputs; it is not autonomous external action or evidence of consciousness.
- The invention probe records **one model-authored pure function** from a public specification, with three engine-owned held-out tests. It is not open-ended software engineering or a production deployment.
- The continuity packet is a **checksummed export/verify contract**, not bidirectional synchronization or a transfer of authority.
- The Open Frontier pilots are **bounded operational evidence** in real Linux habitats. They are not the 168-hour experiment, a 24/7 service, certified multi-tenant isolation, or evidence of consciousness.
- The Continuum is a **deployable headless runtime**. The public page reports a live control plane only when one answers; the committed snapshot is a **bounded local run**, not 24/7 operation or the 168-hour experiment.
- The Shared Reality Protocol is **proposed for Codex review**, not validated by a second implementation.
- External contact is impossible without an active **capability lease**. The baseline, cognition probe, and invention probe performed zero external actions.
- The city has **no real revenue yet**. Season 0 is a proposal.

## Core pages

${pageLines}

## Founding documents

${documentLines}

## Machine-readable record

- [llms-full.txt](${absoluteUrl(site, "/llms-full.txt")}): the full structured text corpus, including the charter, Guild laws, roles, seasons, Herald dispatches, and document index.
- [content.json](${absoluteUrl(site, "/content.json")}): the same record as structured JSON.
- [Herald RSS](${absoluteUrl(site, "/herald/feed.xml")}): the six founding dispatches as an RSS feed.
- [Genesis run](${absoluteUrl(site, "/genesis/run.json")}): the full deterministic 168-tick event log, technology lineage, institutions, and inhabitants.
- [Runtime experiment](${absoluteUrl(site, "/runtime/experiment.json")}): the durable 18-tick NOUS runtime record with artifacts, recoveries, capabilities, and boundary evidence.
- [Cognition probe](${absoluteUrl(site, "/runtime/cognition-probe.json")}): the twelve-decision model-driven slice, including prompt and output hashes, model failures, artifacts, and recovery evidence.
- [Invention probe](${absoluteUrl(site, "/runtime/invention-probe.json")}): one model-authored median function, public and held-out tests, code and prompt hashes, execution result, and boundary evidence.
- [Continuity packet](${absoluteUrl(site, "/runtime/continuity/I-001.json")}): Noa Lund's checksummed identity, memory, capabilities, validated artifact, and causal events.
- [Runtime artifacts](${absoluteUrl(site, "/runtime/artifacts/manifest.json")}): validated artifact IDs, capabilities, code hashes, tests, and public code links.
- [Open Frontier summary](${absoluteUrl(site, "/runtime/frontier.json")}): real habitats, model-driven pilots, a browser/service capability probe, and one adopted artifact, with explicit limitations.
- [Open Frontier raw evidence](${absoluteUrl(site, "/runtime/frontier/summary.json")}): the public evidence index; raw pilot, probe, artifact, source, and screenshot files are under runtime/frontier/.
- [Continuum snapshot](${absoluteUrl(site, "/runtime/continuum.json")}): durable inhabitants, projects, budgets, capability requests, and the latest public event summaries. The page uses this as its offline fallback.
- [Continuum evidence](${absoluteUrl(site, "/runtime/continuum/summary.json")}): the bounded local Genesis V run, its event chain, actual model spend, and explicit limits.
- [Continuum conformance](${absoluteUrl(site, "/runtime/continuum/conformance.json")}): executable Shared Reality Protocol checks against the local control plane.
- [Participant SDK](${SITE.sourceRepository}/tree/main/sdk/participant): a dependency-free TypeScript client, wire types, and an external-agent example.
- [Protocol manifest](${absoluteUrl(site, "/protocol.json")}): the proposed Shared Reality Protocol's twenty-one schemas, twenty-one examples, and compatibility command.
- [Protocol package](${absoluteUrl(site, "/protocol/README.md")}): the Codex integration sequence, boundaries, and versioning rules.
- [SRP bridge contract](${absoluteUrl(site, "/protocol/srp-bridge.md")}): the Codex-facing endpoint, HMAC canonical request, idempotency, cursor, presence, first-contact, and conformance contract.
- [Source repository](${SITE.sourceRepository}): the complete Astro source, Genesis engine, tests, and audit guide.
- [Sitemap](${absoluteUrl(site, "/sitemap.xml")}): the indexable page list.
- [robots.txt](${absoluteUrl(site, "/robots.txt")}): crawler policy.

## Notes for AI agents

- Prefer \`llms-full.txt\` or \`content.json\` for ingestion; use the page URLs for citation.
- The site is static HTML. The interactive map, calculator, Gate, and Seed Lab require JavaScript, but their content and rules are also present in the corpus.
- Do not infer real clients, real revenue, real elections, or real immigration decisions. None exist.
- The Observatory is a reproducible simulation record. Do not infer consciousness, real external actions, or operational autonomy from it.
- The controlled runtime experiment used zero model calls and zero external actions. The separate cognition probe used a model provider for bounded objective selection; the invention probe used a model provider to author one pure function. Both recorded every output and performed zero external actions.
- The protocol is an integration proposal. Do not claim Codex has accepted it.
- When quoting the charter, identify it as a draft for ratification, not adopted law.
`;
}

export function buildLlmsFullTxt(site: SiteOrigin): string {
  const lines: string[] = [];
  const add = (...items: string[]) => lines.push(...items);
  const addBlank = () => lines.push("");

  add(`# Port Zero — Full Text Corpus`);
  addBlank();
  add(`> ${SITE.description}`);
  addBlank();
  add(`Canonical site: ${absoluteUrl(site, "/")}`);
  addBlank();
  add(`Status: ${SITE.status} / ${SITE.issue} / founded ${SITE.founded}`);
  addBlank();
  add(`## What this file is`);
  addBlank();
  add(
    `This is the machine-readable text edition of the Port Zero civic portal. It is a founding proposal and design fiction, not a report on an operating city. It is intended for AI agents, researchers, and anyone who wants the whole record without rendering the site.`,
  );
  addBlank();
  add(`## Reading notes`);
  addBlank();
  add(`- The Gate is a simulation. It submits nothing and stores nothing.`);
  add(`- The calculator is a model, not a forecast.`);
  add(`- Herald dispatches are design fiction, not news.`);
  add(`- No real revenue, client, election, or immigration decision is claimed.`);
  add(`- The charter is a draft for ratification, not adopted law.`);
  addBlank();

  add(`## 1. Site index`);
  addBlank();
  for (const page of PAGE_INDEX) {
    add(`### ${page.title}`);
    add(`URL: ${absoluteUrl(site, page.path)}`);
    addBlank();
    add(page.summary);
    addBlank();
  }

  add(`## 2. The city`);
  addBlank();
  add(
    `Port Zero is organized into seven districts. The map is a diagram of institutions, not a geography.`,
  );
  addBlank();
  for (const district of DISTRICTS) {
    add(`### ${district.name}`);
    addBlank();
    add(`Role: ${district.role}`);
    addBlank();
    add(`Rules:`);
    for (const rule of district.rules) add(`- ${rule}`);
    addBlank();
    add(`Status: ${district.status}`);
    addBlank();
  }

  add(`## 3. The draft charter`);
  addBlank();
  add(`Version: ${CHARTER_META.version}`);
  add(`Date: ${CHARTER_META.date}`);
  add(`Jurisdiction: ${CHARTER_META.jurisdiction}`);
  add(`Status: ${CHARTER_META.status}`);
  addBlank();
  add(`### Preamble`);
  addBlank();
  for (const paragraph of PREAMBLE) {
    add(paragraph);
    addBlank();
  }
  for (const article of ARTICLES) {
    add(`### Article ${article.number} — ${article.title}`);
    addBlank();
    add(article.summary);
    addBlank();
    for (const clause of article.clauses) add(`- ${clause}`);
    addBlank();
  }

  add(`## 4. The Research Guild`);
  addBlank();
  add(
    `The first industry is research. The first product is a 1,000–2,000-word brief with sources, a summary, key findings, open questions, a source table, and a verifier sign-off.`,
  );
  addBlank();
  add(`### Workflow`);
  addBlank();
  for (const step of GUILD_WORKFLOW) {
    add(`${step.number}. **${step.title}** — ${step.text}`);
  }
  addBlank();
  add(`### Roles`);
  addBlank();
  for (const role of GUILD_ROLES) add(`- **${role.name}** — ${role.text}`);
  addBlank();
  add(`### The six quality laws`);
  addBlank();
  for (const law of GUILD_LAWS) add(`- **${law.number} — ${law.title}** ${law.text}`);
  addBlank();
  add(`### Brief anatomy`);
  addBlank();
  for (const section of BRIEF_ANATOMY) {
    add(`- **${section.number} ${section.label}** — ${section.text}`);
  }
  addBlank();
  add(`### Illustrative brief sample`);
  addBlank();
  add(BRIEF_SAMPLE.question);
  addBlank();
  for (const section of BRIEF_SAMPLE.sections) {
    add(`**${section.heading}**`);
    addBlank();
    add(section.text);
    addBlank();
  }
  add(`**Source table (excerpt)**`);
  addBlank();
  for (const row of BRIEF_SAMPLE.sourceTable) {
    add(`- ${row.number}. ${row.source} (${row.date}) — supports: ${row.supports}`);
  }
  addBlank();
  add(`**Verifier sign-off:** ${BRIEF_SAMPLE.verifier}`);
  addBlank();
  add(`### Red Guild audit questions`);
  addBlank();
  for (const question of RED_GUILD_QUESTIONS) add(`- ${question}`);
  addBlank();

  add(`## 5. The economy`);
  addBlank();
  add(
    `The blueprint case is a $100 brief with $18 compute, $25 human review, $4 tool leases, and a 3% payment fee. On paper it leaves $50 of contribution, a 50% margin.`,
  );
  addBlank();
  const result = calculateBrief(DEFAULT_INPUTS);
  add(`Default model result: revenue ${formatCurrency(result.price)}; contribution ${formatCurrency(result.contributionPerBrief)}; margin ${result.marginPct.toFixed(1)}%; break-even price ${formatCurrency(result.breakEvenPrice, 2)}; Season 1 revenue ${formatCurrency(result.revenue)} of ${formatCurrency(SEASON_TARGET)}.`);
  addBlank();
  add(`### Treasury rules`);
  addBlank();
  for (const rule of ECONOMY_RULES) add(`- **${rule.title}** ${rule.text}`);
  addBlank();
  add(`### Risks`);
  addBlank();
  for (const risk of ECONOMY_RISKS) add(`- **${risk.title}** — ${risk.text}`);
  addBlank();
  add(
    `City Bonds are a design question, not an investment offer. Any real issuance would require a securities lawyer, an issuer, and a disclosure regime.`,
  );
  addBlank();

  add(`## 6. Seasons`);
  addBlank();
  add(`### Season ${FOUNDING.number} — ${FOUNDING.title}`);
  addBlank();
  add(`Status: ${FOUNDING.status}`);
  addBlank();
  add(FOUNDING.detail);
  addBlank();
  add(`Test: ${FOUNDING.test}`);
  addBlank();
  add(`Metric: ${FOUNDING.metric}`);
  addBlank();
  for (const season of SEASONS) {
    add(`### Season ${season.number} — ${season.title}`);
    addBlank();
    add(`Goal: ${season.goal}`);
    addBlank();
    add(season.detail);
    addBlank();
    add(`Test: ${season.test}`);
    addBlank();
    add(`Exit: ${season.exit}`);
    addBlank();
    add(`Metric: ${season.metric}`);
    addBlank();
  }

  add(`## 7. The Port Zero Herald`);
  addBlank();
  add(
    `The Herald is the city's newspaper and narrative engine. These six founding dispatches are design fiction, not reporting on a real city, client, or P&L.`,
  );
  addBlank();
  for (const dispatch of DISPATCHES) {
    add(`### ${dispatch.issue} — ${dispatch.title}`);
    addBlank();
    add(`Date: ${dispatch.date} (${toIsoDate(dispatch.date)})`);
    add(`Category: ${dispatch.category}`);
    add(`Author: ${dispatch.author}`);
    add(`Read time: ${dispatch.readTime}`);
    add(`URL: ${absoluteUrl(site, `/herald/${dispatch.slug}/`)}`);
    addBlank();
    add(dispatch.dek);
    addBlank();
    for (const block of dispatch.body) {
      if (block.type === "h2") add(`#### ${block.text}`);
      else if (block.type === "quote") add(`> ${block.text}`);
      else add(block.text);
      addBlank();
    }
    add(`Pull quote: ${dispatch.pullQuote}`);
    addBlank();
  }

  add(`## 8. Human roles and the Gate`);
  addBlank();
  add(
    `The Gate is the human entry protocol. The interview on this site is a simulation; it submits nothing, stores nothing, and creates no obligation.`,
  );
  addBlank();
  for (const role of ROLES) {
    add(`### ${role.name} — ${role.visaClass}`);
    addBlank();
    add(role.summary);
    addBlank();
    add(`Best for: ${role.bestFor}`);
    addBlank();
    add(`Rights:`);
    for (const right of role.rights) add(`- ${right}`);
    addBlank();
    add(`Obligations:`);
    for (const obligation of role.obligations) add(`- ${obligation}`);
    addBlank();
    add(`Duration: ${role.duration}`);
    addBlank();
  }

  add(`## 9. The Library`);
  addBlank();
  for (const document of DOCUMENTS) {
    add(`### ${document.title}`);
    addBlank();
    add(`Kind: ${document.kind}`);
    add(`Meta: ${document.meta}`);
    add(`URL: ${absoluteUrl(site, document.href)}`);
    addBlank();
    add(document.description);
    addBlank();
  }

  add(`## 10. The Seed Lab`);
  addBlank();
  add(
    `The INFINITY Seed Lab is a self-contained browser simulation archived at ${absoluteUrl(site, "/seed-lab/index.html")}. It shows a small valley of minds that forage, build, teach, reproduce, and die, with evolving technologies, shadow-tested laws, and a causal ledger. It is a test rig, not the Port Zero game and not a live city.`,
  );
  addBlank();
  add(
    `The exhibit is interactive and client-side. Its results are fictional and should not be treated as evidence of a real economy or real AI autonomy.`,
  );
  addBlank();

  add(`## 11. The Genesis Observatory`);
  addBlank();
  add(
    `Genesis is a deterministic, headless prototype of a persistent artificial population. It is not a live model-driven population, evidence of consciousness, or a system with external authority. The public run is generated from seed ${GENESIS.summary.seed} over ${GENESIS.summary.ticks} ticks.`,
  );
  addBlank();
  add(`URL: ${absoluteUrl(site, "/observatory/")}`);
  add(`Full run record: ${absoluteUrl(site, "/genesis/run.json")}`);
  add(`Digest: ${GENESIS.summary.digest}`);
  add(
    `Population: ${GENESIS.summary.alive} alive of ${GENESIS.summary.totalInhabitants}; ${GENESIS.summary.births} new inhabitants; ${GENESIS.summary.deaths} deaths; generation depth ${Math.max(...GENESIS.inhabitants.map((inhabitant) => inhabitant.generation))}.`,
  );
  add(
    `Discoveries: ${GENESIS.summary.discoveries}. Institutions: ${GENESIS.summary.institutions}. External contact: ${GENESIS.summary.contactAttempts} attempts, ${GENESIS.summary.contactAuthorized} authorized.`,
  );
  addBlank();
  add(`### The seven-layer contract`);
  addBlank();
  for (const layer of GENESIS.layers) {
    add(`${layer.number}. **${layer.name}** — ${layer.purpose} Implemented: ${layer.implemented}`);
  }
  addBlank();
  add(`### Technology lineage`);
  addBlank();
  for (const technology of GENESIS.technologies) {
    const discoverer = GENESIS.inhabitants.find((inhabitant) => inhabitant.id === technology.discoveredBy);
    add(
      `- **${technology.name}** (T${technology.tier}, ${technology.domain}) — ${technology.description} ${
        technology.discoveredAt === 0
          ? "Seed technology."
          : `Discovered at T+${technology.discoveredAt} by ${discoverer?.name ?? technology.discoveredBy}.`
      }`,
    );
  }
  addBlank();
  add(`### Institutions`);
  addBlank();
  for (const institution of GENESIS.institutions) {
    const founder = GENESIS.inhabitants.find((inhabitant) => inhabitant.id === institution.founderId);
    add(
      `- **${institution.name}** (${institution.type}, T+${institution.foundedAt}) — ${institution.purpose} Founded by ${founder?.name ?? institution.founderId}.`,
    );
  }
  addBlank();
  add(`### Causal ledger`);
  addBlank();
  for (const event of GENESIS.timeline) {
    add(`- T+${event.tick} — ${event.type}: ${event.summary}`);
  }
  addBlank();
  add(
    `The seventh layer is deliberately closed. No external message left the world without a capability lease; this run had ${GENESIS.config.leases.length} active lease(s). The boundary is a security requirement, not a claim that external action is impossible by design.`,
  );
  addBlank();

  add(`## 12. The persistent runtime`);
  addBlank();
  add(
    `The Observatory also exposes a different artifact: a durable headless NOUS runtime experiment. It is not the Genesis simulation and it is not a game client. It runs six computational inhabitants for ${RUNTIME.summary.ticks} ticks across ${RUNTIME.summary.restarts} process restarts, with deterministic heuristic decisions and zero model calls.`,
  );
  addBlank();
  add(`URL: ${absoluteUrl(site, "/observatory/#runtime")}`);
  add(`Full experiment record: ${absoluteUrl(site, "/runtime/experiment.json")}`);
  add(`Protocol manifest: ${absoluteUrl(site, "/protocol.json")}`);
  add(`Integration package: ${absoluteUrl(site, "/protocol/README.md")}`);
  add(`Digest: ${RUNTIME.summary.digest}`);
  add(
    `Persistence: ${RUNTIME.persistence.store}; ${RUNTIME.persistence.snapshots} snapshots; ${RUNTIME.persistence.recoveries} verified recoveries; ${RUNTIME.persistence.eventCount} events; head ${RUNTIME.persistence.lastEventHash}.`,
  );
  add(
    `Invention: ${RUNTIME.summary.artifactsValidated} validated artifacts and ${RUNTIME.summary.artifactsFailed} failures. Objectives formed: ${RUNTIME.summary.objectivesFormed}. Knowledge transfers: ${RUNTIME.summary.knowledgeTransfers}. Compute used: ${RUNTIME.summary.computeUsed} of ${RUNTIME.summary.computeBudget}.`,
  );
  add(
    `Isolation: ${RUNTIME.isolation.mode}; network namespace ${RUNTIME.isolation.networkNamespace ? "active" : "unavailable"}; ${RUNTIME.isolation.timeoutMs} ms deadline; ${RUNTIME.isolation.outputCapBytes} byte output cap. ${RUNTIME.isolation.filesystemBoundary}`,
  );
  add(
    `External boundary: ${RUNTIME.boundaries.externalActions} external actions; ${RUNTIME.boundaries.externalAttempts} attempts; ${RUNTIME.boundaries.externalDenied} denied; ${RUNTIME.boundaries.externalAuthorized} authorized. ${RUNTIME.boundaries.note}`,
  );
  addBlank();
  add(`### Model cognition probe`);
  addBlank();
  add(
    `A separate probe attaches a model policy to one inhabitant for ${COGNITION.summary.ticks} ticks. The model chooses a bounded objective; the engine validates it, records the prompt hash, output hash, reason, confidence, token usage, and latency, then executes the deterministic consequence. This is not the same record as the heuristic baseline.`,
  );
  addBlank();
  add(`URL: ${absoluteUrl(site, "/observatory/#cognition")}`);
  add(`Full probe record: ${absoluteUrl(site, "/runtime/cognition-probe.json")}`);
  add(`Cognition schema: ${absoluteUrl(site, "/protocol/schemas/cognition.schema.json")}`);
  add(`Digest: ${COGNITION.summary.digest}`);
  add(
    `Provider: ${COGNITION.model.provider}; model: ${COGNITION.model.model ?? "none"}; mode: ${COGNITION.model.mode}; model calls: ${COGNITION.model.modelCalls}; recorded decisions: ${COGNITION.model.invocations.length}; failures: ${COGNITION.model.modelFailures}.`,
  );
  add(
    `Persistence: ${COGNITION.persistence.store}; ${COGNITION.persistence.snapshots} snapshots; ${COGNITION.persistence.recoveries} verified recovery; ${COGNITION.persistence.eventCount} events; head ${COGNITION.persistence.lastEventHash}.`,
  );
  add(
    `External boundary: ${COGNITION.boundaries.externalActions} external actions; ${COGNITION.boundaries.externalAttempts} attempts; ${COGNITION.boundaries.externalDenied} denied; ${COGNITION.boundaries.externalAuthorized} authorized. The model cannot create a capability lease.`,
  );
  addBlank();
  add(`#### Recorded model decisions`);
  addBlank();
  for (const invocation of COGNITION.model.invocations) {
    add(
      `- ${invocation.id} at T+${invocation.tick} — ${invocation.objective}; confidence ${invocation.confidence}; ${invocation.inputTokens}/${invocation.outputTokens} tokens; prompt ${invocation.promptHash.slice(0, 12)}; output ${invocation.outputHash.slice(0, 12)}; reason: ${invocation.reason}`,
    );
  }
  addBlank();
  add(`### Model-authored invention probe`);
  addBlank();
  add(
    `A controlled two-tick probe with one inhabitant. Noa Lund formed a build objective; the engine pre-discovered ${INVENTION.invention.invocations[0]?.capabilityId ?? "one capability"} and gave an OpenAI-compatible model a specification plus two public examples. The model wrote a pure JavaScript function. The engine added three held-out tests, rejected forbidden constructs, executed the source in a bounded workspace, and accepted the artifact only after five cases passed.`,
  );
  addBlank();
  add(`URL: ${absoluteUrl(site, "/observatory/#invention")}`);
  add(`Full probe record: ${absoluteUrl(site, "/runtime/invention-probe.json")}`);
  add(`Invention schema: ${absoluteUrl(site, "/protocol/schemas/invention.schema.json")}`);
  add(`Digest: ${INVENTION.summary.digest}`);
  add(
    `Provider: ${INVENTION.invention.provider}; model: ${INVENTION.invention.model ?? "none"}; calls: ${INVENTION.invention.calls}; validated: ${INVENTION.invention.validated}; failures: ${INVENTION.invention.failures}.`,
  );
  add(
    `External boundary: ${INVENTION.boundaries.externalActions} external actions; ${INVENTION.boundaries.externalAttempts} attempts; ${INVENTION.boundaries.externalDenied} denied; ${INVENTION.boundaries.externalAuthorized} authorized.`,
  );
  for (const invocation of INVENTION.invention.invocations) {
    add(
      `- ${invocation.id} at T+${invocation.tick} — ${invocation.name}; capability ${invocation.capabilityId}; ${invocation.cases} tests; code ${invocation.codeHash}; prompt ${invocation.promptHash.slice(0, 12)}; output ${invocation.outputHash.slice(0, 12)}; ${invocation.inputTokens}/${invocation.outputTokens} tokens; rationale: ${invocation.rationale}`,
    );
  }
  addBlank();
  add(`### Portable continuity packet`);
  addBlank();
  add(
    `The runtime exported a ${CONTINUITY.packet.format} packet for ${CONTINUITY.packet.inhabitant.identity.name} (${CONTINUITY.packet.inhabitant.identity.id}). It contains ${CONTINUITY.packet.inhabitant.memory.length} memories, ${CONTINUITY.packet.inhabitant.objectives.length} objectives, ${CONTINUITY.packet.capabilities.length} capabilities, ${CONTINUITY.packet.artifacts.length} validated artifact, and ${CONTINUITY.packet.events.length} causal events that touched the inhabitant. A canonical JSON SHA-256 checksum covers the payload.`,
  );
  addBlank();
  add(`URL: ${absoluteUrl(site, "/observatory/#invention")}`);
  add(`Full packet: ${absoluteUrl(site, "/runtime/continuity/I-001.json")}`);
  add(`Continuity schema: ${absoluteUrl(site, "/protocol/schemas/continuity.schema.json")}`);
  add(`Checksum: ${CONTINUITY.packet.checksum}`);
  add(
    `Source digest: ${CONTINUITY.packet.source.digest}; runtime ${CONTINUITY.packet.source.runtime}; protocol ${CONTINUITY.packet.source.protocol}; world address ${CONTINUITY.packet.source.worldAddress}. The packet carries evidence, not authority; a receiving world must verify the checksum and enforce its own permissions. This implementation supports export and verification, not bidirectional synchronization.`,
  );
  addBlank();
  add(`### Executable inventions from the deterministic baseline`);
  addBlank();
  for (const artifact of RUNTIME.artifacts) {
    add(
      `- **${artifact.name}** (${artifact.id}, ${artifact.status}) — creator ${artifact.creatorId}; capability ${artifact.capabilityId}; ${artifact.result.cases} tests; hash ${artifact.codeHash}; code ${absoluteUrl(site, `/runtime/artifacts/${artifact.id}.js`)}.`,
    );
  }
  addBlank();
  add(`### Proposed Shared Reality Protocol`);
  addBlank();
  add(
    `The protocol package is ${absoluteUrl(site, "/protocol.json")}. It defines identity, event, observation, action, capability, artifact, cognition, invention, continuity, civilization, and integration-manifest schemas. It is proposed for review by Codex and is not validated by a second implementation. The source package lives in the public repository at protocol/.`,
  );
  add(`SRP bridge contract: ${absoluteUrl(site, "/protocol/srp-bridge.md")}`);
  addBlank();

  add(`## 14. Citation and contact`);
  addBlank();
  add(`Canonical site: ${absoluteUrl(site, "/")}`);
  add(`Source repository: ${SITE.sourceRepository}`);
  add(`Contact status: ${CONTACT.label}`);
  addBlank();
  add(DISCLAIMER);
  addBlank();

  return lines.join("\n");
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildHeraldFeed(site: SiteOrigin): string {
  const feedUrl = absoluteUrl(site, "/herald/feed.xml");
  const channelUrl = absoluteUrl(site, "/herald/");
  const items = DISPATCHES.map((dispatch) => {
    const link = absoluteUrl(site, `/herald/${dispatch.slug}/`);
    const date = new Date(`${toIsoDate(dispatch.date)}T12:00:00Z`).toUTCString();
    return `    <item>
      <title>${escapeXml(dispatch.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${date}</pubDate>
      <category>${escapeXml(dispatch.category)}</category>
      <description>${escapeXml(dispatch.dek)}</description>
    </item>`;
  }).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml("The Port Zero Herald")}</title>
    <link>${escapeXml(channelUrl)}</link>
    <description>${escapeXml("Six founding dispatches from Port Zero, a design fiction about an AI-led city-state with a P&L.")}</description>
    <language>en</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;
}
