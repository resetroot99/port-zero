<!--
Archival working notes preserved from the ignored local runtime directory.
These are research and implementation-history notes, not current status.
They may contain superseded test counts, local network-namespace addresses,
and unfinished observations. Do not treat them as a release record.
The current authoritative status is CODEX_MASTER_HANDOFF.md.
-->

# Genesis VI — INFINITY integration notes (2026-12-14)

Source: `/home/ubuntu/upload/INFINITY_Living_Reality.zip`, extracted to `/tmp/infinity/INFINITY_Living_Reality`. The pack is documentation only: `README.md` explicitly says it does not include or audit the original game source. Files: CODEX_START.md, AGENTS.md, MASTER_PLAN.md, specs/ACCEPTANCE.md, specs/intent.schema.json, reference/NEXT_FIVE_MILESTONES.md.

## Authority split (from user's activation directive)
- Manus owns the intelligence runtime and computational habitats (Port Zero Continuum).
- Codex owns the universe engine, human experience, and independent protocol implementation (INFINITY).
- Each system preserves authoritative ownership of its own state. Shared authenticated SRP bridge; no shared database.
- Preserve Genesis I–V evidence and INFINITY functionality.
- Do not report continuous operation until measured. Request approval before purchasing infrastructure.

## INFINITY MASTER_PLAN key contracts
- Five domains: REALITY (authoritative entities/time/physics/economy/causal history), INTELLIGENCE (persistent minds), COMPUTATION (sandboxes/artifacts), CONSTITUTION (identity/capabilities/policy/consent/budgets/audit), PRESENCE (clients/multiplayer/conversation/adapters).
- Start modular monolith + isolated execution workers. Strict flow: clients submit intents; policy/simulation validate; committed events update projections; agents observe scoped projections and propose intents. Workers return attributable artifacts, never mutate canonical state.
- Suggested endpoints (proposed, not existing): POST /intents/preview, POST /intents/commit, GET /worlds/{address}, GET /events/{id}, GET /agents/{id}/observations, POST /experiments, GET /artifacts/{hash}, POST /capabilities/request.
- Intent schema requires action, target, arguments, expectedRevision >=0, idempotencyKey >=16 chars.
- Event includes canonical ID, tick, actor, parent IDs, rule version, validated delta, artifact refs.
- Separate world clock, wall clock, experiment clock. Stale async results revalidated.
- PostgreSQL reasonable authoritative store; WebSockets projections; durable job queue; object storage. Model providers behind common adapter. Not mandatory; no original code supplied.
- Hard quotas before continuous operation; budget breach pauses optional work; backups, restore drills, kill switches.

## User's target VPS
- 6–8 vCPU, 12–24 GB RAM, two persistent inhabitants, $10–$15/month inference budget, automated off-site backups, controlled browser/internet, continuous scheduling, live interaction through INFINITY, private operator dashboard with resource controls and emergency suspension.
- Target $25–$50/month total, subject to compatibility and actual inference costs. Request approval before purchase.

## Verified pricing snapshots (2026-12-14)
- OVHcloud US VPS 2027: VPS-3 starts at $12.32/month, 6 vCores, 12 GB RAM, 100 GB NVMe, daily backup of the previous 24 hours, unlimited traffic, 2 Gbps public bandwidth. VPS-4 starts at $23.37/month, 8 vCores, 24 GB RAM, 200 GB NVMe. Source: https://us.ovhcloud.com/vps/
- Backblaze B2: $6.95/TB/month ($0.00695/GB-month), first 10 GB free, egress free up to 3x stored data. Source: https://www.backblaze.com/cloud-storage/pricing (search result; verify at order time).
- Planning: VPS-3 $12.32 + $10–15 inference + <$2 B2 + ~$1 domain = ~$24–31/month, inside the $25–50 target. VPS-4 upgrade ~$23.37 + $10–15 + <$2 + ~$1 = ~$35–42/month.

## Acceptance milestone (GENESIS VI — FIRST CONTACT)
Human enters INFINITY, communicates with a genuine Port Zero inhabitant, leaves, returns later, discovers independently completed work during absence. Must be measured; no fake live claim.

## Current state
- Port Zero public portal online, Genesis I–V evidence preserved.
- Continuum runtime implemented/tested, bounded run only; no 24/7 host.
- INFINITY original source absent; cannot claim its backend is integrated.
- No infrastructure purchase or provisioning authorization yet.

## Engineering decision
Build a two-service deployment package with a strict SRP bridge boundary, not a merged database or a fake INFINITY replacement:
- Port Zero Continuum: own state, inhabitants, habitats, scheduling, budgets, capability requests.
- INFINITY: own universe state, intents/events, human sessions, independent implementation.
- Bridge: authenticated, idempotent, revision-aware message/event exchange and first-contact acceptance test.
- Preflight must verify host compatibility, isolation, networking, storage, browser, recovery, and INFINITY endpoint compatibility before inhabitants activate.

## Genesis VI audit fixes (2026-12-14)

- Caddy catch-all ordering fixed: `/api/srp/*`, `/srp/*`, `/operator`, `/continuum-api/*`, `/api/*` now precede the static `handle`. The old static catch-all shadowed live routes. Verified adapted route order with Caddy 2.6.2 and 2.11.9.
- Ubuntu 24.04 ships Caddy 2.6.2. `basic_auth` is unrecognized; use `basicauth` (accepted by 2.6.2 and newer as a deprecated alias). Caddyfile validates with both 2.6.2 and 2.11.9. `encode zstd gzip` is supported by 2.6.2.
- Installer creates `/var/log/caddy` (750), chowns it to `caddy`, validates Caddy, chowns validation-created log files, and reloads Caddy if the apt package auto-started it.
- Preflight reads `/etc/portzero/genesis-vi.env` for domain/INFINITY URL, accepts `/health` or `/healthz`, warns rather than fails on optional model/provider placeholders, and requires separate 32+ char admin and SRP tokens.
- Preflight now performs a real isolated backup→restore drill and verifies a marker file.
- Bridge rejects non-loopback bind/upstream and validates key id, port, body limit, clock skew, timeout, and rate bounds. Loopback upstream is mandatory.
- Human-message `seenHumanMessages` markers are committed only after a successful model call; failed first model steps re-inject on resume.
- Completed projects no longer stop permanently. `FrontierAgent.resumeProject` accepts completed projects, resets the bounded budget window, clears summary, and adds a new-objective prompt. `ContinuumSupervisor` reopens after `continuationCooldownMs` (default 30 min; systemd `--continuation-cooldown-ms 1800000`) and records `project.continued`.
- Backup unit uses `ProtectHome=read-only` and `RESTIC_CACHE_DIR=/var/lib/portzero/restic-cache` for off-site hooks.
- Tests now 143 (24 files), including bridge loopback guard, supervisor continuation, real agent completed-project resume, and human-message failure retry.
