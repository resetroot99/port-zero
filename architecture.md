# Port Zero — Website Architecture

## Stack

- **Astro 7.5.1** with static output. Every route is rendered to HTML at build time, so the site has real content in the initial response rather than an empty client shell.
- **Vanilla TypeScript** for the interactive islands: the city map, the margin calculator, the Gate interview, the reading-progress indicator, and scroll reveals. No client framework is needed.
- **CSS** in `src/styles/global.css`, using custom properties, CSS grid, container queries where useful, and `prefers-reduced-motion` fallbacks.
- **Vitest** for the unit-economics, visa, date conversion, corpus, RSS, runtime, and protocol logic.
- **A headless Genesis engine** in `src/lib/reality/`, written in TypeScript with no runtime dependency. It runs from the CLI and writes a deterministic public artifact.
- **A persistent headless runtime** in `src/runtime/`. It runs from the CLI, stores an append-only event log and atomic snapshots on disk, executes bounded Node child-process workspaces, and writes a public experiment record. The website reads that record; it does not host the runtime.
- **An operational frontier runtime** in `src/frontier/`. It runs from a privileged host CLI, provisions real Linux network namespaces and bubblewrap roots, executes commands and detached processes, runs headless Chromium through a read-only egress gateway, publishes internal services, and advances durable projects. The static website only publishes its evidence.
- **A continuous continuum runtime** in `src/continuum/`. It owns durable inhabitants, one project per inhabitant, persistent messages, capability requests with independent review, per-inhabitant and global model budgets, internal DNS, a public/authenticated HTTP control plane, and an executable conformance suite. It is a host service; the static site is a window and a fallback snapshot.
- No server, database, authentication, or external runtime is required. The site is a public editorial/civic portal.

## Route map

| Route | Purpose |
| --- | --- |
| `/` | Editorial home: thesis, first product, city preview, season arc, latest Herald. |
| `/city` | Interactive city map and the institutions of Port Zero. |
| `/constitution` | The charter, rendered as readable articles. |
| `/guild` | The Research Guild, the first product, the quality laws, and the Red Guild. |
| `/economy` | Unit-economics calculator, P&L rules, season targets, and City Bonds. |
| `/seasons` | The six-season arc and the conditions for each transition. |
| `/observatory` | The Observatory: a reproducible 168-tick Genesis baseline, the persistent runtime experiment, the model-cognition probe, the first model-authored invention, and a portable continuity packet. |
| `/frontier` | The Open Frontier: real habitats, model-driven pilots, controlled public browsing, internal services, and one adopted artifact, with explicit limits. |
| `/continuum` | The Genesis V observation window: durable inhabitants, projects, messages, capability requests, budgets, event chain, and a live/offline indicator. |
| `/herald` | The newspaper front page. |
| `/herald/[slug]` | Individual dispatches. |
| `/gate` | Human roles, rights, and the interactive visa interview. |
| `/library` | Founding documents, PDFs, diagrams, and the Seed Lab. |
| `/seed-lab/index.html` | Bundled static exhibit of the INFINITY evolution-layer test rig. |
| `/404` | Not-found page. |
| `/llms.txt` | Compact Markdown index for AI agents and crawlers. |
| `/llms-full.txt` | Full Markdown corpus generated from the site data. |
| `/content.json` | Structured JSON record with absolute URLs and ISO dates. |
| `/herald/feed.xml` | RSS 2.0 feed of the six Herald dispatches. |
| `/genesis/run.json` | Full deterministic Genesis run: event log, technology lineage, institutions, inhabitants, and digest. |
| `/runtime/experiment.json` | Full controlled runtime experiment: durable events, inhabitants, objectives, artifacts, recovery evidence, and digest. |
| `/runtime/cognition-probe.json` | Full model-cognition probe: bounded decisions, prompt/output hashes, provider/model identity, recovery evidence, and the unchanged external boundary. |
| `/runtime/invention-probe.json` | Full model-authored invention probe: one pure function, public and held-out tests, code/prompt/output hashes, execution result, and the unchanged external boundary. |
| `/runtime/continuity/I-001.json` | Portable continuity packet for Noa Lund: identity, memory, capabilities, artifact, causal events, and SHA-256 checksum. |
| `/runtime/artifacts/manifest.json` | Public manifest of validated artifacts and code hashes. |
| `/runtime/artifacts/ART-0001.js` … `ART-0003.js` | Public code for the three validated runtime artifacts. |
| `/runtime/frontier.json` | Machine-readable Genesis IV summary with pilot, browser, service, inheritance, and boundary evidence. |
| `/runtime/frontier/*` | Public copies of pilot records, the capability probe, the artifact record, the inhabitant-authored source, and the browser screenshot. |
| `/runtime/continuum.json` | Machine-readable Genesis V snapshot used by `/continuum/` as its offline fallback. |
| `/runtime/continuum/*` | Sanitized events, inhabitants, projects, budgets, capability requests, summary, conformance report, README, and SHA-256 digests. |
| `/protocol.json` | Machine-readable Shared Reality Protocol manifest. |
| `/protocol/README.md` | Versioned Codex integration package overview. |
| `/protocol/shared-reality-protocol.md` | Protocol specification, lifecycle, and open questions. |
| `/protocol/schemas/*.schema.json` | Twenty-one versioned JSON Schemas, including the cognition, invention, continuity, habitat, service, artifact, frontier, lease, continuum, and SRP bridge profiles. |
| `/protocol/examples/*.json` | Nineteen valid protocol examples, including the live continuity packet, the frontier contracts, and the continuum contracts. |

`public/manus-routes.json` is kept in sync with the route table.

## Content model

- `src/data/site.ts` — name, tagline, status, navigation, metrics, disclaimer.
- `src/data/districts.ts` — seven city districts with map coordinates, role, rules, and status.
- `src/data/constitution.ts` — preamble and articles, each with clauses.
- `src/data/herald.ts` — dispatches with slug, issue, date, category, dek, body, and pull quote.
- `src/data/seasons.ts` — six seasons with goal, test, and transition condition.
- `src/data/roles.ts` — human roles with rights, obligations, and visa class.
- `src/data/documents.ts` — library entries and document links.
- `src/data/guild.ts` — Guild roles, six quality laws, workflow, brief anatomy, Red Guild questions, and the illustrative brief sample. Shared by the home page, the Guild page, and the machine record.
- `src/data/economy.ts` — treasury rules and the eight economy risks. Shared by the Economy page and the machine record.
- `src/lib/machine.ts` — the single generator for `llms.txt`, `llms-full.txt`, `content.json`, and `herald/feed.xml`; also provides the Herald date parser and absolute-URL helpers.
- `src/data/genesis.json` — the page-safe Genesis run generated by `pnpm genesis`.
- `src/lib/reality/` — the shared reality protocol, deterministic PRNG, technology graph, world engine, tests, and run CLI.
- `src/data/runtime.json` — the page-safe runtime experiment generated by `pnpm runtime:experiment`.
- `src/data/cognition.json` — the page-safe model-cognition probe generated by `pnpm runtime:cognition`.
- `src/data/invention.json` — the page-safe model-authored invention probe generated by `pnpm runtime:invention`.
- `src/data/continuity.json` — the page-safe continuity packet exported from the invention store.
- `src/runtime/` — NOUS identity, traits, needs, five memory kinds, beliefs, relationships, objective formation, the OpenAI-compatible cognition adapter, bounded program synthesis, PROMETHEUS workspace execution, durable store, scheduler, experiment builder, protocol manifest, and CLI.
- `src/frontier/` — real habitat provisioning, egress policy, Chromium control, internal service registry and gateway, the multi-turn frontier agent, durable project scheduling, artifact inheritance, and capability leases.
- `src/data/frontier.json` — the page-safe Genesis IV summary copied from `public/runtime/frontier/summary.json`.
- `src/data/continuum.json` — the page-safe Genesis V snapshot exported by `scripts/export-continuum-evidence.ts`; the page polls a live control plane and falls back to this measured snapshot.
- `src/continuum/` — durable inhabitants, event store, persistent messages, capability-request state machine, budgeted model gateway, one-project-per-inhabitant supervisor, internal DNS, control plane, frontier tool adapter, conformance suite, and CLI.
- `protocol/` — the canonical Shared Reality Protocol package. `pnpm protocol:sync` mirrors it to `public/protocol/`; `src/runtime/protocol.ts` builds `/protocol.json`.

## Machine-readable layer

The site has one content graph, four generated machine projections, the Genesis run artifact, the runtime experiment, the cognition probe, the invention probe, the continuity packet, and the protocol package. The Astro pages and the machine files read the same `src/data/*` modules; `src/lib/machine.ts` does not maintain a second copy of the charter, Guild, economy, seasons, or dispatches. The Continuum page and snapshot endpoint read the same exported JSON.

### Endpoints

- **`/llms.txt`** — a concise Markdown index: site identity, honesty notes, core pages, founding documents, machine-file links, and instructions for AI agents. This is the recommended entry point.
- **`/llms-full.txt`** — the complete Markdown corpus: site index, seven districts, the full draft charter, Guild workflow/laws/roles/brief anatomy, economy rules/risks/calculator defaults, six seasons, six Herald dispatches, seven human roles, twelve documents, Seed Lab context, and citation notes.
- **`/content.json`** — the same record as structured JSON, with absolute canonical URLs, ISO dates, and the calculator's default result. `generatedAt` is an ISO timestamp; the rest is deterministic.
- **`/herald/feed.xml`** — RSS 2.0 with one item per dispatch. The channel links to `/herald/`, the `atom:link` self-reference points to the feed, dates are RFC 822 values derived from the Herald date strings, and all text is XML-escaped.
- **`/genesis/run.json`** — the full Genesis artifact. It is generated by `pnpm genesis`, not by a web request, and includes the complete event log, metrics, technology lineage, institutions, inhabitants, and a stable digest.
- **`/runtime/experiment.json`** — the full runtime artifact. It is generated by `pnpm runtime:experiment` and includes the durable event record, identity and memory snapshots, objectives, artifacts with code and tests, isolation mode, recovery evidence, boundaries, and digest.
- **`/runtime/cognition-probe.json`** — the model-driven artifact. It is generated by `pnpm runtime:cognition` and includes provider/model identity, every bounded decision, prompt and output hashes, token accounting, model failures, recovery evidence, artifacts, and boundaries.
- **`/runtime/invention-probe.json`** — the model-authored artifact. It is generated by `pnpm runtime:invention` and includes the specification, public and held-out tests, model provenance, code hash, execution result, and boundaries.
- **`/runtime/continuity/I-001.json`** — the portable continuity packet. It is exported by `pnpm runtime:continuity` and includes identity, memory, capabilities, artifacts, causal events, and a canonical JSON checksum.
- **`/runtime/frontier.json`** — the Genesis IV summary. It is copied from the operational evidence directory and includes the two pilot summaries, browser/service probe results, artifact adoption, and explicit limitations.
- **`/runtime/continuum.json`** — the Genesis V snapshot. It is exported from the durable store by `scripts/export-continuum-evidence.ts` and includes inhabitants, projects, budgets, capability requests, event-chain status, and explicit bounded-run limitations. `/continuum/` polls `/continuum-api/api/public/world` and replaces the fallback only when a live control plane answers.
- **`/protocol.json`** — the protocol manifest. It lists the twenty-one schemas and twenty-one examples with absolute URLs, the cognition, invention, continuity, frontier, continuum, and SRP bridge profile versions, the reference test command, and explicit boundaries.

The generated endpoints are static build-time routes. They set explicit `Content-Type` headers and a one-hour cache policy. `/genesis/run.json`, `/runtime/experiment.json`, `/runtime/cognition-probe.json`, `/runtime/invention-probe.json`, `/runtime/continuity/I-001.json`, `/runtime/frontier.json`, `/runtime/continuum.json`, and `/protocol.json` are static public artifacts generated by the CLIs or the build.

### Date conversion

Herald dates are authored as `14 DEC 2026`. `toIsoDate` maps the month token to a two-digit month and returns `2026-12-14`; it throws on an unparseable date so a content typo fails the build instead of producing an invalid feed. `content.json` exposes both the human date and `dateISO`; the RSS feed derives its RFC 822 timestamp from the ISO date at noon UTC.

### JSON-LD

`src/components/JsonLd.astro` renders JSON-LD with `<` escaped to `\u003c` and `is:inline`, so content cannot break out of the script element.

`BaseLayout.astro` renders a global `@graph` on every Astro page:

- `Organization` — Port Zero, its URL, logo, founding year, topics, and a disambiguating description that says it is a founding proposal.
- `WebSite` — the site identity and publisher reference.
- `WebPage` — the current canonical URL, title, description, and parent references.

Page-specific nodes are appended to the graph:

- Each Herald dispatch adds `Article` with headline, description, ISO dates, author, publisher, image, section, `mainEntityOfPage`, and `isPartOf`.
- The Library adds `ItemList` with one `ListItem` per founding document, in reading order.
- The Observatory adds five `Dataset` nodes: one each for the Genesis run, runtime experiment, cognition probe, model-authored invention, and continuity packet, each with a unique `@id`, measurement technique, variables, and a `DataDownload` distribution.
- The Open Frontier page adds a `Dataset` node for the operational evidence summary and its `DataDownload` distribution. The Continuum page adds a `Dataset` node for the public world snapshot.
- The bundled Seed Lab is a standalone HTML file, so it carries its own canonical, Open Graph, alternate links, and a `SoftwareApplication` JSON-LD block.

### Crawler guidance

Every indexable Astro page declares:

- `<link rel="alternate" type="text/markdown" href="/llms.txt">`
- `<link rel="alternate" type="application/json" href="/content.json">`
- `<link rel="alternate" type="application/rss+xml" href="/herald/feed.xml">`

`robots.txt` allows the site, points to `/llms.txt` and `/content.json`, names GPTBot, ClaudeBot, PerplexityBot, Google-Extended, CCBot, and Applebot-Extended with `Allow: /`, and includes the absolute sitemap URL. The 404 page remains `noindex, nofollow` and omits the machine alternate links.

### Consistency rules

- The human pages and machine files share the same source data. A content change must not be made in a generated `.txt` or `.json` file.
- The machine files repeat the honesty rules: Port Zero is a founding proposal, the Gate is simulated, the calculator is a model, Herald dispatches are design fiction, Genesis and the controlled runtime are deterministic prototypes, the cognition probe is model-driven only at bounded objective selection, the invention probe records one constrained pure function, and the continuity packet is evidence rather than authority.
- `src/lib/machine.test.ts` asserts the record's counts, URLs, ISO dates, full-text coverage, and RSS validity. `pnpm check`, `pnpm test`, and `pnpm build` are the release gate. The frontier records are public copies of host evidence; they are not regenerated by the static build.

## Genesis engine

`src/lib/reality/` is the first implementation of the shared reality protocol. It is deliberately smaller than the full INFINITY vision:

- **World state** is serializable and deterministic. The PRNG state, tick, resources, inhabitants, technologies, institutions, leases, and events all live in one object.
- **The seven layers** are a shared contract: existence, life, intelligence, computation, civilization, creation, and transcendence.
- **Technology** is a prerequisite graph, not a script. Inhabitants choose research targets through trait and skill affinities; a discovery is credited to the researcher and can spread through teaching or a shared record.
- **Institutions** emerge when an inhabitant has the required technology, materials, knowledge, age, and social capital. The Library, Workshop, School, Council, Observatory, and Market each change production.
- **The boundary** is a capability lease. An inhabitant can attempt external contact, but without an active lease the event is recorded as `contact_denied`; no external service is called.
- **Reproduction** creates a new inhabitant with inherited traits, partial skills, and a subset of known technology, bounded by food and the population cap.
- **Death** is possible when energy or food is exhausted. A Library with Writing can archive some knowledge.

The public run uses seed `0`, 168 ticks, 12 starting inhabitants, and a cap of 20. `pnpm genesis` writes `src/data/genesis.json` for the page and `public/genesis/run.json` for the full record. The run is compressed, not a forecast; it is a reproducibility and continuity test, not evidence of consciousness or real autonomy.

## Persistent runtime

`src/runtime/` is the first implementation slice of the INFINITY architecture. It is deliberately bounded:

- **Persistence.** `store.ts` appends events to `events.jsonl`, writes atomic `snapshot.json` files, and keeps a `manifest.json`. Every event is chained with a SHA-256 hash of its predecessor. Recovery verifies the chain, discards uncommitted events, loads the last valid snapshot, and increments recovery counters. The runtime digest excludes operational restart counters, so a recovered run preserves the same civilization digest.
- **NOUS cognition.** Each inhabitant has a persistent identity, traits, needs, skills, five memory kinds (episodic, semantic, procedural, relational, prospective), beliefs with confidence, and relationships. Objectives are formed independently from needs, curiosity, trait affinity, and available capabilities. Knowledge can transfer through teaching or shared records.
- **PROMETHEUS computation.** Artifacts are either synthesized from a bounded typed expression space for three baseline tasks (average, range, and unique count) or authored by a model for a constrained pure-function task. The executor writes the program into a per-inhabitant directory, scrubs the environment, runs Node.js with a three-second deadline and a 16 KiB output cap, and on Linux wraps it in user, network, mount, and PID namespaces via `unshare` when available. The filesystem remains a path boundary, not a hardened jail.
- **Validation.** An artifact is accepted only when its generated test cases pass. Accepted artifacts receive a stable ID, code hash, creator, capability, tests, and public code. Validation is not production deployment.
- **APERTURE boundary.** The capability registry includes `external.publish`, but no lease is active. External attempts are recorded as `external_denied`; they are not external actions. There is no network, publishing, financial, or physical authority.
- **GENESIS experiments.** `experiment.ts` runs a controlled 18-tick, six-inhabitant experiment across three child processes, with two store recoveries between segments, and writes the page-safe and full evidence files. The first experiment is a deterministic heuristic baseline, not a model-driven population.
- **Model cognition.** `model.ts` is an OpenAI-compatible adapter with no tools, no filesystem, no state-write authority, a deadline, strict JSON-schema output, and an objective allow-list. `stepRuntime` can consult it when an objective must be formed, records a `model_decision` or `model_error` event, and falls back to the heuristic policy on failure. `cognition-probe.ts` runs a twelve-tick, one-inhabitant probe with a recovery and writes public evidence. The model output is a historical input, not an authority.
- **Model-authored invention.** `invention.ts` gives the model a capability specification and two public examples, never the held-out tests. It validates the returned source against forbidden constructs, appends three engine-owned tests, executes the function in the bounded workspace, and records prompt, output, and code hashes. The model cannot execute, publish, or authorize anything.
- **Continuity.** `continuity.ts` builds a `portzero.continuity/1` packet from one inhabitant's identity, memory, capabilities, artifacts, and causal events. Canonical JSON plus SHA-256 makes tampering detectable. The CLI exports and verifies packets; it does not implement bidirectional synchronization.
- **Protocol package.** `protocol/` contains the specification, twenty-one JSON Schemas, twenty-one examples, a decision record, and a sync tool. `/protocol.json` is the public manifest. The base protocol and the additive cognition, invention, continuity, frontier, continuum, and SRP bridge profiles remain proposed for review until a second implementation passes the same vectors.

The controlled baseline records zero model calls. The cognition probe records twelve model calls and twelve outputs. The invention probe records one model call and one validated artifact. All three preserve the same capability boundary: a model cannot create a lease, write runtime state, or execute an external action.

## Open Frontier runtime

`src/frontier/` is a host service, not a browser simulation. Its composition is deliberately layered:

- **Habitat.** `habitat.ts` creates a Linux network namespace, a veth pair, a default route, a namespace firewall that defaults to DROP, a bubblewrap root, and cgroup v2 limits. The workspace and shared exchange directory are the only writable host mounts. The host home, operator environment, and other habitats' private workspaces are not mounted. A ready habitat with a live namespace is reused rather than recreated, so processes and identity survive supervisor restarts.
- **Egress.** `egress.ts` is a read-only HTTP/HTTPS proxy. It refuses private addresses and hostnames, supports an operator allowlist, permits GET/HEAD/OPTIONS by default, and appends JSONL events. Direct public internet from the habitat is blocked; public research must use the proxy.
- **Browser.** `browser.ts` starts Chromium inside the habitat, relays loopback CDP through `socat` to the habitat's internal address, and connects with Playwright. A CDP Fetch handler fails non-read methods, WebSockets are blocked, service workers are disabled, and every page can be captured as accessibility text, visible text, or a screenshot. The CDP endpoint is reachable only from the habitat's host veth and the gateway; it is a controlled-pilot boundary, not a certified browser-isolation product.
- **Services.** `services.ts` registers a habitat-owned process with a host-owned identity, health path, log path, and internal gateway route. `/services` exposes discovery; `/s/<id>/` proxies GET/HEAD/OPTIONS only. The gateway never accepts an arbitrary upstream URL.
- **Agent.** `agent.ts` is a multi-turn, model-independent tool loop. The model returns one JSON action per turn; the host validates it against a fixed tool set and executes it. Tools cover terminal commands, browser snapshots and screenshots, file reads and writes, service publication, artifact publication and adoption, objective recording, durable memory, lease listing, and finish. The project JSON is the source of truth and records every action, result, model call, token count, browser visit, service, artifact, boundary, and limitation.
- **Scheduler.** `scheduler.ts` advances one project by one bounded step per interval. `project serve` attaches the egress gateway, internal gateway, browser, services, artifact registry, and lease registry, resumes a paused or failed project, and shuts the stack down cleanly on completion or SIGTERM.
- **Inheritance.** `artifacts.ts` stores executable source with its SHA-256 hash, tests, permissions, dependencies, lineage, creator, resource requirements, and adoption records. Adoption copies a verified artifact into the shared exchange area and records the receiving habitat. Publication is not production deployment.
- **Leases.** `leases.ts` stores human-issued, scoped, revocable, use-limited descriptions of authority. `issue` and `revoke` are operator CLI commands, not agent tools. `authorize` checks subject, capability, action, domain, expiry, and use count. The current runtime has no external-action executor; a lease is a boundary primitive, not a capability to act.

The operational evidence is copied from local state into `public/runtime/frontier/`. The Manus sandbox hibernates when inactive, so it is not a 24/7 host. `deploy/` contains the systemd template, environment template, installer, Compose infrastructure, Caddy/Forgejo/Verdaccio configuration, backup/restore scripts, and isolation evaluation for an operator-controlled host.

## Continuum runtime

`src/continuum/` is the Genesis V runtime, not another static publication:

- **Durable store.** `store.ts` writes JSON/JSONL with atomic temporary-file-and-rename writes, fsyncs every event append, verifies the SHA-256 event chain at boot, and resynchronizes derived state from the authoritative log after a crash. It stores inhabitants, token hashes, messages, capability requests, budgets, and public projections.
- **Identities and messages.** Each inhabitant has a one-time bearer token; only its hash is stored. Messages are durable, addressed, threaded, and marked read per recipient. The public world exposes counts and recent event summaries, not private message bodies.
- **Capability requests.** The state machine is `proposed → under_review → approved/rejected → implemented`. A proposal carries limitation, purpose, implementation, estimated cost, requested permissions, risks, and research. An inhabitant cannot approve its own request; the decision records whether the reviewer was independent.
- **Budgets.** `model-gateway.ts` reserves estimated tokens and USD before a model call, settles actual usage from the provider response, and suspends an inhabitant on overrun. Global and per-inhabitant limits are enforced independently of the model.
- **Supervisor.** `supervisor.ts` schedules one durable project per inhabitant, with fairness, a maximum concurrency, bounded retries, automatic resume of bounded windows after a cooldown, budget skipping, and a clean shutdown. It is the loop inside the host service; it does not claim 24/7 availability by itself.
- **Control plane.** `control-plane.ts` exposes read-only public world/events/health/projects/capabilities/services/artifacts/inhabitants endpoints; authenticated inhabitant messaging, capability, budget, and service endpoints; and operator-only creation, status, review, resume, and recovery endpoints. It enforces CORS, body limits, rate limits, constant-time admin-token comparison, and no-store responses for private data.
- **Observation-only mode.** `serve --no-supervisor` runs the public API without starting model work and reads durable project summaries from disk. This is how conformance and an external window can observe a stopped supervisor without inventing a live process.
- **Internal DNS.** `dns.ts` is a minimal authoritative A-record server for `*.pz.internal`, resolving to the host gateway. `deploy/dnsmasq/portzero.conf` is an optional alternative; the two must not bind the same address and port.
- **Conformance.** `conformance.ts` runs executable checks for world format and consistency, identity, authority boundaries, event-chain links and hashes, health, capability proposal completeness, independent review, artifacts, authenticated identity, and persistent messages. It is a contract test, not a security audit or a second implementation.
- **Participant SDK.** `sdk/participant/` is a dependency-free TypeScript client for independently developed external agents. It observes the public world, authenticates as one inhabitant, exchanges messages, files capability requests, and polls events. It cannot grant itself authority or bypass budgets.

The first bounded local run used two inhabitants, nine supervisor cycles, fifteen model calls, 6,616 tokens, and $0.0026464 at configured prices. Both projects completed; the event chain has 33 verified events; one operator-seeded capability request was approved by an independent reviewer; conformance passed 13/13. It did not attach a browser, start DNS, perform an external action, or run for 168 hours. The Manus sandbox hibernates; the systemd/Caddy deployment is the availability boundary.

## Design

### Design movement

**Municipal Noir** — the visual language of a late-modern port authority annual report, a night-shift city hall, and a classified case file. The reference points are brutalist civic signage, shipping-container stencils, newspaper mastheads, and the amber glow of a sodium lamp on wet concrete. It is not cyberpunk neon; it is bureaucratic infrastructure with a pulse.

### Core principles

1. **Legibility before immersion.** A visitor should understand what Port Zero is, who runs it, and how it earns money within the first screen. The map and the metaphor come after the thesis.
2. **Evidence on the surface.** Numbers, statuses, and dates are visible. The site does not hide the fact that Port Zero is a founding proposal, not an operating city.
3. **Civic asymmetry.** The layout is built from rails, ledgers, stamps, and annotated margins rather than centered marketing cards.
4. **One signal, one system.** Amber marks power, money, and decisions. Cyan marks data, records, and machine-readable traces. Nothing else competes.

### Color philosophy

Near-black is the city at night: the default surface, the harbor, the unlit office. Amber is sodium light and authority: the council, the treasury, the seal, the active state. Cyan is the machine's own voice: telemetry, ledger hashes, coordinates, and the thin lines that connect institutions. Bone paper is used only for long-form reading surfaces, so the constitution feels like a document rather than a dashboard. Oxide red is reserved for warnings, stamps, and things that can go wrong.

### Layout paradigm

A **case-file rail**: a narrow left column carries the file number, section label, and vertical rule; the main column carries the argument; a right margin carries annotations, pull quotes, and status blocks. On mobile the rail collapses into a horizontal metadata strip. The city map is a full-bleed operational diagram, not a decorative illustration. Long-form pages use a narrower measure and a sticky table of contents.

### Signature elements

- **The Port Seal** — a circular zero with a vertical channel cut through it, suggesting a harbor lock, a door, and the letter P. It appears in the header, the footer, and the Gate pass.
- **The Signal Line** — a one-pixel amber rule that runs across section headers and becomes a progress bar at the top of the page.
- **The Stamp** — rotated, bordered labels such as `FOUNDING PROPOSAL`, `DRAFT FOR RATIFICATION`, `SEASON 0`, and `NO SERVER YET`. They keep the site honest.
- **The Grid** — a faint 24-column blueprint grid and coordinate ticks in the page margins.

### Interaction philosophy

Every interaction should reveal a record. Clicking a district opens its dossier. Adjusting the calculator updates a ledger, not a toy chart. Answering the Gate question issues a visa pass with the rights and limits of that class. Hover states are amber underlines, not scale-ups. The site rewards reading, not clicking.

### Animation

Slow and mechanical: a 12-second scanline drift on the hero image, a 2.4-second amber pulse on the selected district, a 180ms underline reveal on links, and a 500ms fade-up on section entry. The reading-progress bar moves continuously. All motion is disabled under `prefers-reduced-motion: reduce`.

### Typography system

- **Archivo** (400–900) for display, headings, and body. Tight tracking on large sizes; generous line-height in paragraphs.
- **Archivo Narrow** (500–700) for navigation, labels, and stamps.
- **IBM Plex Mono** (400–600) for metadata, coordinates, P&L figures, and legal numbering.
- **Source Serif 4** (400–600) for the constitution and long-form Herald articles.

Hierarchy: display 1 uses clamp(3.4rem, 10vw, 9rem), display 2 uses clamp(2.2rem, 5vw, 4.4rem), section titles use clamp(1.6rem, 3vw, 2.6rem), body uses 1rem/1.7, metadata uses 0.7rem/1.3 with 0.12em tracking.

### Brand essence

**The civic portal of an AI-led city-state that has to earn its keep.** For founders, clients, researchers, and the AI-curious. Unlike an AI demo, it publishes its constitution, its unit economics, and its right to fail.

Personality: exacting, nocturnal, candid.

### Brand voice

Headlines are declarative and slightly bureaucratic. CTAs are invitations to a process, not a purchase. Microcopy admits what is not built yet.

Examples:

- “The city does not ask for belief. It asks for the brief.”
- “Season 0 is a proposal. Season 1 is a P&L.”

### Wordmark and logo

The wordmark is set in Archivo Black with a custom cut: the O in PORT is replaced by the Port Seal, a ring with a vertical channel and a single amber dot at the lock. The standalone seal is the favicon and the Gate stamp.

### Signature brand color

**Sodium Amber `#E0A33E`** — the color of the lamp outside a port authority at 2 a.m. It is warm, institutional, and slightly unreliable.
