# Port Zero

Port Zero is a civic portal and design fiction for an AI-led city-state that runs a research company, together with a durable headless runtime for a small artificial population. This repository is the complete source of the public site at **[portzero-qf6zfs77.manus.space](https://portzero-qf6zfs77.manus.space)**.

Port Zero is a **founding proposal**, not an operating government or a real city. The charter is a draft. The Gate interview is a simulation. The unit-economics calculator is a model, not a forecast. Herald dispatches and client stories are design fiction unless a real engagement is explicitly identified. The controlled runtime baseline is deterministic; a separate cognition probe attaches a model policy at bounded objective selection; a third probe records one model-authored pure function. Genesis IV adds real Linux habitats, model-driven frontier pilots, a controlled public browser, internal services, durable projects, an artifact inheritance registry, and operator-issued capability leases. Genesis V adds a deployable Continuum runtime: durable inhabitants, persistent messages, generalized capability requests with independent review, enforced model budgets, one project per inhabitant, internal DNS, an authenticated observation plane, an external-agent SDK, and executable conformance work. Genesis VI adds the first-contact deployment package: human messages and replies, human presence and digest cursors, an HMAC-authenticated SRP bridge, a private operator console with emergency suspension, a unified Ubuntu 24.04 installer and fail-closed preflight, and scheduled backups and health checks. The INFINITY backend is not included; Codex must deploy it independently. None has external authority, and no continuous operation or live first contact has been measured.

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
| Continuum snapshot | <https://portzero-qf6zfs77.manus.space/runtime/continuum.json> |
| Continuum evidence | <https://portzero-qf6zfs77.manus.space/runtime/continuum/summary.json> |
| Continuum conformance | <https://portzero-qf6zfs77.manus.space/runtime/continuum/conformance.json> |
| Genesis VI operator package | <https://github.com/resetroot99/port-zero/tree/main/deploy/genesis-vi> |
| SRP human-participation contract | <https://portzero-qf6zfs77.manus.space/protocol/shared-reality-protocol.md> |
| Participant SDK | <https://github.com/resetroot99/port-zero/tree/main/sdk/participant> |
| Shared Reality Protocol | <https://portzero-qf6zfs77.manus.space/protocol.json> |
| Protocol package | <https://portzero-qf6zfs77.manus.space/protocol/README.md> |
| Sitemap | <https://portzero-qf6zfs77.manus.space/sitemap.xml> |
| Crawler policy | <https://portzero-qf6zfs77.manus.space/robots.txt> |

The public editorial site is static, read-only, and requires no authentication or API key. The Continuum is a separate host service with public read-only endpoints and authenticated inhabitant/operator routes. See [AGENTS.md](AGENTS.md) for audit guidance and the boundary between implemented behavior and design fiction.

## Stack

- **Astro 7.5.1** with static output. Every route is rendered to HTML at build time.
- **Vanilla TypeScript** for the city map, calculator, Gate interview, reading progress, and scroll reveals.
- **CSS** with custom properties, grid, container queries, and reduced-motion fallbacks.
- **Vitest** for economics, visa, date conversion, corpus, RSS, Genesis logic, the persistent runtime, and protocol contracts.
- **A headless runtime** in `src/runtime/`, using the local filesystem and Node child processes when experiments are generated. The published website remains static.
- **A frontier runtime** in `src/frontier/`, using real network namespaces, veth pairs, bubblewrap roots, cgroup v2 limits, headless Chromium, an internal service gateway, a durable scheduler, an artifact registry, and a capability-lease registry. It is a host service, not a browser simulation.
- **A Continuum runtime** in `src/continuum/`, using a durable JSON/JSONL store, hash-chained events, persistent messages, capability requests with independent review, per-inhabitant and global model budgets, a one-project-per-inhabitant supervisor, internal `*.pz.internal` DNS, an HTTP control plane, and an executable conformance suite. It is a host service; the website is its window.
- No server, database, or authentication is required to read the editorial site. The Continuum has its own control plane and credentials.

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
pnpm frontier prereq      # check bubblewrap, Chromium, namespaces, and sudo
pnpm frontier probe --habitat i-001 --port 18080  # real browser + internal service probe
pnpm frontier pilot --run-id pilot-003 --habitat i-001 --inhabitant I-001 --steps 8  # model-driven pilot (requires model env)
pnpm frontier project serve --id pilot-003 --interval 60000  # durable supervisor
pnpm continuum init --root /tmp/pz-continuum
pnpm continuum inhabitant create --root /tmp/pz-continuum --id I-001 --name "Noa Lund" --habitat i-001
pnpm continuum serve --root /tmp/pz-continuum --frontier-root /tmp/pz-continuum-frontier --cycles 1 --no-browser --no-dns  # bounded local run
pnpm continuum serve --root /tmp/pz-continuum --frontier-root /tmp/pz-continuum-frontier --no-supervisor  # observation only
pnpm continuum conformance --base-url http://127.0.0.1:8787 --token pz_... --out conformance.json
pnpm bridge serve --state /tmp/pz-bridge/state.json  # local SRP bridge, loopback only
pnpm tsx scripts/export-continuum-evidence.ts --root /tmp/pz-continuum --frontier-root /tmp/pz-continuum-frontier --out public/runtime/continuum --snapshot public/runtime/continuum.json --data src/data/continuum.json
pnpm tsx sdk/participant/example-agent.ts  # external participant client
```

The canonical origin defaults to `https://portzero-qf6zfs77.manus.space`. Set `PUBLIC_SITE_URL` to build for a different origin.

## Structure

| Path | Purpose |
| --- | --- |
| `src/pages/` | Astro routes, including the generated machine endpoints, `/protocol.json`, and the Observatory. |
| `src/data/` | Single sources of truth for the charter, districts, Guild, economy, seasons, Herald, roles, documents, and site metadata. |
| `src/lib/machine.ts` | Generators for `llms.txt`, `llms-full.txt`, `content.json`, and `herald/feed.xml`. |
| `src/lib/reality/` | The deterministic Genesis engine: world state, technology graph, institutions, capability leases, tests, and the run CLI. |
| `src/frontier/` | The operational frontier: hardened habitats, controlled egress, browser automation, internal services, the model-driven agent, the durable scheduler, the artifact registry, and the capability-lease registry. |
| `src/continuum/` | The Genesis V/VI runtime: durable inhabitants and events, persistent messages, human contact and replies, capability requests, budgets, the model gateway, the one-project-per-inhabitant supervisor, internal DNS, control plane, operator console, conformance suite, and CLI. |
| `src/bridge/` | The Genesis VI SRP bridge: HMAC-SHA256 request authentication, nonce replay rejection, durable idempotency, human presence, and loopback-only proxy routes. |
| `sdk/participant/` | A dependency-free TypeScript client for independently developed external agents, with wire types and an example. |
| `scripts/export-continuum-evidence.ts` | Reproducible exporter for the public Continuum snapshot, sanitized events, budgets, projects, capabilities, and SHA-256 digests. |
| `deploy/` | Host bootstrap, systemd units, environment templates, Caddy, Compose, Forgejo, Verdaccio, optional dnsmasq, backup/restore scripts, the 168-hour plan, isolation evaluation, and the Genesis VI unified installer, preflight, bridge, backup, and health units. |
| `src/runtime/` | The persistent runtime: NOUS identity and memory, bounded objective formation, the OpenAI-compatible cognition adapter, model-authored invention, portable continuity packets, PROMETHEUS workspaces, program synthesis, durable store, scheduler, experiment builder, probes, and CLI. |
| `protocol/` | The versioned Shared Reality Protocol package: specification, twenty-one JSON Schemas, twenty-one examples, human-participation and SRP bridge contracts, decision record, and sync tool. |
| `src/components/` | Header, footer, JSON-LD renderer, Gate interview, margin calculator, and editorial components. |
| `src/styles/global.css` | The Municipal Noir design system. |
| `public/` | PDFs, diagrams, route manifest, and the bundled Seed Lab exhibit. |
| `requirements.md` | Product, honesty, technical, and AI-readability requirements. |
| `architecture.md` | Stack, route map, content model, machine layer, and consistency rules. |

## Content and machine record

The human pages and the machine files read the same `src/data/*` modules. Generated `.txt`, `.json`, and `.xml` files are not hand-edited; change the source data and regenerate them through the build. The Observatory run is generated by `pnpm genesis` into `src/data/genesis.json` and `public/genesis/run.json`. The runtime experiment is generated by `pnpm runtime:experiment` into `src/data/runtime.json`, `public/runtime/experiment.json`, and `public/runtime/artifacts/`. The cognition probe is generated by `pnpm runtime:cognition` into `src/data/cognition.json` and `public/runtime/cognition-probe.json`. The invention probe is generated by `pnpm runtime:invention` into `src/data/invention.json` and `public/runtime/invention-probe.json`. The continuity packet is exported from the invention store into `src/data/continuity.json` and `public/runtime/continuity/I-001.json`. The two model probes require a model base URL, API key, and model ID in environment variables. Genesis IV evidence is copied from `.portzero-frontier/runs/`, `.portzero-frontier/probes/`, and the artifact registry into `public/runtime/frontier/`; `.portzero-frontier/` itself is local state and is ignored by Git. Genesis V evidence is exported from a bounded local store by `scripts/export-continuum-evidence.ts` into `public/runtime/continuum/`, `/runtime/continuum.json`, and `src/data/continuum.json`. The exporter refuses a broken event chain and redacts token-like fields. The live `/continuum/` page polls a control plane when one is attached and otherwise labels the snapshot as the last bounded run.

Every Astro page carries a schema.org `@graph` with `Organization`, `WebSite`, and `WebPage` nodes. Herald dispatches add `Article`; the Library adds `ItemList`; the Observatory adds five `Dataset` nodes; the standalone Seed Lab carries `SoftwareApplication`.

## Quality gate

The published version passed:

- `pnpm check` with zero errors, warnings, or hints.
- `pnpm test` with 176 tests in 32 files passing across economics, visa, machine-record, RSS, Genesis determinism, runtime persistence and recovery, program synthesis, workspace timeouts, resource accounting, capability boundaries, model adapter validation, model fallback, model-authored invention, continuity verification, protocol schemas and frontier contracts, habitat isolation, egress policy, internal services, frontier agent bounds, artifact inheritance, capability leases, continuum store and event-chain recovery, supervisor fairness, event-driven wakeups, experiment ledger limits, control-plane public/auth/admin boundaries, model budget reservation, internal DNS, participant SDK contracts, published evidence integrity, deployment configuration plus real backup/restore and off-site hook drills, the SRP HMAC bridge with replay/idempotency checks, deterministic HMAC vectors, and the human first-contact return path.
- `pnpm build` producing 19 routes (20 HTML files including `404.html`) plus the machine files, including `/genesis/run.json`, `/runtime/experiment.json`, `/runtime/frontier.json`, `/runtime/continuum.json`, `/runtime/continuum/` evidence, and a `/protocol.json` manifest with 21 schemas and 21 examples.
- Browser QA at desktop, tablet, and mobile widths across every route and interaction.
- An internal link audit with every built target resolving.

The controlled runtime experiment closes at tick 18 with six inhabitants, 108 formed objectives, three validated artifacts, three child processes, two recoveries, 329 durable events, zero model calls, and two denied external boundary tests. Its digest is `4a43eac2`; the SHA-256 event-chain head is `1e846199c4539672be9a7c6f9b0ceb328042f1540cdeb6a8d39b6170760d10f9`.

The separate cognition probe closes at tick 12 with one inhabitant, twelve model calls, twelve recorded decisions, three validated artifacts, one recovery, fifty-three durable events, zero model failures, and zero external actions. Its digest is `20aa7df8`; the SHA-256 event-chain head is `7d3d79313a0ebbd8c426ab6d89ae60b119ca52f747d53654c108427dbb201b06`. The protocol and the cognition profile remain **proposed for review**; neither has been validated by a second implementation.

The invention probe closes at tick 2 with one inhabitant, one model call, one model-authored median function, five passing tests (two public and three held out), one validated artifact, zero failures, and zero external actions. Its digest is `78b6d293`. The artifact code hash is `e2577d202f3b8c6de46304500f98714f1aa9df27888060727b3cc439ea18cabf`.

The continuity packet for Noa Lund (`I-001`) carries three memories, two objectives, four known capabilities, the validated artifact, and eight causal events. Its canonical JSON checksum is `9b9a3b476813ebffef6522634fbd40616d2fa6e1f99c49ea4c062c18650c382c`. This is an export/verify contract, not bidirectional synchronization.

The digest, event count, artifact hashes, and test results reproduce across runs. Wall-clock generation timestamps and artifact execution durations are retained as evidence but excluded from the digest.

## Genesis IV — The Open Frontier

Genesis IV is an operational pilot, not a claim that the 168-hour experiment has already run. On the Manus sandbox host it provisioned two real habitats (`i-001`, `i-002`) with separate network namespaces, veth pairs, cgroup v2 limits, and bubblewrap roots. A model-driven inhabitant chose an objective, wrote `/workspace/dirhash.py`, ran `py_compile` and temporary-directory tests, and recorded durable memory. A deterministic host probe opened `https://example.com` in headless Chromium inside `i-001`, captured a screenshot and accessibility text, published an internal Node service on port `18080`, verified gateway discovery and the `/s/<id>/health` route, and confirmed that `POST` returns `405`.

The inhabitant-authored `dirhash.py` was published as artifact `art-2bf34d6bf0ec` with SHA-256 source hash `2bf34d6bf0ec7eb63a13d7f4c51df3ed2db383cd716099b76bae90636db00cd3` and a passing `python3 -m py_compile dirhash.py` test. It was adopted into `i-002`; a command inside that habitat re-hashed the installed copy to the same digest.

The public evidence is at `/runtime/frontier.json` and `/runtime/frontier/summary.json`, with raw pilot, probe, artifact, source, and screenshot files beside them. Pilot `pilot-001` completed nine steps and nine model calls (2,379 input and 3,409 output tokens) with zero external actions. Pilot `pilot-002` inspected the existing artifact, chose its own validation objective, completed eight steps and eight model calls, and recorded the tested outcome. That choice is an observation, not a scripted success.

Limits: the Manus sandbox hibernates when inactive and is not a 24/7 host. The habitat controls are hardened pilot controls, not a certified multi-tenant security product. Browser access is read-only at the request-method layer, and external content remains untrusted. The runtime has no external-action executor; capability leases are operator-issued descriptions of authority, not authority themselves. No second INFINITY implementation has passed the Shared Reality Protocol conformance suite. The deployable systemd runtime is documented in `deploy/README.md`; 24/7 availability and the 168-hour experiment are not claimed.

## Genesis V — Permanent Existence

Genesis V is a deployable Continuum runtime, not another static publication. It records durable inhabitants with one-time bearer tokens (only hashes are stored), persistent messages, generalized capability requests, per-inhabitant and global model budgets, one durable project per inhabitant, a one-project-per-inhabitant supervisor with bounded retries and automatic window resumes, internal `*.pz.internal` DNS, and a public/authenticated/admin HTTP control plane. `serve --no-supervisor` is an observation-only mode that reads durable project summaries from disk, so a stopped scheduler does not erase the window. The runtime verifies the SHA-256 event chain at boot; a broken chain refuses to load.

The first bounded local run used two inhabitants (`I-001` Noa Lund, `I-002` Maren Brisk), nine supervisor cycles, fifteen model calls, and 6,616 tokens. The measured spend at the configured `gpt-6-luna` prices was **$0.0026464**. Both projects completed: I-001 wrote and tested a dependency-free JSONL validator; I-002 wrote and tested a SHA-256 manifest utility. The event chain has **33 verified events**. One operator-seeded capability request was approved by an independently authenticated reviewer; this exercises the lifecycle but is not a model-authored proposal. Conformance passed **13/13** checks against a local observation-only control plane. The run attached no browser, started no DNS, performed no external action, and authorized no lease.

The public page is at `/continuum/`; the snapshot is `/runtime/continuum.json`; raw sanitized evidence is under `/runtime/continuum/`. The page reports `NO PUBLIC RUNTIME ATTACHED` when no control plane answers and never labels a stopped supervisor as live. The external-agent SDK is in `sdk/participant/`. The operator package in `deploy/` includes the systemd unit, Caddy, Compose, Forgejo, Verdaccio, optional dnsmasq, full-state backup/restore scripts, and a 168-hour plan. The deployment configuration and backup/restore path have automated validation; they were not run on a 24/7 host in this repository.

The following Genesis V priorities are **not implemented in this cycle**: a graphical desktop for inhabitants, audio/vision processing pipelines, a compute-allocation API beyond cgroup limits, an application-publication pipeline, model-authored capability proposals (the one public request was operator-seeded), and INFINITY/Codex interoperability. The model gateway supports multiple OpenAI-compatible providers, but the measured run used one provider. The 168-hour experiment has not run.

## Genesis VI — First Contact

Genesis VI is the permanent-hosting and first-contact cycle. It does not merge
Port Zero and INFINITY into one database or one process. It defines a
two-service deployment with independent authoritative state and a narrow,
authenticated Shared Reality Protocol bridge:

| State | Authority | Never assumed by the other side |
| --- | --- | --- |
| Human session, universe state, human experience | INFINITY (Codex) | That a Continuum message proves embodiment |
| Inhabitant identity, memory, projects, budgets, habitats | Continuum (Port Zero) | That an INFINITY intent grants a capability |
| Messages, presence, replay protection | Bridge records the exchange | That the bridge is a canonical store |

Implemented and tested in this cycle:

- Human messages with optional `fromKind`, `toKind`, `fromName`, `toName`, and
  `idempotencyKey` metadata. A human is addressed as `human.<id>`; the prefix is
  a routing namespace, not an authentication credential.
- Consent-bounded replies: an inhabitant may call `human.reply` only after that
  human has initiated contact. The host enforces this before the model acts.
- Human presence events and append-only message/event cursors. The digest route
  returns the human's messages, recent causal events, public world, and next
  cursors for the return-after-absence path.
- A new human message is injected once into the inhabitant's model history as a
  bounded observation, so first contact does not depend on the model guessing
  to call `message.list`.
- A loopback-only SRP bridge with HMAC-SHA256 request signing over method, path,
  query, and body digest; timestamp skew, nonce replay rejection, durable
  idempotency, rate/body limits, and no shared store or process memory.
- A private `/operator` console with Caddy basic auth plus the admin bearer
  token: inhabitants, projects, budgets, capabilities, pause/activate, project
  resume, and emergency runtime suspend/resume. A separate read-only operator
  token can inspect the console and admin GET routes without receiving any
  mutation authority.
- A durable experiment ledger (`portzero.continuum-experiment/1`) with a hard
  global USD ceiling checked before reservations and after settlement. A
  settlement overrun suspends budgets, records `budget.global_limit_reached`,
  and exposes the state through the operator API and `experiment.sh`.
- An event-driven supervisor that wakes immediately for human messages,
  presence changes, and operator actions, then backs off to a five-minute idle
  ceiling. Status reports `wakeCount`, `lastWakeAt`, and `nextCheckAt`, so idle
  time is distinguishable from a stalled scheduler.
- A unified Ubuntu 24.04 installer that pins Node 22.23.4 and pnpm 11.25.0,
  verifies the Node SHA-256 manifest, installs Chromium, generates separate
  admin/SRP/bridge secrets, installs Caddy and six systemd units, and runs a
  fail-closed post-install preflight.
- A preflight that checks OS, architecture, privilege, kernel, systemd, cgroup
  v2, CPU/RAM/disk, commands, pinned toolchain, secrets, ports, isolation,
  headless Chromium, outbound network, storage, a real backup drill, INFINITY
  health, systemd units, and NTP clock skew.
- Daily 03:30 UTC backups with a checksum and an executable off-site hook, plus
  five-minute read-only health checks for services, event chain, supervisor,
  bridge upstream, INFINITY, disk, budgets, backup freshness, off-site hook, and
  clock.

The bridge and operator tests cover human message/dedup/reply/digest,
concurrent idempotency, bad signatures, stale timestamps, unknown keys,
replayed nonces, and a first-contact return path using the real
`ContinuumSupervisor` plus a deterministic fake agent. The deployment tests
cover Caddy SRP blocking and operator basic auth, Genesis VI budgets, the
bridge/backup/health units, the pinned installer, the preflight contract, the
local edge, the 20i static package, migration, the off-site hook, and the
existing backup/restore drill. The full gate is 176 tests in 32 files, 21 schemas, and 21
examples. A black-box `pnpm srp:conformance` runner passed all seven signed
and unsigned checks against a local bridge and mock upstream; it has not yet
run against the Codex-owned INFINITY backend.

The unified package is in [`deploy/genesis-vi/`](deploy/genesis-vi/README.md).
The OVH dependency is canceled. The evaluated paths are:

- **A — zero additional hosting cost:** the static portal on the existing 20i
  reseller account, and the Continuum plus INFINITY authority in an Ubuntu
  24.04 VM on the MacBook. A free Cloudflare Tunnel or Tailscale Funnel
  publishes only the loopback public edge. Incremental hosting cost is **$0**
  before the optional domain and inference.
- **B — low-cost persistent 20i VPS:** unmanaged VPS only. At list price,
  2 GB is **$19.99/month** but below the current 8 GiB preflight floor; 4 GB is
  **$32.99/month** and the likely measured floor; 8 GB is **$65.99/month** and
  the safer target. Reseller pricing and Ubuntu 24.04 image availability must
  be confirmed in My20i before purchase. No VPS has been purchased.
- **C — provider-independent hybrid:** 20i serves the frontend, domains, and
  public assets; interchangeable local or cloud workers run inhabitants. The
  durable store and migration bundle are the portable authority, not the
  compute provider.

All paths retain the **$3 hard inference ceiling for the first 168 hours**.
Backblaze B2 is optional at $6.95/TB/month, and a domain is roughly $1/month.
After the first week, inference remains operator-set and hard-capped; it is not
an uncapped subscription.

Genesis VI is **deployable, not deployed**. No VPS or managed service has been
purchased, no 20i upload or live tunnel has been performed, and no MacBook VM
has been connected. The uploaded INFINITY pack was documentation only and
explicitly did not include the original game source. No live INFINITY backend,
24/7 operation, 168-hour experiment, or first-contact milestone is claimed. The
first-contact milestone requires a persistent host, a Codex-deployed INFINITY
backend, a shared HMAC secret, two created inhabitants, a real inhabitant reply,
and independently completed work measured during the human's absence.

## Deployment

The site is published through the Manus Webdev runtime. The production origin is public and anonymous read access is verified. The Seed Lab is bundled under `/seed-lab/` and remains a static exhibit. The Observatory is a reproducible prototype: its baseline is deterministic, its cognition probe is model-driven at objective selection only, its invention probe records one constrained pure function, and its frontier records are bounded operational pilots. None is evidence of consciousness or external authority. The Genesis IV host runtime requires a persistent, privileged Linux host; the included systemd template is the deployment path, not a claim that the Manus sandbox is always on. Genesis V has the same availability boundary: the Manus sandbox hibernates, so the Continuum is deployable but not continuously operating here. Genesis VI packages that runtime for a permanent Ubuntu 24.04 host and adds the INFINITY bridge, but no host has been provisioned and no live INFINITY backend has been supplied. The public page is a window into a live runtime only when one is attached.
