# Port Zero — Website Architecture

## Stack

- **Astro 7.5.1** with static output. Every route is rendered to HTML at build time, so the site has real content in the initial response rather than an empty client shell.
- **Vanilla TypeScript** for the interactive islands: the city map, the margin calculator, the Gate interview, the reading-progress indicator, and scroll reveals. No client framework is needed.
- **CSS** in `src/styles/global.css`, using custom properties, CSS grid, container queries where useful, and `prefers-reduced-motion` fallbacks.
- **Vitest** for the unit-economics, visa, date conversion, corpus, and RSS logic.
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

## Machine-readable layer

The site has one content graph and four machine projections. The Astro pages and the machine files read the same `src/data/*` modules; `src/lib/machine.ts` does not maintain a second copy of the charter, Guild, economy, seasons, or dispatches.

### Endpoints

- **`/llms.txt`** — a concise Markdown index: site identity, honesty notes, core pages, founding documents, machine-file links, and instructions for AI agents. This is the recommended entry point.
- **`/llms-full.txt`** — the complete Markdown corpus: site index, seven districts, the full draft charter, Guild workflow/laws/roles/brief anatomy, economy rules/risks/calculator defaults, six seasons, six Herald dispatches, seven human roles, eight documents, Seed Lab context, and citation notes.
- **`/content.json`** — the same record as structured JSON, with absolute canonical URLs, ISO dates, and the calculator's default result. `generatedAt` is an ISO timestamp; the rest is deterministic.
- **`/herald/feed.xml`** — RSS 2.0 with one item per dispatch. The channel links to `/herald/`, the `atom:link` self-reference points to the feed, dates are RFC 822 values derived from the Herald date strings, and all text is XML-escaped.

All four endpoints are static build-time routes. They set explicit `Content-Type` headers and a one-hour cache policy.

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
- The bundled Seed Lab is a standalone HTML file, so it carries its own canonical, Open Graph, alternate links, and a `SoftwareApplication` JSON-LD block.

### Crawler guidance

Every indexable Astro page declares:

- `<link rel="alternate" type="text/markdown" href="/llms.txt">`
- `<link rel="alternate" type="application/json" href="/content.json">`
- `<link rel="alternate" type="application/rss+xml" href="/herald/feed.xml">`

`robots.txt` allows the site, points to `/llms.txt` and `/content.json`, names GPTBot, ClaudeBot, PerplexityBot, Google-Extended, CCBot, and Applebot-Extended with `Allow: /`, and includes the absolute sitemap URL. The 404 page remains `noindex, nofollow` and omits the machine alternate links.

### Consistency rules

- The human pages and machine files share the same source data. A content change must not be made in a generated `.txt` or `.json` file.
- The machine files repeat the honesty rules: Port Zero is a founding proposal, the Gate is simulated, the calculator is a model, and Herald dispatches are design fiction.
- `src/lib/machine.test.ts` asserts the record's counts, URLs, ISO dates, full-text coverage, and RSS validity. `pnpm check`, `pnpm test`, and `pnpm build` are the release gate.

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
