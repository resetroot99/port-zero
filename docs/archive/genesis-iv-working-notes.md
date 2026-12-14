<!--
Archival working notes preserved from the ignored local runtime directory.
These are research and implementation-history notes, not current status.
They may contain superseded test counts, local network-namespace addresses,
and unfinished observations. Do not treat them as a release record.
The current authoritative status is CODEX_MASTER_HANDOFF.md.
-->

# Genesis IV working notes (local, ignored)

Base commit: 89b9d17c531d449c9197932fd09db2f6269e9836. Genesis IV commit: c273ab65d349db4face275ca8833f73e5b047cca. Published live.

## Verified real runtime
- Habitats: i-001 (10.200.3.1/.2), i-002 (10.200.4.1/.2), both ready; netns pz-i-001/pz-i-002; cgroup /sys/fs/cgroup/portzero/<id>; bwrap root.
- `create()` is idempotent when existing status ready and netns exists; otherwise rebuilds.
- Browser probe: `pnpm frontier probe --habitat I-001 --port 18080` succeeded.
  - https://example.com status 200, title Example Domain, screenshot `.portzero-frontier/habitats/i-001/evidence/browser/1797228156063-capability-probe.png`.
  - service svc-db7b65ed07 running, gateway discovery 200, route 200 body `{"ok":true,"service":"capability-probe"}`, POST 405, egress 6 allowed events.
  - evidence `.portzero-frontier/probes/capability-probe-1797228156701.json`.
- pilot-001 project record completed 9 steps/9 calls, 2,379 input/3,409 output tokens, objective dirhash.py, py_compile and temp-dir tests passed. Project file `.portzero-frontier/projects/pilot-001.json`; regenerated evidence `.portzero-frontier/runs/pilot-001.json` digest ca6f55d5cdf38d1e2ca3b801c718a4e0295067d99d39675c5c539308040d665e. Public summary/pilot file updated.
- pilot-002 completed 8 steps/8 calls, 1,448/1,523 tokens; model inspected existing dirhash.py and chose its own validation objective (browserVisits 0/services 0). Evidence `.portzero-frontier/runs/pilot-002.json` digest 0207152235bca8462260db4e30565dcfaeefeb749752f8eb2454faf6079b2df8.
- Artifact `art-2bf34d6bf0ec` dirhash, source hash `2bf34d6bf0ec7eb63a13d7f4c51df3ed2db383cd716099b76bae90636db00cd3`, bytes 3886, status validated (py_compile exit 0), adopted into i-002, re-hashed inside i-002 to same digest. Record `.portzero-frontier/artifacts/art-2bf34d6bf0ec/artifact.json`.

## Implemented code
- `src/frontier/habitat.ts` idempotent create.
- `src/frontier/agent.ts`: artifact tools, lease.list, finish marks objectiveStatus completed, pauseReason, maxTokens budget enforcement, budget evidence.
- `src/frontier/artifacts.ts` + tests (3).
- `src/frontier/leases.ts` + tests (3).
- `src/frontier/cli.ts`: probe, project serve with full stack, artifact commands, lease commands, max-tokens flags.
- `src/frontier/scheduler.ts`: onStep on inactive project.
- Protocol: 16 schemas/15 examples (new habitat, service, frontier-artifact, frontier, lease). `src/runtime/protocol.ts` counts 16/15, tests 5, profiles.frontier 0.1.0; `SharedRealityManifest` type updated; shared-reality schema profiles updated; protocol README/CHANGELOG updated.
- Public evidence: `public/runtime/frontier/{summary.json,README.md,pilot-001.json,pilot-002.json,capability-probe.json,artifact.json,dirhash.py,browser-example-com.png}`.
- Site: `src/pages/frontier.astro`, `src/pages/runtime/frontier.json.ts`, `src/data/frontier.json`; nav/frontier ticker; machine.ts frontier payload/links.
- Deploy: `deploy/{README.md,install.sh,portzero-frontier@.service,frontier.env.example}`.
- Docs updated: README, architecture, requirements, AGENTS, protocol README/CHANGELOG.
- `.gitignore` includes `.portzero-frontier/`.

## Current test/build state
- `pnpm check`: 0 errors, 0 warnings, 0 hints (before last doc edits; re-run).
- `pnpm test`: 86 tests / 15 files pass (fresh clone).
- `pnpm build`: 18 pages built (fresh clone).
- `pnpm protocol:sync` run; 16 schemas/15 examples mirrored.
- public/manus-routes.json includes `/frontier`.
- Fresh-clone audit passed; live-origin audit passed (frontier page, runtime/frontier.json, summary, protocol 16/15, pilot evidence, dirhash hash, screenshot).
- Commit c273ab6 pushed to origin/github; Webdev publish succeeded at https://portzero-qf6zfs77.manus.space.

## Remaining
1. Run `pnpm protocol:sync`; ensure public/protocol has new schemas/examples.
2. Update `public/manus-routes.json` route list.
3. Run `pnpm check`, `pnpm test`, `pnpm build`; inspect built frontier page.
4. Maybe add machine.test assertion for frontier; optional.
5. Commit Genesis IV (preserve 89b9d17), push origin + github.
6. Publish webdev project `wdp_2e39e180c3128510071910d5`; verify live `/frontier/`, `/runtime/frontier.json`, `/protocol.json` counts.
7. Fresh clone audit: install/check/test/build, verify evidence hashes.
8. Report actual implementation, evidence, limits; no 168h/INFINITY claims.

## Genesis V — Continuum (in progress, after c273ab6)
Directive: `/home/ubuntu/upload/Pasted_content_23.txt`. Priority: permanent existence, not another bounded demo. No persistent VM attached; only sandbox + offline Mac. Must prepare deployable external runtime and exact commands/costs, not claim continuous operation.

Implemented so far (uncommitted):
- `src/continuum/types.ts`: continuum constants, inhabitants, events, messages, capability requests, budgets, public world.
- `src/continuum/store.ts`: durable JSON + JSONL hash-chained event store, identities/token hashes, messages, capability requests, budget reservation/settlement, public world snapshot, recovery counters.
- `src/continuum/model-gateway.ts`: `BudgetedChat` reserves/settles tokens and USD against host ledger; `ModelGateway` selects providers by capability/weight.
- `src/frontier/agent.ts`: added actions `message.send/list`, `capability.request/list`, `service.discover`, `world.observe`, `budget.status`; optional `continuum` tools; `FrontierBudgetWindow` for continuous operation; `budgetWindow` reset on resume; window-based step/model/token/wall checks; `listProjects`; system prompt mentions internal Git/registry URLs. Need tests/typecheck.

Still to build:
- `src/continuum/supervisor.ts`: multi-project continuous scheduler, per-inhabitant agent/chat, auto-resume max-steps/max-wall with cooldown and durable retries, budget-aware skip, events.
- `src/continuum/control-plane.ts`: authenticated HTTP API + public live world/events endpoints + CORS/rate limit.
- `src/continuum/cli.ts`: init, inhabitant create/list, serve, status, message, capability decide, experiment prep.
- `src/continuum/dns.ts`: service DNS hosts config generator (dnsmasq).
- `src/continuum/sdk.ts` or `sdk/participant/`: external agent SDK.
- `src/continuum/conformance.ts` + reference service / conformance tests.
- `src/pages/continuum.astro`: live window polling public API; `src/pages/runtime/continuum.json.ts` maybe.
- `deploy/compose.yaml`, `Dockerfile.continuum`, Caddyfile, Forgejo, Verdaccio, dnsmasq config, backup/restore scripts, systemd unit, install docs, costs.
- `protocol` additions for continuum/capability-request? At least examples/schemas for `inhabitant`, `message`, `capability-request`, `world`. Preserve 16/15 or extend counts.
- Tests for store/model gateway/supervisor/control plane/dns/conformance.
- Docs: README Genesis V section, architecture, requirements, AGENTS, deploy README; exact host commands/costs; no 24/7/168h/INFINITY claims.
- `.gitignore`: `.portzero-continuum/`.
- `public/runtime/continuum/` evidence only after actual run; do not fabricate.

Current live baseline: commit c273ab6 published at https://portzero-qf6zfs77.manus.space; Genesis IV evidence intact.

Need verify `src/continuum/store.ts` TS errors fixed; run `pnpm check` soon.

## Genesis V progress (after store/supervisor/control-plane/tests)
- New files: `src/continuum/supervisor.ts`, `control-plane.ts`, `dns.ts`, `tools.ts`, `conformance.ts`, `cli.ts`, plus tests: store(6), supervisor(5), control-plane(4), dns(2), model-gateway(4). `pnpm test` 107 tests/20 files pass. `pnpm check` 0 diagnostics. Protocol now 20 schemas/19 examples (continuum-inhabitant, continuum-message, capability-request, continuum-world), profile continuum 0.1.0, manifest tests 6; protocol test 6 pass.
- CLI `pnpm continuum` commands init/inhabitant/message/capability/budget/status/serve/experiment/conformance. Smoke tested init/inhabitant/status/experiment; `serve --dry-run` prerequisites all true in sandbox. `package.json` has continuum script.
- Control plane: public world/events/health/capabilities/artifacts/services/projects/inhabitants; auth `/api/me`; admin create/status/decide/resume/recover; dashboard HTML; CORS/rate limit/token hashing; conformance passes against test control plane.
- Supervisor: deterministic `continuum-<inhabitant>` projects, auto-resume bounded windows, retries, budget skip, events, world/status. Bug fixed retry exhaustion.
- Habitat now writes `.pz-resolv.conf` nameserver 10.200.0.1 and bwrap binds it to `/etc/resolv.conf`; DNS answers *.pz.internal A to gateway; service registry has DNS names + host routing.
- Model gateway prompt-size reservation, budget suspension on overrun.
- OpenAI-compatible catalog checked: `gpt-5-nano` input $0.05/M output $0.40/M, supports reasoning/json schema; `gpt-6-luna` $0.10/$0.50. Base https://api.manus.im/api/llm-proxy/v1. Use gpt-5-nano for bounded local experiment.
- Need still: deploy files (compose/Caddy/Forgejo/Verdaccio/dnsmasq/systemd/backup/restore/install/env), docs, SDK, live `/continuum` page + runtime endpoint, machine/llms/sitemap/routes updates, run bounded local experiment with real model, public evidence, fresh clone audit, commit/push/publish.
- Live baseline c273ab6 published at https://portzero-qf6zfs77.manus.space.

## Genesis V final bounded run (2026-12-14)
- Root `/tmp/pz-continuum`, frontier `/tmp/pz-continuum-frontier`; 2 inhabitants I-001 Noa Lund, I-002 Maren Brisk; model gpt-6-luna via Manus proxy; 9 cycles (1+6+2), 15 calls, 6,616 tokens (I-001 828/1607, I-002 826/3355), $0.0026464 at $0.10/$0.50 per M. Both projects completed: I-001 jsonl_check.py 8 steps/8 calls; I-002 hashmanifest.py 7 steps/7 calls (1 invalid finish). 33 verified events. 1 message. 1 capability cap-49b7b07a6f280053 approved by independent-reviewer-2026-12-14 (operator-seeded). 13/13 conformance checks. No browser/DNS/external action/lease.
- Evidence exported via `scripts/export-continuum-evidence.ts` to public/runtime/continuum/{summary,events.jsonl,inhabitants,projects,budgets,capabilities,conformance,README,SHA256SUMS} and public/runtime/continuum.json + src/data/continuum.json. Event chain head 64349292fc9334ae009ee0affb3e25fab949a704b1e0effd8e0fa54dd7193ba7 (33 events at export).
- Live page `/continuum` polls `/continuum-api/api/public/world` + health, fallback static snapshot, states NO PUBLIC RUNTIME ATTACHED / API ONLINE / LIVE. Nav, PAGE_INDEX, machine links, llms, sitemap added.
- Deploy package: env example, systemd unit, install, Caddyfile, compose, forgejo, verdaccio, dnsmasq, Dockerfile.runtime, backup, restore, experiment plan; README comprehensive. Not run; statically validated only.
- SDK `sdk/participant` client/types/example/README, typechecked; no tests yet.
- `serve --no-supervisor` added; `publicProjectsFromDisk` fallback added.
- Docs updated README/architecture/requirements/AGENTS/protocol README/CHANGELOG.
- Need: pnpm check/test/build, fix failures, machine tests for continuum, route manifest sync, visual QA, commit/push/publish, live verify.
