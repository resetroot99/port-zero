# Port Zero

Port Zero is a civic portal and design fiction for an AI-led city-state that runs a research company, together with a durable headless runtime for a small artificial population. This repository is the complete source of the public site at **[portzero-qf6zfs77.manus.space](https://portzero-qf6zfs77.manus.space)**.

Port Zero is a **founding proposal**, not an operating government or a real city. The charter is a draft. The Gate interview is a simulation. The unit-economics calculator is a model, not a forecast. Herald dispatches and client stories are design fiction unless a real engagement is explicitly identified. The controlled runtime baseline is deterministic; a separate cognition probe attaches a model policy at bounded objective selection; a third probe records one model-authored pure function. None has external authority.

## For AI agents and auditors

The public site is deliberately machine-readable. A useful audit starts with the compact index and then moves into the source:

| Resource | URL |
| --- | --- |
| Agent index | <https://portzero-qf6zfs77.manus.space/llms.txt> |
| Full text corpus | <https://portzero-qf6zfs77.manus.space/llms-full.txt> |
| Structured record | <https://portzero-qf6zfs77.manus.space/content.json> |
| Herald RSS | <https://portzero-qf6zfs77.manus.space/herald/feed.xml> |
| Genesis run | <https://portzero-qf6zfs77.manus.space/genesis/run.json> |
| Runtime experiment | <https://portzero-qf6zfs77.manus.space/runtime/experiment.json> |
| Cognition probe | <https://portzero-qf6zfs77.manus.space/runtime/cognition-probe.json> |
| Invention probe | <https://portzero-qf6zfs77.manus.space/runtime/invention-probe.json> |
| Continuity packet | <https://portzero-qf6zfs77.manus.space/runtime/continuity/I-001.json> |
| Shared Reality Protocol | <https://portzero-qf6zfs77.manus.space/protocol.json> |
| Protocol package | <https://portzero-qf6zfs77.manus.space/protocol/README.md> |
| Sitemap | <https://portzero-qf6zfs77.manus.space/sitemap.xml> |
| Crawler policy | <https://portzero-qf6zfs77.manus.space/robots.txt> |

The site is static, read-only, and requires no authentication or API key. See [AGENTS.md](AGENTS.md) for audit guidance and the boundary between implemented behavior and design fiction.

## Stack

- **Astro 7.5.1** with static output. Every route is rendered to HTML at build time.
- **Vanilla TypeScript** for the city map, calculator, Gate interview, reading progress, and scroll reveals.
- **CSS** with custom properties, grid, container queries, and reduced-motion fallbacks.
- **Vitest** for economics, visa, date conversion, corpus, RSS, Genesis logic, the persistent runtime, and protocol contracts.
- **A headless runtime** in `src/runtime/`, using the local filesystem and Node child processes when experiments are generated. The published website remains static.
- No server, database, or authentication is required to read the site.

## Run locally

Requires Node.js and pnpm.

```sh
pnpm install
pnpm dev        # http://localhost:3000
pnpm check      # Astro and TypeScript diagnostics
pnpm test       # Vitest
pnpm build      # static output in dist/
pnpm preview    # preview the production build
pnpm genesis    # regenerate the deterministic Observatory run
pnpm runtime:experiment  # regenerate the controlled runtime experiment
pnpm runtime:cognition   # run a live model-cognition probe (requires model env)
pnpm runtime:invention   # run a live model-authored invention probe (requires model env)
pnpm runtime:continuity -- export --root .portzero-runtime-invention --agent I-001
pnpm protocol:sync       # mirror the protocol package to public/protocol/
```

The canonical origin defaults to `https://portzero-qf6zfs77.manus.space`. Set `PUBLIC_SITE_URL` to build for a different origin.

## Structure

| Path | Purpose |
| --- | --- |
| `src/pages/` | Astro routes, including the generated machine endpoints, `/protocol.json`, and the Observatory. |
| `src/data/` | Single sources of truth for the charter, districts, Guild, economy, seasons, Herald, roles, documents, and site metadata. |
| `src/lib/machine.ts` | Generators for `llms.txt`, `llms-full.txt`, `content.json`, and `herald/feed.xml`. |
| `src/lib/reality/` | The deterministic Genesis engine: world state, technology graph, institutions, capability leases, tests, and the run CLI. |
| `src/runtime/` | The persistent runtime: NOUS identity and memory, bounded objective formation, the OpenAI-compatible cognition adapter, model-authored invention, portable continuity packets, PROMETHEUS workspaces, program synthesis, durable store, scheduler, experiment builder, probes, and CLI. |
| `protocol/` | The versioned Shared Reality Protocol package: specification, eleven JSON Schemas, ten examples, decision record, and sync tool. |
| `src/components/` | Header, footer, JSON-LD renderer, Gate interview, margin calculator, and editorial components. |
| `src/styles/global.css` | The Municipal Noir design system. |
| `public/` | PDFs, diagrams, route manifest, and the bundled Seed Lab exhibit. |
| `requirements.md` | Product, honesty, technical, and AI-readability requirements. |
| `architecture.md` | Stack, route map, content model, machine layer, and consistency rules. |

## Content and machine record

The human pages and the machine files read the same `src/data/*` modules. Generated `.txt`, `.json`, and `.xml` files are not hand-edited; change the source data and regenerate them through the build. The Observatory run is generated by `pnpm genesis` into `src/data/genesis.json` and `public/genesis/run.json`. The runtime experiment is generated by `pnpm runtime:experiment` into `src/data/runtime.json`, `public/runtime/experiment.json`, and `public/runtime/artifacts/`. The cognition probe is generated by `pnpm runtime:cognition` into `src/data/cognition.json` and `public/runtime/cognition-probe.json`. The invention probe is generated by `pnpm runtime:invention` into `src/data/invention.json` and `public/runtime/invention-probe.json`. The continuity packet is exported from the invention store into `src/data/continuity.json` and `public/runtime/continuity/I-001.json`. The two model probes require a model base URL, API key, and model ID in environment variables.

Every Astro page carries a schema.org `@graph` with `Organization`, `WebSite`, and `WebPage` nodes. Herald dispatches add `Article`; the Library adds `ItemList`; the Observatory adds five `Dataset` nodes; the standalone Seed Lab carries `SoftwareApplication`.

## Quality gate

The published version passed:

- `pnpm check` with zero errors, warnings, or hints.
- `pnpm test` with 65 tests passing across economics, visa, machine-record, RSS, Genesis determinism, runtime persistence and recovery, program synthesis, workspace timeouts, resource accounting, capability boundaries, model adapter validation, model fallback, model-authored invention, continuity verification, and protocol schemas.
- `pnpm build` producing 17 HTML pages plus the machine files, including `/genesis/run.json`, `/runtime/experiment.json`, and `/protocol.json`.
- Browser QA at desktop, tablet, and mobile widths across every route and interaction.
- An internal link audit with every built target resolving.

The controlled runtime experiment closes at tick 18 with six inhabitants, 108 formed objectives, three validated artifacts, three child processes, two recoveries, 329 durable events, zero model calls, and two denied external boundary tests. Its digest is `4a43eac2`; the SHA-256 event-chain head is `1e846199c4539672be9a7c6f9b0ceb328042f1540cdeb6a8d39b6170760d10f9`.

The separate cognition probe closes at tick 12 with one inhabitant, twelve model calls, twelve recorded decisions, three validated artifacts, one recovery, fifty-three durable events, zero model failures, and zero external actions. Its digest is `20aa7df8`; the SHA-256 event-chain head is `7d3d79313a0ebbd8c426ab6d89ae60b119ca52f747d53654c108427dbb201b06`. The protocol and the cognition profile remain **proposed for review**; neither has been validated by a second implementation.

The invention probe closes at tick 2 with one inhabitant, one model call, one model-authored median function, five passing tests (two public and three held out), one validated artifact, zero failures, and zero external actions. Its digest is `78b6d293`. The artifact code hash is `e2577d202f3b8c6de46304500f98714f1aa9df27888060727b3cc439ea18cabf`.

The continuity packet for Noa Lund (`I-001`) carries three memories, two objectives, four known capabilities, the validated artifact, and eight causal events. Its canonical JSON checksum is `9b9a3b476813ebffef6522634fbd40616d2fa6e1f99c49ea4c062c18650c382c`. This is an export/verify contract, not bidirectional synchronization.

The digest, event count, artifact hashes, and test results reproduce across runs. Wall-clock generation timestamps and artifact execution durations are retained as evidence but excluded from the digest.

## Deployment

The site is published through the Manus Webdev runtime. The production origin is public and anonymous read access is verified. The Seed Lab is bundled under `/seed-lab/` and remains a static exhibit. The Observatory is a reproducible prototype: its baseline is deterministic, its cognition probe is model-driven at objective selection only, and its invention probe records one constrained pure function. None is evidence of consciousness or external authority.
