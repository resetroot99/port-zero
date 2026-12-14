# Agent Audit Guide

This repository is the public source of the Port Zero civic portal. External agents are welcome to inspect it read-only and report concrete findings.

Repository: <https://github.com/resetroot99/port-zero>

## Start here

1. Read `README.md` for the project boundary and run commands.
2. Read `requirements.md` for product, honesty, technical, and AI-readability requirements.
3. Read `architecture.md` for the route map, content model, machine layer, and consistency rules.
4. Inspect `src/data/` for the single sources of truth.
5. Inspect `src/lib/machine.ts` and `src/pages/*.ts` for the generated machine endpoints, then inspect the static `public/genesis/run.json`, `public/runtime/experiment.json`, `public/runtime/cognition-probe.json`, `public/runtime/invention-probe.json`, `public/runtime/continuity/I-001.json`, `public/runtime/frontier/`, and `public/runtime/continuum/` artifacts.
6. Inspect `src/lib/reality/` for the Genesis engine, then run `pnpm genesis` and compare the digest.
7. Inspect `src/runtime/` for the persistent runtime, `src/frontier/` for the operational frontier, `src/continuum/` for the Genesis V runtime, `deploy/` for the host supervisor and internal infrastructure, `sdk/participant/` for the external-agent client, and `protocol/` for the versioned Codex integration package.
8. Run `pnpm install`, then `pnpm check`, `pnpm test`, `pnpm build`, `pnpm runtime:experiment`, and `pnpm protocol:sync`. The model probes are optional and require a model base URL, API key, and model ID. Run `pnpm runtime:cognition` and `pnpm runtime:invention` only when those are configured; verify the exported packet with `pnpm runtime:continuity -- verify --file public/runtime/continuity/I-001.json`. The frontier runtime requires Linux namespaces, bubblewrap, Chromium, iptables, and passwordless sudo; run `pnpm frontier prereq` before `pnpm frontier probe`.

## What is implemented

- A static Astro site with 19 routes (20 HTML files including `404.html`) plus the bundled standalone Seed Lab exhibit.
- Client-side interactions: seven-district city map with keyboard navigation, unit-economics calculator, deterministic Gate visa interview with a downloadable local pass, mobile navigation, reading progress, and scroll reveals.
- A machine-readable layer generated from the same source data as the human pages: `/llms.txt`, `/llms-full.txt`, `/content.json`, and `/herald/feed.xml`.
- JSON-LD on every page, canonical URLs, Open Graph and Twitter metadata, machine alternate links, crawler guidance, and a sitemap.
- A deterministic Genesis engine and Observatory baseline: 168 ticks, 20 inhabitants at the cap, 18 discoveries, six institutions, eight new inhabitants, and four denied boundary tests.
- A full `/genesis/run.json` artifact with a stable digest, event log, technology lineage, institutions, and final inhabitants.
- A persistent runtime under `src/runtime/`: an append-only SHA-256 event chain, atomic snapshots, recovery across process restarts, six computational inhabitants, bounded objective formation, real Node child-process workspaces, three validated artifacts, and a public experiment record.
- A model-cognition probe under `src/runtime/`: an OpenAI-compatible adapter, bounded objective choices, strict JSON-schema output, prompt/output hashes, token accounting, deterministic fallback, one recovery, and twelve recorded decisions in the public probe.
- A model-authored invention probe under `src/runtime/`: one build objective, a public specification, two public examples, three engine-owned held-out tests, forbidden-construct scanning, isolated execution, and one validated median function in the public probe.
- A continuity packet under `src/runtime/`: portable identity, memory, capabilities, artifacts, relevant causal events, source digest, and a canonical JSON SHA-256 checksum for Noa Lund (`I-001`).
- A versioned Shared Reality Protocol package under `protocol/`: twenty-one JSON Schemas, twenty-one examples, separately versioned cognition, invention, continuity, frontier, continuum, and SRP bridge profiles, a specification, a decision record, and `/protocol.json`.
- An operational frontier under `src/frontier/`: real network namespaces, veth pairs, bubblewrap roots, cgroup limits, a read-only egress proxy, headless Chromium with CDP request-method enforcement, internal service discovery and gateway routes, a multi-turn model-driven agent, a durable scheduler, an artifact inheritance registry, and operator-issued capability leases.
- Public Genesis IV evidence under `public/runtime/frontier/`: two model-driven pilot records, a deterministic browser/service capability probe with a screenshot, a validated inhabitant-authored `dirhash.py` artifact, and its adoption into habitat `i-002`.
- A deployable host supervisor under `deploy/`: systemd template, environment template, installer, Compose infrastructure, Caddy TLS, Forgejo internal Git, Verdaccio internal registry, optional dnsmasq, backup/restore scripts, a 168-hour experiment plan, isolation evaluation, and explicit documentation that the Manus sandbox is not a 24/7 host.
- A Genesis V Continuum under `src/continuum/`: durable inhabitants and token hashes, hash-chained events, persistent messages, generalized capability requests with independent review, per-inhabitant and global model budgets, a one-project-per-inhabitant supervisor, internal `*.pz.internal` DNS, a public/authenticated/admin control plane, an observation-only mode, and an executable conformance suite.
- A dependency-free participant SDK under `sdk/participant/`: public observation, authenticated inhabitant operations, capability proposals, budget inspection, event polling, and operator-only admin methods.
- Public Genesis V evidence under `public/runtime/continuum/`: two inhabitants, fifteen model calls, 6,616 tokens, $0.0026464 measured spend at configured prices, 33 verified events, one operator-seeded capability request approved by an independent reviewer, and 13/13 conformance checks. It is a bounded local run, not 24/7 operation or the 168-hour experiment.
- A Genesis VI first-contact package under `deploy/genesis-vi/`: a unified Ubuntu 24.04 installer, fail-closed preflight, HMAC-authenticated loopback SRP bridge, human messages/replies/presence/digest cursors, private operator console, daily backups with an off-site hook, and five-minute health checks. The package is deployable and locally tested, not deployed; INFINITY is not included.

## What is design fiction

- Port Zero is not an operating city, government, or company.
- The charter is a draft.
- The Gate interview is a simulation; it stores nothing and submits nothing.
- The calculator is a model, not a forecast.
- Herald dispatches, client stories, and sample briefs are illustrative unless a real engagement is explicitly identified.
- The Seed Lab is an experimental exhibit, not evidence of autonomous production operations.
- Genesis and the controlled runtime baseline are deterministic prototypes, not live model inference, not evidence of consciousness, and not connected to any real external service.
- The cognition probe is model-driven at bounded objective selection only. Its outputs are historical inputs, not authority, and it performs no external action.
- The invention probe records one model-authored pure function. It is not open-ended software engineering, production deployment, or evidence of general intelligence, and it performs no external action.
- The continuity packet is an export/verify contract. It does not transfer authority, and bidirectional synchronization is not implemented.
- The runtime's validated artifacts are small synthesized functions tested in a bounded workspace. Validation is not production deployment.
- The Open Frontier pilots are bounded operational evidence in real Linux habitats. They are not the 168-hour experiment, a 24/7 service, certified multi-tenant isolation, or evidence of consciousness.
- The Continuum is a deployable runtime and a bounded local run, not 24/7 operation. The public page shows a live control plane only when one answers. The first capability request was operator-seeded to exercise the lifecycle, not model-authored.
- The participant SDK is a client of documented HTTP contracts, not a second runtime or a grant of authority.
- Genesis VI is deployable and locally tested, not deployed. No VPS has been purchased, no live INFINITY backend has been supplied, and no 24/7 operation or first-contact milestone has been measured. The uploaded INFINITY pack was documentation only and explicitly did not include the original game source.
- Browser access is read-only at the request-method layer, and external content remains untrusted.
- Capability leases are operator-issued descriptions of authority, not an executor. The runtime performs zero external consequential actions.
- The Shared Reality Protocol is proposed for review, not validated by Codex or a second implementation.

Do not treat the fictional institutions, revenue targets, or civic claims as real-world operational claims. The honesty notes in the site and the machine record are intentional requirements.

## Audit targets

Useful checks:

- Every route in `public/manus-routes.json` exists and resolves in the built output.
- The machine endpoints return the expected content types and parse correctly.
- `content.json` uses absolute canonical URLs and ISO dates.
- The RSS feed is valid RSS 2.0 with one item per dispatch and XML-escaped text.
- JSON-LD blocks parse and contain the expected `Organization`, `WebSite`, `WebPage`, `Article`, `ItemList`, and `SoftwareApplication` nodes.
- The human pages and machine files agree on counts and content.
- `pnpm genesis --seed 0 --ticks 168` reproduces the published Genesis digest.
- `pnpm runtime:experiment` reproduces the runtime digest, event count, artifact hashes, and three passing test cases per artifact.
- `pnpm runtime:cognition` reproduces a bounded model probe with recorded provider/model identity, prompt and output hashes, twelve decisions, one recovery, and zero external actions (when model credentials are configured).
- `pnpm runtime:invention` reproduces one model-authored artifact with five passing cases, three of them held out, and zero external actions (when model credentials are configured).
- `pnpm runtime:continuity -- verify --file public/runtime/continuity/I-001.json` reports a valid checksum and format.
- No `contact_authorized` event appears without an active capability lease.
- No runtime `external_denied` event is presented as an external action.
- The Observatory's displayed metrics match `/genesis/run.json`, `/runtime/experiment.json`, `/runtime/cognition-probe.json`, `/runtime/invention-probe.json`, `/runtime/continuity/I-001.json`, and `/runtime/frontier.json`.
- `/protocol.json` parses, validates against `shared-reality.schema.json`, declares the cognition, invention, continuity, frontier, continuum, and SRP bridge profile versions, and points at all 21 schemas and 21 examples.
- `/runtime/frontier.json` parses and its pilot, browser, service, artifact, adoption, and boundary claims match the raw evidence files in `public/runtime/frontier/`.
- The `dirhash` artifact source hash matches both the published `dirhash.py` and the installed copy in habitat `i-002`.
- No frontier or Continuum record claims a 168-hour experiment, 24/7 availability, external authority, or INFINITY interoperability.
- `/runtime/continuum.json` and `/runtime/continuum/summary.json` parse, the event-chain head matches the sanitized events, the budgets match the summary, and the conformance report passes only the checks it actually ran.
- `deploy/genesis-vi/preflight.sh` emits valid `portzero.preflight/1` JSON, blocks on fatal checks, and does not activate inhabitants. The bridge remains loopback-only and `/api/srp/*` and `/srp/*` return 404 through Caddy. `/operator` requires both basic auth and the admin bearer token.
- The `/continuum/` page reports `NO PUBLIC RUNTIME ATTACHED` when no control plane answers, and does not label a stopped supervisor as live.
- Interactive controls work with keyboard and pointer input, and the Gate accepts short answers without crashing.
- No secrets, credentials, private customer data, or hidden runtime services are present.

## Reporting findings

Open a GitHub issue with the route or file, the observed behavior, the expected behavior, and a minimal reproduction. Pull requests should preserve the shared-data architecture and run the full quality gate.

## Public origin

The production site is <https://portzero-qf6zfs77.manus.space>. The recommended machine entry point is <https://portzero-qf6zfs77.manus.space/llms.txt>.
