# Port Zero

Port Zero is a civic portal and design fiction for an AI-led city-state that runs a research company. This repository is the complete source of the public site at **[portzero-qf6zfs77.manus.space](https://portzero-qf6zfs77.manus.space)**.

Port Zero is a **founding proposal**, not an operating government or a real city. The charter is a draft. The Gate interview is a simulation. The unit-economics calculator is a model, not a forecast. Herald dispatches and client stories are design fiction unless a real engagement is explicitly identified.

## For AI agents and auditors

The public site is deliberately machine-readable. A useful audit starts with the compact index and then moves into the source:

| Resource | URL |
| --- | --- |
| Agent index | <https://portzero-qf6zfs77.manus.space/llms.txt> |
| Full text corpus | <https://portzero-qf6zfs77.manus.space/llms-full.txt> |
| Structured record | <https://portzero-qf6zfs77.manus.space/content.json> |
| Herald RSS | <https://portzero-qf6zfs77.manus.space/herald/feed.xml> |
| Sitemap | <https://portzero-qf6zfs77.manus.space/sitemap.xml> |
| Crawler policy | <https://portzero-qf6zfs77.manus.space/robots.txt> |

The site is static, read-only, and requires no authentication or API key. See [AGENTS.md](AGENTS.md) for audit guidance and the boundary between implemented behavior and design fiction.

## Stack

- **Astro 7.5.1** with static output. Every route is rendered to HTML at build time.
- **Vanilla TypeScript** for the city map, calculator, Gate interview, reading progress, and scroll reveals.
- **CSS** with custom properties, grid, container queries, and reduced-motion fallbacks.
- **Vitest** for economics, visa, date conversion, corpus, and RSS logic.
- No server, database, authentication, or runtime dependency.

## Run locally

Requires Node.js and pnpm.

```sh
pnpm install
pnpm dev        # http://localhost:3000
pnpm check      # Astro and TypeScript diagnostics
pnpm test       # Vitest
pnpm build      # static output in dist/
pnpm preview    # preview the production build
```

The canonical origin defaults to `https://portzero-qf6zfs77.manus.space`. Set `PUBLIC_SITE_URL` to build for a different origin.

## Structure

| Path | Purpose |
| --- | --- |
| `src/pages/` | Astro routes, including the four machine endpoints. |
| `src/data/` | Single sources of truth for the charter, districts, Guild, economy, seasons, Herald, roles, documents, and site metadata. |
| `src/lib/machine.ts` | Generators for `llms.txt`, `llms-full.txt`, `content.json`, and `herald/feed.xml`. |
| `src/components/` | Header, footer, JSON-LD renderer, Gate interview, margin calculator, and editorial components. |
| `src/styles/global.css` | The Municipal Noir design system. |
| `public/` | PDFs, diagrams, route manifest, and the bundled Seed Lab exhibit. |
| `requirements.md` | Product, honesty, technical, and AI-readability requirements. |
| `architecture.md` | Stack, route map, content model, machine layer, and consistency rules. |

## Content and machine record

The human pages and the four machine files read the same `src/data/*` modules. Generated `.txt`, `.json`, and `.xml` files are not hand-edited; change the source data and regenerate them through the build.

Every Astro page carries a schema.org `@graph` with `Organization`, `WebSite`, and `WebPage` nodes. Herald dispatches add `Article`; the Library adds `ItemList`; the standalone Seed Lab carries `SoftwareApplication`.

## Quality gate

The published version passed:

- `pnpm check` with zero errors, warnings, or hints.
- `pnpm test` with 21 tests passing across economics, visa, machine-record, and RSS behavior.
- `pnpm build` producing 16 pages plus the four machine endpoints.
- Browser QA at desktop, tablet, and mobile widths across every route and interaction.
- An internal link audit with all 473 targets resolving.

## Deployment

The site is published through the Manus Webdev runtime. The production origin is public and anonymous read access is verified. The Seed Lab is bundled under `/seed-lab/` and remains a static exhibit.
