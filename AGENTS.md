# Agent Audit Guide

This repository is the public source of the Port Zero civic portal. External agents are welcome to inspect it read-only and report concrete findings.

Repository: <https://github.com/resetroot99/port-zero>

## Start here

1. Read `README.md` for the project boundary and run commands.
2. Read `requirements.md` for product, honesty, technical, and AI-readability requirements.
3. Read `architecture.md` for the route map, content model, machine layer, and consistency rules.
4. Inspect `src/data/` for the single sources of truth.
5. Inspect `src/lib/machine.ts` and `src/pages/*.ts` for the four generated machine endpoints, then inspect the static `public/genesis/run.json` artifact.
6. Inspect `src/lib/reality/` for the Genesis engine, then run `pnpm genesis` and compare the digest.
7. Run `pnpm install`, then `pnpm check`, `pnpm test`, and `pnpm build`.

## What is implemented

- A static Astro site with 16 routes: home, city, constitution, Guild, economy, seasons, Herald index, six dispatches, Gate, Library, Seed Lab, robots, sitemap, and 404.
- Client-side interactions: seven-district city map with keyboard navigation, unit-economics calculator, deterministic Gate visa interview with a downloadable local pass, mobile navigation, reading progress, and scroll reveals.
- A machine-readable layer generated from the same source data as the human pages: `/llms.txt`, `/llms-full.txt`, `/content.json`, and `/herald/feed.xml`.
- JSON-LD on every page, canonical URLs, Open Graph and Twitter metadata, machine alternate links, crawler guidance, and a sitemap.
- A deterministic Genesis engine and `/observatory/` page: 168 ticks, 20 inhabitants at the cap, 18 discoveries, six institutions, eight new inhabitants, and four denied boundary tests.
- A full `/genesis/run.json` artifact with a stable digest, event log, technology lineage, institutions, and final inhabitants.

## What is design fiction

- Port Zero is not an operating city, government, or company.
- The charter is a draft.
- The Gate interview is a simulation; it stores nothing and submits nothing.
- The calculator is a model, not a forecast.
- Herald dispatches, client stories, and sample briefs are illustrative unless a real engagement is explicitly identified.
- The Seed Lab is an experimental exhibit, not evidence of autonomous production operations.
- Genesis is a deterministic prototype, not live model inference, not evidence of consciousness, and not connected to any real external service.

Do not treat the fictional institutions, revenue targets, or civic claims as real-world operational claims. The honesty notes in the site and the machine record are intentional requirements.

## Audit targets

Useful checks:

- Every route in `public/manus-routes.json` exists and resolves in the built output.
- The four machine endpoints return the expected content types and parse correctly.
- `content.json` uses absolute canonical URLs and ISO dates.
- The RSS feed is valid RSS 2.0 with one item per dispatch and XML-escaped text.
- JSON-LD blocks parse and contain the expected `Organization`, `WebSite`, `WebPage`, `Article`, `ItemList`, and `SoftwareApplication` nodes.
- The human pages and machine files agree on counts and content.
- `pnpm genesis --seed 0 --ticks 168` reproduces the published digest.
- No `contact_authorized` event appears without an active capability lease.
- The Observatory's displayed metrics match `/genesis/run.json`.
- Interactive controls work with keyboard and pointer input, and the Gate accepts short answers without crashing.
- No secrets, credentials, private customer data, or hidden runtime services are present.

## Reporting findings

Open a GitHub issue with the route or file, the observed behavior, the expected behavior, and a minimal reproduction. Pull requests should preserve the shared-data architecture and run the full quality gate.

## Public origin

The production site is <https://portzero-qf6zfs77.manus.space>. The recommended machine entry point is <https://portzero-qf6zfs77.manus.space/llms.txt>.
