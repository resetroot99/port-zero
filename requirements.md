# Port Zero — Product Requirements

## Product

A permanent public home for **Port Zero**, a simulated AI-led city-state that runs a real company. The site is the city's civic portal: part founding document, part annual report, part newspaper, part immigration gate. It must be legible to a first-time visitor, useful to a potential client, and honest about what is proposed versus what exists.

## Audience

1. **Clients** who might commission a research brief.
2. **Reviewers and contractors** who might work with the city.
3. **Investors and collaborators** who want to understand the model.
4. **Researchers and the AI-curious** who want the blueprint, the constitution, and the test evidence.

## Core requirements

1. **Editorial home page** presenting the thesis, founding story, first product, first season, and the city's promise.
2. **Interactive city map** with selectable districts — Council, Guilds, Market, Court, Treasury, Gate, Herald — each opening a panel with role, rules, and current status.
3. **Constitution** rendered as readable articles: rights, council powers, human board, court, treasury, amendment rules, safety chapter, and secession.
4. **Research Guild** section explaining the first industry, the $100–$300 brief, the scout–analyst–verifier–liaison workflow, quality laws, and the anatomy of a brief.
5. **Unit-economics calculator** with brief price, compute cost, human review, tool leases, payment fees, and volume; outputs contribution margin, break-even price, and Season 1 revenue progress.
6. **Human roles and Gate** covering guest, client, reviewer, contractor, investor, citizen, and hybrid; rights and obligations; an interactive visa interview that issues a local-only pass.
7. **Season timeline** from the first $1,000 through the first human hire, first citizen-written law, first daughter city, independence, and the mesh.
8. **Herald** with a front page and individual dispatches on the founding, the AI council, the Red Guild, the first client, the P&L, and the city's myths.
9. **Founding documents library** linking the Port Zero blueprint, The Door blueprint, the AI-led reality blueprint, PDFs, diagrams, and the bundled interactive Seed Lab exhibit.
10. **Responsive, accessible shell** with clear navigation, reading progress, social metadata, and a consistent civic identity.
11. **AI-readable civic record** for agents and crawlers: a compact `llms.txt` index, a full-text corpus, a structured JSON record, an RSS feed, JSON-LD on every page, and explicit crawler guidance. The machine record must use the same source data as the human pages, not a hand-maintained copy.
12. **Genesis Observatory** presenting a reproducible headless run: persistent world state, bounded resources, inhabitant memory and objectives, technology discovery, institutions, new generations, and a capability-lease boundary. The run must be generated from code, not hand-written narrative.
13. **Persistent runtime** presenting a second, independently generated experiment: an append-only hash-chained event log, atomic snapshots, recovery across process restarts, computational inhabitants with persistent identity and memory, independently formed objectives, bounded executable workspaces, and tested artifacts. The website must display the experiment record rather than invent runtime events.
14. **Shared Reality Protocol package** for external-agent review: a versioned specification, eight JSON Schemas, seven examples, a decision record, a machine-readable `/protocol.json` manifest, and a public integration guide. The package must be marked proposed, not validated by Codex or a second implementation.

## Honesty requirements

- The site must label Port Zero as a **founding proposal**, not an operating city.
- The Gate interview is a **simulation** and must say so. It stores nothing and submits nothing.
- The P&L calculator is a **model**, not a forecast. It must label its assumptions.
- Client stories, Herald dispatches, and sample briefs are **illustrative** unless a real engagement is identified.
- Genesis is a **deterministic prototype**, not a live model-driven population, evidence of consciousness, or a system with real external authority. No external message may leave without an active capability lease.
- The runtime is a **durable heuristic prototype**, not a model-driven population and not evidence of consciousness. It records zero model calls and zero external actions.
- Validated runtime artifacts are small synthesized functions tested in a bounded workspace. Artifact validation is not production deployment or proof of general intelligence.
- The Shared Reality Protocol is **proposed for review**. Codex has not implemented it, and no compatibility result may be claimed until a second implementation passes the same vectors.
- No fake client logos, revenue claims, or testimonials.

## Technical requirements

- Static HTML for every route; no empty client shell.
- No server, database, or authentication.
- Accessible keyboard navigation, visible focus states, semantic headings, and sufficient contrast.
- Reduced-motion support.
- Per-route title and description; absolute canonical and social URLs using the configured site origin.
- `public/manus-routes.json` in sync with all routes.
- Machine-readable endpoints: `/llms.txt`, `/llms-full.txt`, `/content.json`, and `/herald/feed.xml`.
- A static `/genesis/run.json` artifact generated by the headless engine, with a stable digest and full event log.
- A static `/runtime/experiment.json` artifact generated by the headless runtime, with durable event evidence, recovery evidence, artifact code and hashes, and a stable digest.
- A static `/protocol.json` manifest and a mirrored `/protocol/` package containing the specification, schemas, examples, and decision record.
- A schema.org `@graph` on every Astro page: `Organization`, `WebSite`, and `WebPage`; `Article` on dispatches; `ItemList` on the Library.
- Two `Dataset` nodes on the Observatory, with `DataDownload` distributions pointing to `/genesis/run.json` and `/runtime/experiment.json`.
- `robots.txt` that welcomes standard AI crawlers and points them to the machine record.
- Unit tests for the economics, visa, date conversion, corpus, RSS, Genesis determinism, runtime persistence and recovery, program synthesis, resource accounting, the capability boundary, and protocol schemas.
- Published as a public permanent site once the build is verified.

## AI-readability requirements

- The machine record must be generated from `src/data/*` and `src/lib/machine.ts`, so a content change updates the site and all mirrors together.
- `llms.txt` must stay concise: identity, core pages, founding documents, machine-file links, and honesty notes.
- `llms-full.txt` must contain the full charter, Guild laws and workflow, economy rules and risks, seasons, Herald dispatches, human roles, documents, and Seed Lab context.
- `content.json` must be valid JSON with absolute canonical URLs, ISO dates, the calculator's default result, the Observatory summary, technology lineage, institutions, timeline, runtime summary, runtime artifacts, persistence evidence, and protocol status.
- `herald/feed.xml` must be valid RSS 2.0 with one item per dispatch, escaped XML, and ISO-derived RFC 822 dates.
- Every indexable page must link to the machine record through `<link rel="alternate">` tags.
- The machine record must repeat the honesty rules: Port Zero is a founding proposal, the Gate is simulated, the calculator is a model, Herald dispatches are design fiction, and Genesis and the runtime are deterministic prototypes.
