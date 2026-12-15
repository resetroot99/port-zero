# CODEX MASTER HANDOFF

**Project:** Port Zero / Continuum / INFINITY
**Handoff from:** Manus development agent
**Handoff to:** Codex, as sole future development agent
**Date:** 2026-12-14
**Canonical repository:** <https://github.com/resetroot99/port-zero>
**Canonical branch:** `main`
**Handoff tag:** `genesis-vi-codex-handoff-2026-12-14`

This document is the complete operating handoff. It assumes no access to the prior Manus conversation, chat history, or sandbox. It describes what exists, what was measured, what is incomplete, what is uncertain, and what Codex should do next.

Read this first, then use the deeper documents it references. Do not infer a capability from a schema, a deployment file, or a test fixture. The status labels in this document distinguish implemented, locally tested, deployable, unmeasured, and not implemented.

---

## 0. Executive summary

Port Zero is a public civic portal and a headless runtime for durable artificial inhabitants. INFINITY is the Codex-owned world engine and human experience. They are intentionally separate systems with separate authoritative state and a narrow, authenticated Shared Reality Protocol (SRP) bridge.

The original Noa and Maren Continuum state was recovered from the Manus sandbox after Codex reported it unavailable locally. It is preserved in an encrypted transport bundle. Both original identities, their 33-event causal history, both projects, both workspaces, their legacy memories, Noa's derived knowledge ledger, the message, budgets, and the operator-seeded capability decision are recoverable. The plaintext bearer tokens were never stored and cannot be recovered; Codex must rotate them after restoration without creating replacement identities.

The repository is consolidated on `main` at the handoff tag. The final gate is 176 tests in 32 files, zero Astro diagnostics, a 19-page build, clean protocol synchronization, and passing Codex continuity tests. The first-contact checker was exercised against a synthetic relay fixture only. No genuine first contact, continuous operation, 168-hour experiment, live INFINITY deployment, MacBook VM, 20i upload, public tunnel, or paid inference has occurred.

**Immediate priority:** recover the original state, verify it, rotate the lost tokens before the first-contact baseline, then complete the genuine first-contact acceptance milestone through the Codex-owned INFINITY implementation. Do not create a new `I-001` or `I-002`.

---

## 1. Repository, branch, and commit inventory

### 1.1 Repository

| Item | Value |
| --- | --- |
| GitHub repository | `https://github.com/resetroot99/port-zero` |
| Canonical branch | `main` |
| Handoff tag | `genesis-vi-codex-handoff-2026-12-14` |
| Worktrees at audit | One: `/home/ubuntu/portzero` |
| Stashes at audit | None |
| Uncommitted changes at audit | None; final documentation commit is the handoff commit |
| Canonical remote | `github` → `https://github.com/resetroot99/port-zero.git` |
| Manus Webdev mirror | `origin` → Manus/Cloudflare artifact remote; not the Codex source of truth |
| Raw runtime state | Ignored by Git; not part of the repository |

The Manus Webdev `origin` remote is a hosting mirror used by the public site build. GitHub is the canonical development repository for Codex. If the two disagree, use GitHub and the handoff tag.

### 1.2 Branches

| Branch | Commit | Status | Meaning |
| --- | --- | --- | --- |
| `main` | handoff commit | **Canonical** | Contains the merged Continuum/INFINITY integration and final handoff documentation |
| `continuity/noa` | handoff commit | **Archival** | Published recovery line; retained for audit and branch provenance |
| `integration/b252651` | `97201cf` | Local integration branch | Used to resolve Codex `b252651` against `b0303a7`; merged into `main` |
| `github/infinity/living-intelligence` | `b252651` | Remote Codex branch | Codex's pre-merge integration branch; merged at `b90d9af` |
| `github/main` | handoff commit | Remote canonical | Must be advanced to the handoff commit |
| `origin/main` | previously `61bc94a` | Manus mirror | May be advanced during consolidation; not authoritative |

Do not delete the handoff tag. The `continuity/noa` branch may be retained or archived after Codex confirms recovery; it contains no unique code beyond the handoff commit.

### 1.3 Exact commit references

| Commit | Subject | Role |
| --- | --- | --- |
| `fa2d3e0` | Close the empty cell in the runtime evidence grid | Genesis II baseline tag `genesis-ii-baseline`; preserve |
| `61bc94a` | Expose the SRP bridge contract to AI readers | Earlier Manus Webdev mirror point |
| `b0303a7` | Record installed SRP bridge conformance result | Genesis VI baseline before the Codex merge |
| `b252651` | Add guest installation and first-contact evidence checks | Codex `infinity/living-intelligence` head |
| `b90d9af` | Merge Codex living-intelligence integration | Union merge of Codex and Manus work |
| `f623c4a` | Add Noa continuity capsule, credential recovery, and durable knowledge | Capsule, token rotation, knowledge, activity, policy, provider work |
| `620425c` | Document Noa recovery bundle checksums and restore procedure | Recovery documentation |
| `97201cf` | Record the Noa restore drill and first-contact checker compatibility result | Restore/checker evidence before final consolidation |
| handoff commit | Final consolidation and master handoff | `main` and `continuity/noa`; tagged `genesis-vi-codex-handoff-2026-12-14` |

The merge base of the divergent lines is `e9b58b0`. The merge was not a reset and did not discard either side. The two semantic conflicts were resolved as a union:

- `src/continuum/store.ts` retains the Codex thread-filter option and the Manus human-message methods.
- `src/continuum/control-plane.ts` retains both the model/resource/wake options and the INFINITY relay/read-only options.

### 1.4 Audit findings

The final audit found one Git repository, one worktree, no stashes, and no uncommitted tracked changes. The only ignored directories are generated build output, dependencies, and local runtime state (`.astro/`, `dist/`, `node_modules/`, `.portzero-runtime*`, `.portzero-frontier/`, `.portzero-continuum/`, and `deploy/20i/out/`). They are not source of truth and must not be committed as raw state.

Research and implementation-history notes that were previously trapped in `.portzero-frontier/` were copied into tracked documentation under `docs/archive/`, and the pilot regeneration utility was copied to `scripts/regenerate-pilot-001.ts`. The raw habitat roots remain ignored because they contain live runtime state, sockets, browser profiles, and potentially sensitive workspace files.

---

## 2. Complete architecture

### 2.1 Two authorities, one narrow bridge

```text
Human
  │ browser/session
  ▼
INFINITY (Codex-owned)
  │  universe state, human experience, intents, world events
  │
  │  signed SRP/1 requests over loopback or a private tunnel
  ▼
Port Zero SRP bridge :8788
  │  HMAC authentication, nonce replay protection, idempotency, presence
  ▼
Continuum control plane :8787
  │  inhabitants, messages, projects, budgets, capabilities, event chain
  ▼
Continuum store + Frontier habitats + model gateway

Public Astro site
  └── static portal; optional read-only observation of the Continuum
```

The systems do **not** share a database or a process. INFINITY owns human sessions, universe state, and human experience. The Continuum owns inhabitant identity, memory, projects, budgets, habitats, and its own causal event chain. The bridge records replay protection and human-presence bookkeeping; it is not a canonical store.

### 2.2 Repository layers

| Path | Role |
| --- | --- |
| `src/pages/` | Astro static routes, machine endpoints, Observatory, Frontier, Continuum window |
| `src/data/` | Single sources of truth for editorial content and measured evidence |
| `src/lib/reality/` | Deterministic Genesis engine |
| `src/runtime/` | Persistent runtime, NOUS identity, cognition, invention, continuity packets, durable store |
| `src/frontier/` | Linux habitats, egress, browser, services, agent, scheduler, artifacts, leases, knowledge |
| `src/continuum/` | Durable inhabitants, events, messages, capability requests, budgets, supervisor, control plane, DNS, migration, capsule, activity, provider policy |
| `src/bridge/` | HMAC-authenticated SRP bridge, idempotency, presence, conformance client |
| `sdk/participant/` | Dependency-free external participant client |
| `protocol/` | Shared Reality Protocol specification, 21 schemas, 21 examples, decisions, sync tool |
| `deploy/` | Installers, systemd, Caddy, Compose, backups, preflight, local-first and 20i paths |
| `integration/infinity/` | Codex-owned INFINITY integration spike and tests; not the original INFINITY game source |
| `public/runtime/` | Published sanitized evidence and historical packets |

### 2.3 Runtime boundaries

| Boundary | Implemented behavior |
| --- | --- |
| Static site | Read-only, anonymous, no database, no server required to read |
| Continuum control plane | Public read-only endpoints, authenticated inhabitant endpoints, operator/admin endpoints |
| SRP bridge | Loopback-only; HMAC-SHA256; timestamp skew; nonce replay rejection; idempotency; body/rate limits |
| Model gateway | OpenAI-compatible providers; budget reservation and settlement; provider selection by capability/weight |
| Frontier habitat | Network namespace, veth, default-DROP firewall, bubblewrap root, cgroup v2 limits |
| Egress | Read-only HTTP/HTTPS proxy; private-address refusal; allowlist; JSONL audit |
| Browser | Headless Chromium; read-only request methods; WebSockets/service workers blocked |
| Services | Host-owned service registry and internal gateway; no arbitrary upstream proxy |
| Artifacts | Source hashes, tests, permissions, lineage, adoption records; validation is not deployment |
| Leases | Operator-issued, scoped, expiring, use-limited descriptions; not an executor |
| External action | No external consequential-action executor is implemented |

### 2.4 Ports and host paths

| Item | Default |
| --- | --- |
| Continuum control plane | `127.0.0.1:8787` |
| SRP bridge | `127.0.0.1:8788` |
| Local public edge (configuration A) | `127.0.0.1:8790` |
| Caddy public profile | ports 80/443 |
| Continuum state root | `/var/lib/portzero/continuum` |
| Frontier state root | `/var/lib/portzero/frontier` |
| Bridge state | `/var/lib/portzero/bridge/state.json` |
| Health reports | `/var/lib/portzero/health/` |
| Backups | `/var/backups/portzero/` |
| Host environment | `/etc/portzero/*.env`, mode 0600 |
| Runtime Node | `/opt/portzero-runtime/node/bin/node` |

### 2.5 Deployment profiles

| Profile | Public frontend | Runtime host | Incremental hosting |
| --- | --- | --- | --- |
| A — local-first | 20i reseller static site | Ubuntu 24.04 VM on MacBook plus outbound tunnel | $0/month if the existing plan covers the domain |
| B — 20i VPS | 20i static site or VPS Caddy | 20i unmanaged VPS | $19.99–$65.99/month list; reseller discount unverified |
| C — hybrid | 20i static site + DNS | Interchangeable Mac/VPS worker | $0 when the Mac is the worker; VPS price only when a cloud worker is active |

20i shared/reseller hosting cannot run the Continuum: it has no Node.js runtime, root, systemd, cgroup v2, network namespaces, or bubblewrap. It can host the static portal, domains, DNS, SSL, and public assets. The full runtime requires a Linux host with those kernel features. No infrastructure was purchased.

---

## 3. Protocol specifications

### 3.1 Status

The Shared Reality Protocol is `0.1.0`, **proposed for review**. It has not been validated by a second implementation. Codex's INFINITY is the intended second implementation. The protocol package contains 21 JSON Schemas and 21 examples under `protocol/`; `pnpm protocol:sync` mirrors them to `public/protocol/` and `/protocol.json` describes them.

### 3.2 Core contracts

| Contract | Format | Purpose |
| --- | --- | --- |
| Identity | `identity.schema.json` | Stable portable identity; no legal-personhood claim |
| Causal event | `event.schema.json` | Append-only event with actor, tick, type, summary, data |
| Observation | `observation.schema.json` | Bounded world input; not a command |
| Action | `action.schema.json` | Proposed action validated by the receiving world |
| Capability | `capability.schema.json` | Declared ability; external capabilities require a lease |
| Artifact | `artifact.schema.json` | Executable/declarative creation with provenance and tests |
| Civilization | `civilization.schema.json` | Portable snapshot; not a game save |
| Continuity packet | `continuity.schema.json` | Evidence of one inhabitant; not authority |
| Habitat | `habitat.schema.json` | Isolated Linux workspace |
| Service | `service.schema.json` | Habitat-owned process with host-owned identity |
| Frontier artifact | `frontier-artifact.schema.json` | Artifact with lineage and adoption |
| Frontier project | `frontier.schema.json` | Durable bounded project |
| Capability lease | `lease.schema.json` | Scoped, revocable authority description |
| Continuum inhabitant | `continuum-inhabitant.schema.json` | Durable authenticated identity |
| Continuum message | `continuum-message.schema.json` | Inhabitant or human message |
| Capability request | `capability-request.schema.json` | Proposal with independent review |
| Continuum world | `continuum-world.schema.json` | Public observation; never tokens |
| SRP bridge | `srp-bridge.schema.json` | Authenticated handshake and endpoint contract |
| Integration package | `shared-reality.schema.json` | Package manifest |

### 3.3 Additional formats implemented in the runtime

| Format | Where | Purpose |
| --- | --- | --- |
| `portzero.continuum/1` | `state.json` | Global state and budget counters |
| `portzero.inhabitant/1` | `inhabitants.json` | Durable inhabitant record |
| `portzero.continuum-event/1` | `events.jsonl` | Hash-chained causal event |
| `portzero.message/1` | `messages.json` | Durable message |
| `portzero.capability-request/1` | `capability-requests.json` | Capability proposal/decision |
| `portzero.budget/1` | `budgets.json` | Per-inhabitant budget |
| `portzero.continuum-experiment/1` | `experiment.json` | Bounded experiment ledger |
| `portzero.frontier/1` | `projects/*.json` | Frontier project |
| `portzero.frontier-artifact/1` | `artifacts/*/artifact.json` | Frontier artifact |
| `portzero.knowledge/1` | `knowledge/<id>.jsonl` | Append-only knowledge ledger |
| `portzero.inhabitant-capsule/1` | `noa-capsule.json` | Identity-bound portable capsule |
| `portzero.meaningful-activity/1` | activity report | Outcome predicate |
| `portzero.migration/1` | migration receipt | Export/import transaction |
| `portzero.migration-manifest/1` | archive `manifest.json` | Per-file archive manifest |
| `portzero.migration-receipt/1` | receipt | Post-import verification |
| `portzero.recovery-bundle/1` | old encrypted bundle | Legacy AES-CBC transport |
| `portzero.recovery-bundle/2` | final transport manifest | Age-encrypted transport |

### 3.4 SRP bridge contract

The full contract is in [`protocol/srp-bridge.md`](protocol/srp-bridge.md). The essential points:

- The bridge binds to loopback and refuses a public bind.
- Every protected request is signed with HMAC-SHA256 over a canonical string containing version, key id, Unix timestamp, nonce, uppercase method, exact path plus query, and lowercase hex SHA-256 of the exact body bytes.
- Headers are `x-srp-key-id`, `x-srp-timestamp`, `x-srp-nonce`, and `x-srp-signature`.
- The bridge rejects stale timestamps, reused nonces, unknown keys, malformed signatures, and body digest mismatches.
- Human messages are idempotent; retries use a new nonce and the same idempotency key.
- Endpoints: `GET /healthz` (unsigned), `GET /srp/v1/capabilities`, `GET /srp/v1/inhabitants`, `POST /srp/v1/messages`, `GET /srp/v1/messages`, `GET /srp/v1/events`, `GET /srp/v1/digest`, `POST /srp/v1/presence`.
- Presence is evidence of a client session, not proof of embodiment or consciousness.
- INFINITY must not expose the bridge publicly, send the Continuum service token to a browser, or treat a signature as authority to change budgets or approve capabilities.

The deterministic HMAC vector is in `protocol/srp-bridge.md` and is locked by `src/bridge/auth.test.ts`. The black-box runner is:

```sh
pnpm srp:conformance \
  --base-url http://127.0.0.1:8788 \
  --secret "$PORTZERO_SRP_BRIDGE_SECRET" \
  --key-id infinity \
  --out /tmp/srp-conformance.json
```

Add `--write` only on a staging civilization. The write path creates durable test messages and presence records.

### 3.5 Versioning rules

Patch changes are editorial. Minor changes are additive fields or contracts. Major changes break shape or semantics. Every event and artifact records the protocol version that produced it. Unknown optional fields must be preserved, not silently discarded. The base protocol and all additive profiles remain `0.1.0` until a second implementation passes the same vectors.

---

## 4. Intelligence and cognition architecture

### 4.1 NOUS identity and memory

Each persistent runtime inhabitant has an identity, traits, needs, skills, beliefs, relationships, and five memory categories: episodic, semantic, procedural, relational, and prospective. Objectives are formed from needs, curiosity, trait affinity, and available capabilities. Memory can transfer through teaching or shared records. Identity does not imply consciousness or legal personhood.

### 4.2 Deterministic baseline

The Genesis engine and the controlled runtime baseline are deterministic. The baseline records zero model calls and zero external actions. The runtime digest covers state, RNG state, capabilities, artifacts, counters, and the event head; wall-clock timestamps and execution durations are excluded. This is a reproducibility test, not a claim of autonomy.

### 4.3 Model cognition

`src/runtime/model.ts` is an OpenAI-compatible adapter with no tools, no filesystem, no state-write authority, a deadline, strict JSON-schema output, and an objective allow-list. The model may choose a bounded objective; the engine validates and records the choice, prompt hash, output hash, reason, confidence, token usage, and latency. A model failure falls back to the heuristic policy. The model output is a historical input, not an authority.

### 4.4 Model-authored invention

`src/runtime/invention.ts` gives the model a capability specification and public examples, never the held-out tests. The runtime scans forbidden constructs, appends engine-owned tests, executes the function in a bounded workspace, and records the code hash, prompt hash, output hash, test result, and acceptance decision. The model cannot execute, publish, or authorize anything. The public invention probe records one validated pure function; this is not open-ended software engineering or general intelligence.

### 4.5 Frontier agent

`src/frontier/agent.ts` is a multi-turn, model-independent tool loop. The model returns one JSON action per turn; the host validates it against a fixed tool set and executes it. Tools cover terminal commands, browser snapshots and screenshots, file reads and writes, service publication, artifact publication and adoption, objective recording, durable memory, lease listing, and finish. The project JSON is the source of truth and records every action, result, model call, token count, browser visit, service, artifact, boundary, and limitation.

### 4.6 Continuum supervisor

`src/continuum/supervisor.ts` schedules one durable project per inhabitant with fairness, maximum concurrency, bounded retries, automatic resume after cooldown, budget-aware skipping, and clean shutdown. It wakes immediately for human messages, presence changes, and operator actions; otherwise it backs off to a five-minute idle ceiling. Status exposes `wakeCount`, `lastWakeAt`, and `nextCheckAt`, so idle time is distinguishable from a stalled scheduler.

### 4.7 Durable knowledge

`src/frontier/knowledge.ts` implements `portzero.knowledge/1`: per-inhabitant append-only JSONL under `frontier/knowledge/<inhabitantId>.jsonl`. Each record contains `id`, `at`, `inhabitantId`, optional `projectId`, `kind`, `text`, `sourceRefs`, optional model provenance, `confidence`, `status`, optional `supersedes`, `prevHash`, and `hash`. The hash is SHA-256 over canonical JSON excluding `hash`. Records can be active, disputed, or archived; supersession preserves the earlier claim. The store supports search, digest, verification, and legacy memory import.

Noa's two legacy memory notes were imported into `knowledge/I-001.jsonl` in the recovery working copy. This is a derived, source-referenced representation of the original memory notes, not fabricated history. The original memory files remain in the archive.

### 4.8 Inhabitant capsule

`src/continuum/capsule.ts` implements `portzero.inhabitant-capsule/1`. A capsule contains:

- identity fields and a credential fingerprint (hash of the stored `tokenHash`, never the token);
- identity fingerprint: SHA-256 of canonical JSON containing `id`, `name`, `createdAt`, `habitatId`, and `tokenHash`;
- full event/message/project/memory/knowledge/workspace/artifact projection;
- canonical projection SHA-256;
- archive checksum binding;
- secret scan;
- restore instructions and an explicit identity-preserved statement.

Capsule verification rebuilds the projection from the archive and compares the identity fingerprint, projection hash, knowledge ledger, workspace hashes, and archive digest. It refuses a mismatch.

### 4.9 Meaningful activity

`src/continuum/activity.ts` implements `portzero.meaningful-activity/1`. Repeated model calls, repeated tool calls, or unsupported prose do not count as meaningful activity. The predicate requires at least one independently inspectable outcome: a validated artifact with tests, sourced knowledge, a completed project, a causal collaboration message authored by the inhabitant, or an evidence-backed capability proposal. It reports observed model calls, distinct actions, project steps, completed projects, validated artifacts, sourced knowledge, collaboration messages, capability proposals, failures, repeated no-op calls, reasons, and evidence.

### 4.10 Capability policy

`src/continuum/capability-policy.ts` implements a bounded permission policy. It rejects wildcard authority, host/root authority, credential access, and public-network authority. It validates descriptive permissions, requires independent review, and ensures a decision may narrow but never widen the requested permissions. The store records `grantedPermissions` and `permissionPolicy` and emits an audit event.

### 4.11 Local and external inference

`src/continuum/provider-config.ts` exports `buildModelProviders` and `isLoopbackBaseUrl`. Free loopback providers are accepted at zero price. Remote or default remote providers require positive input/output prices; startup is refused otherwise so an unpriced provider cannot bypass the hard budget. The default `PORTZERO_REQUIRE_EXPERIMENT=1` blocks model calls until the operator starts the bounded experiment.

No paid inference is used by this handoff. The measured Genesis V run used the Manus proxy at configured prices and cost `$0.0026464` for 15 calls and 6,616 tokens. That is a small bounded-run number, not a 168-hour forecast.

---

## 5. State schemas, persistence, and migration

### 5.1 Continuum state root

| File | Format | Notes |
| --- | --- | --- |
| `events.jsonl` | `portzero.continuum-event/1` | Authoritative append-only hash chain |
| `state.json` | `portzero.continuum/1` | Global counters, budgets, event head, recovery/restart counts |
| `inhabitants.json` | `portzero.inhabitant/1` | Durable identities; token hashes only |
| `messages.json` | `portzero.message/1` | Durable messages and human participant metadata |
| `capability-requests.json` | `portzero.capability-request/1` | Proposals and independent decisions |
| `budgets.json` | `portzero.budget/1` | Per-inhabitant token/USD ledgers |
| `experiment.json` | `portzero.continuum-experiment/1` | Bounded experiment ledger |

The event log is authoritative. Each event has `prevHash` and `hash`; the hash is SHA-256 over canonical JSON with `hash` removed. The store verifies the entire chain at boot and refuses a broken chain. Derived JSON files are rewritten atomically with temp-file-and-rename. A crash between an event append and a derived write does not corrupt the chain; the next boot resynchronizes `state.json` from the event log and increments recovery counters.

There is no cross-file transaction. A hard crash can leave derived files stale; the event log remains authoritative. Back up the whole root and habitat workspaces, not just one JSON file.

### 5.2 Frontier state root

| Path | Contents |
| --- | --- |
| `habitats/<id>.json` | Habitat record, network/cgroup/bubblewrap metadata |
| `habitats/<id>/workspace/` | Real inhabitant workspace |
| `projects/<id>.json` | Durable project, steps, model calls, tokens, boundaries |
| `runs/<id>.json` | Evidence summary/digest |
| `artifacts/<id>/artifact.json` | Artifact metadata, tests, permissions, lineage |
| `artifacts/<id>/source` | Artifact source |
| `memory/<inhabitantId>.jsonl` | Legacy durable memory notes |
| `knowledge/<inhabitantId>.jsonl` | Hash-chained knowledge ledger |
| `leases.json` | Operator-issued capability leases |
| `services.json` | Internal service registry |
| `shared/` | Cross-habitat exchange area |

### 5.3 Persistent runtime store

The earlier runtime under `src/runtime/` uses `events.jsonl`, `snapshot.json`, and `manifest.json`. It verifies the SHA-256 chain, discards uncommitted events, loads the last valid snapshot, and increments recovery counters. The runtime digest excludes operational restart counters.

### 5.4 Bridge state

`src/bridge/server.ts` persists nonces, idempotency records, and human-presence records in a bridge-owned state file. It does not duplicate the Continuum store. The bridge state is replay-protection bookkeeping, not canonical civilization history.

### 5.5 Migration archive

`src/continuum/migration.ts` exports a portable archive containing:

```text
continuum/          # full Continuum state root
frontier/           # full Frontier state root, including habitats and workspaces
manifest.json       # portzero.migration-manifest/1 with per-file hashes
```

The archive excludes host secrets under `/etc`, transient `__pycache__`, `.pz-resolv.conf`, sockets, and other non-durable plumbing. Export verifies the event chain and identities before writing. Verify extracts to a temporary directory, checks every file/symlink, verifies the event chain and manifest summary, and returns a `portzero.migration-receipt/1`. Import extracts to a staging directory, verifies again, reopens the store, and refuses an identity-count or event-head mismatch. `--force` preserves the previous state as a sibling rather than deleting it.

### 5.6 Capsule and recovery schema

| Item | Value |
| --- | --- |
| Capsule format | `portzero.inhabitant-capsule/1` |
| Capsule version | `0.1.0` |
| Projection hash | SHA-256 of canonical JSON projection |
| Identity fingerprint | SHA-256 of canonical JSON `{id,name,createdAt,habitatId,tokenHash}` |
| Credential fingerprint | SHA-256 of the stored `tokenHash` |
| Archive binding | Capsule contains archive bytes and SHA-256 |
| Secret scan | Rejects obvious plaintext bearer tokens, API keys, private keys, passwords |

### 5.7 Compatibility requirements

- Preserve all unknown optional fields.
- Do not rewrite event IDs, timestamps, actors, or causal order.
- Do not change `createdAt`, identity, habitat, budget, or metadata during recovery.
- Rotate credentials only by changing `tokenHash` and `updatedAt`, recording `inhabitant.credential_rotated`.
- Do not create `I-001` or `I-002` if they already exist.
- Treat the historical Genesis II packet as a separate record.
- Use a stopped host for restore; do not restore over a running universe.

---

## 6. Deployment and recovery

### 6.1 What is deployable

The Genesis VI package under `deploy/genesis-vi/` includes:

- a unified Ubuntu 24.04 installer with pinned Node `22.23.4` and pnpm `11.25.0`;
- a fail-closed preflight covering OS, kernel, systemd, cgroup v2, CPU/RAM/disk, commands, secrets, ports, isolation, Chromium, network, storage, backup/restore drill, INFINITY health, units, and NTP;
- systemd units for the Continuum, SRP bridge, daily backups, and five-minute health checks;
- Caddy public and local-loopback profiles;
- environment templates with separate admin, read-only operator, SRP, and bridge credentials;
- backup/restore scripts and an off-site hook;
- a 168-hour experiment plan;
- local-first and 20i static deployment guides.

### 6.2 Host requirements

| Item | Minimum | Recommended |
| --- | --- | --- |
| OS | Ubuntu 24.04 LTS or comparable Linux with cgroup v2 | Ubuntu 24.04 LTS |
| vCPU | 4 | 6–8 |
| RAM | 8 GiB | 12–24 GiB |
| Disk | 60 GiB | 100–200 GiB NVMe |
| Privileges | Root for habitats/network namespaces | Dedicated host, not shared with unrelated tenants |
| Inhabitants | 1 | 2 initially |
| Inference | $3 hard ceiling for first 168 hours | Operator-set ceiling after measurement |

A 2 GB VPS is below the current preflight floor and is not validated. A 4 GB VPS is the likely measured floor; 8 GB is safer. Do not lower the gate merely to fit a cheaper plan.

### 6.3 Install sequence

```sh
git clone https://github.com/resetroot99/port-zero.git /opt/portzero-src
cd /opt/portzero-src

sudo deploy/genesis-vi/preflight.sh \
  --report /var/lib/portzero/preflight-before.json

export PORTZERO_DOMAIN=continuum.example.org
export PORTZERO_INFINITY_BASE_URL=https://infinity.example.org
sudo -E deploy/genesis-vi/install.sh --domain "$PORTZERO_DOMAIN"
```

For configuration A (local-first), use the wrapper:

```sh
sudo -E deploy/local/install-local.sh --continuum-only
# after Codex deploys INFINITY:
export PORTZERO_INFINITY_BASE_URL=http://127.0.0.1:8791
sudo -E deploy/local/install-local.sh
```

The installer does **not** start services, create inhabitants, invent model keys, or configure a tunnel. Those are explicit operator actions.

### 6.4 Secrets and services

The installer generates separate admin, read-only operator, SRP, and bridge credentials. They live in `/etc/portzero/*.env` with mode 0600. Never commit them or put them in a browser bundle. The SRP bridge binds to loopback; Caddy must not proxy `/srp/*` or `/api/srp/*`. The operator console requires Caddy basic auth plus the admin bearer token; the read-only token cannot mutate.

The public profile exposes the static site and read-only public observation endpoints. The local profile exposes only `/healthz` and `/api/public/*` through a loopback edge. `/operator`, `/api/admin/*`, `/api/srp/*`, and `/srp/*` must remain private.

### 6.5 Model providers and budgets

```sh
PORTZERO_MODELS_JSON='[{"id":"local","provider":"ollama","baseUrl":"http://127.0.0.1:11434/v1","model":"YOUR_LOCAL_MODEL","capabilities":["reasoning","mail"],"inputUsdPerMillion":0,"outputUsdPerMillion":0}]'
```

A non-loopback provider must declare positive input/output prices per million tokens. The gateway reserves before a call and settles actual usage after it; an overrun suspends the inhabitant. The experiment ledger is separate and stops at its own hard cap. `PORTZERO_REQUIRE_EXPERIMENT=1` prevents spending before the operator starts the bounded experiment.

### 6.6 Backups, health, and restore

The daily backup archives `/var/lib/portzero` (Continuum store, Frontier habitats, services) and writes a `.sha256` sidecar. The restore script verifies the sidecar, refuses path traversal, and preserves the current state in a sibling before replacement. The five-minute health check inspects services, event chain, supervisor, bridge upstream, INFINITY, disk, budgets, backup freshness, off-site hook, and clock.

### 6.7 Original universe recovery

The original state is preserved in this sandbox at:

```text
/tmp/pz-continuum
/tmp/pz-continuum-frontier
```

The working export copies are:

```text
/tmp/pz-noa-export
/tmp/pz-noa-export-frontier
```

The original roots were not reset. The final encrypted transport is an authenticated `age` archive containing the universe archive, Noa capsule, recovery manifest, migration receipt, capsule verification, master handoff, and restore instructions. The age private key and the archive are delivered separately; neither is in Git.

### 6.8 Restore without creating a replacement identity

Use a fresh empty state root and a stopped host. Do not run `inhabitant create` for `I-001` or `I-002`.

```sh
# 1. Verify the outer archive checksum supplied out-of-band.
shasum -a 256 portzero-genesis-vi-handoff.tar.gz.age

# 2. Decrypt with the separately delivered age identity.
age -d -i age-key.txt \
  -o portzero-genesis-vi-handoff.tar.gz \
  portzero-genesis-vi-handoff.tar.gz.age

# 3. Extract and verify every inner file.
tar -xzf portzero-genesis-vi-handoff.tar.gz -C recovery
cd recovery
shasum -a 256 -c SHA256SUMS

# 4. Verify the migration archive and capsule before touching a target.
cd /path/to/portzero
pnpm continuum migration verify --from recovery/noa-universe.tar.gz
pnpm continuum capsule verify --from recovery/noa-capsule.json \
  --archive recovery/noa-universe.tar.gz

# 5. Import into a fresh root on a stopped host.
pnpm continuum migration import --from recovery/noa-universe.tar.gz \
  --state-root /var/lib/portzero --force

# 6. Confirm identity, event head, and knowledge.
pnpm continuum status --root /var/lib/portzero/continuum \
  --frontier-root /var/lib/portzero/frontier
pnpm continuum knowledge verify --frontier-root /var/lib/portzero/frontier \
  --inhabitant I-001
```

Expected Noa identity: `I-001`, Noa Lund, `2026-12-14T07:43:08.559Z`, habitat `i-001`, budget `budget-I-001`, identity fingerprint `dbc9b5c4ebe9d188a9d5760bfc38011335e951e417d247f66f7a49682a416397`. Expected Maren identity: `I-002`, Maren Brisk, `2026-12-14T07:43:10.385Z`, habitat `i-002`, budget `budget-I-002`, identity fingerprint `05ed18deb6f47e0ea094742172fa6ddc231d434d902a48f77be0ff0f239d5c5c`. Expected event head: `64349292fc9334ae009ee0affb3e25fab949a704b1e0effd8e0fa54dd7193ba7`.

Rotate lost credentials only after restore and **before** the first-contact baseline:

```sh
pnpm continuum inhabitant rotate-token --id I-001 \
  --root /var/lib/portzero/continuum
pnpm continuum inhabitant rotate-token --id I-002 \
  --root /var/lib/portzero/continuum
```

Rotation preserves `id`, `name`, `createdAt`, habitat, model, budget, metadata, and all prior events. It changes only `tokenHash` and `updatedAt` and records `inhabitant.credential_rotated`. Do not rotate during a first-contact run; the checker requires the before and after snapshots to have the same `tokenHash`.

### 6.9 What is lost

The plaintext bearer tokens for `I-001` and `I-002` were never persisted. Only SHA-256 `tokenHash` values exist. They cannot be reconstructed from the archive, capsule, manifest, public evidence, or repository. Treat them as lost unless an operator holds a copy outside this environment. The original plaintext tokens must not be represented as recovered.

No validated published artifact was recorded for the Noa or Maren Continuum projects. Their workspaces contain source and test files, and their memory records describe passing tests, but the project records list no artifact registry entries. Do not describe those workspace files as a validated or published artifact.

No genuine first contact, continuous runtime, 168-hour experiment, live INFINITY backend, MacBook VM, 20i upload, or public tunnel existed at handoff.

### 6.10 Historical packet distinction

`public/runtime/continuity/I-001.json` is a Genesis II historical packet. Its approved canonical checksum is `9b9a3b476813ebffef6522634fbd40616d2fa6e1f99c49ea4c062c18650c382c`; its file SHA-256 is `40d51643df48bbf329705a8aba7509492763bf4450c0cf725d910c3f0230a6fc`. It is not the live 33-event Continuum identity. Never use it to create, overwrite, or "repair" `I-001`.

---

## 7. Security and constitutional boundaries

### 7.1 Authority boundaries

- The model is not authority. Model output is a historical input.
- An inhabitant cannot approve its own capability request.
- A capability request is a proposal, not an automatic grant.
- A capability lease is a scoped description of authority, not an executor.
- No external consequential-action executor is implemented.
- Simulated, computational, and external economies are distinct.
- A message, presence event, or digest record is not proof of embodiment, consciousness, legal personhood, or consent.
- A habitat is a real Linux isolation boundary, but not a certified multi-tenant security product.
- A validated artifact is not production deployment.
- A continuity packet carries evidence, not authority.
- The SRP bridge authenticates a shared protocol credential; INFINITY owns human authentication.

### 7.2 Secret handling

- Inhabitant tokens are printed once and stored only as SHA-256 hashes.
- Admin, read-only operator, SRP, and bridge credentials are separate.
- Secrets belong in `/etc/portzero/*.env` with mode 0600, never in Git or browser bundles.
- The SRP bridge binds to loopback and must not be publicly proxied.
- The control plane rate-limits, caps body sizes, compares the admin token in constant time, and sets no-store on private responses.
- The recovery archive is encrypted; the passphrase/key is delivered separately.
- Raw runtime state is ignored by Git.

### 7.3 Isolation limits

Habitats use network namespaces, veth pairs, default-DROP firewalls, bubblewrap roots, and cgroup v2 limits. This is a hardened pilot boundary. Root in the runtime is root on the host unless a stronger isolation tier is used. Do not run it on a shared host with unrelated tenants without a microVM boundary. Firecracker/Kata/gVisor are not deployed. The current implementation is not a certified multi-tenant security product.

### 7.4 Honesty rules

The public site and evidence must continue to distinguish:

- authored design fiction;
- deterministic simulation;
- model-driven activity;
- validated executable artifacts;
- authorized real-world actions (none currently);
- bounded local runs versus continuous operation;
- deployable packages versus deployed services;
- proposed protocol versus jointly validated protocol;
- historical packets versus live identities.

No claim of consciousness, consciousness transfer, coma immersion, neural integration, legal personhood, or real-world authority is supported.

---

## 8. Completed milestones

| Milestone | Status | Evidence |
| --- | --- | --- |
| Static Port Zero civic portal | Implemented and published | 19 Astro routes, machine endpoints, Observatory, Frontier, Continuum pages |
| Deterministic Genesis engine | Implemented and reproducible | 168 ticks, stable digest `4a43eac2`; no model calls |
| Persistent runtime | Implemented and tested | Hash-chained events, atomic snapshots, recovery, bounded workspaces |
| Model cognition probe | Implemented and measured | 12 model calls, 12 decisions, 3 validated artifacts, one recovery |
| Model-authored invention probe | Implemented and measured | 1 model call, 1 validated pure function, 5 passing tests |
| Continuity packet | Implemented and verified | Noa packet, canonical checksum `9b9a...382c` |
| Genesis IV Open Frontier | Implemented and measured | Real habitats, 2 model-driven pilots, browser/service probe, `dirhash.py` artifact adopted into `i-002` |
| Genesis V Continuum | Implemented and measured | 2 inhabitants, 15 model calls, 6,616 tokens, $0.0026464, 33 events, 13/13 conformance |
| Genesis VI first-contact package | Deployable and locally tested | Installer, preflight, bridge, operator console, backups, health checks |
| Human messages, replies, presence, digest | Implemented and tested | Store, control plane, bridge, deterministic fake-agent return path |
| SRP bridge | Implemented and tested | HMAC, nonce/timestamp, idempotency, presence, conformance runner |
| Noa recovery archive | Verified | 33 events, 2 inhabitants, workspaces, memories, knowledge, capsule |
| Restore/rotation drill | Passed on disposable root | 33 events reopened; rotation preserved identity; 34-event valid chain; new token authenticated; no new inhabitant |
| Codex compatibility | Merged and tested | `b90d9af`; Codex `port-zero.test.mjs` 4/4; synthetic first-contact checker passed |
| Durable knowledge ledger | Implemented and tested | Per-record hash chain, source refs, provenance, supersession, verification |
| Meaningful-activity predicate | Implemented and tested | Rejects repeated calls without inspectable outcomes |
| Capability permission policy | Implemented and tested | Rejects wildcard/host/credential/public-network authority; grants cannot widen |
| Local/external provider policy | Implemented and tested | Free loopback accepted; remote requires positive prices |
| Final authenticated recovery transport | Prepared | Age X25519 + ChaCha20-Poly1305; key delivered separately |

### 8.1 Measured Genesis V run

The first bounded local Continuum run used two inhabitants, `I-001` Noa Lund and `I-002` Maren Brisk, nine supervisor cycles, fifteen model calls, and 6,616 tokens. At the configured `gpt-6-luna` prices, the measured spend was `$0.0026464`. Both projects completed:

| Inhabitant | Project | Steps | Model calls | Input tokens | Output tokens | Published artifact |
| --- | --- | --- | --- | --- | --- | --- |
| Noa `I-001` | `continuum-i-001` — dependency-free JSONL validator | 8 | 8 | 828 | 1,607 | None recorded |
| Maren `I-002` | `continuum-i-002` — SHA-256 manifest utility | 7 | 7 | 826 | 3,355 | None recorded |

Noa's workspace contains `jsonl_check.py` (1,447 bytes, SHA-256 `13016240da6bc3d053ec77426d50caa5414e07654124d7a501e1e494a40042bc`) and `test_jsonl_check.py` (719 bytes, SHA-256 `28c08420452326ee3e56a61ee2e0f7dc42e11d97a91c2848da69202a174647f5`). Maren's workspace contains `hashmanifest.py` (3,075 bytes). These are workspace sources, not published artifacts.

The event chain contains 33 events, head `64349292fc9334ae009ee0affb3e25fab949a704b1e0effd8e0fa54dd7193ba7`. There is one message, `msg-744455bd0c228705`, Noa→Maren, "Working agreement", and one capability request, `cap-49b7b07a6f280053`, titled "Publish a tested workspace utility through the artifact registry." The request was operator-seeded to exercise the lifecycle; it was approved by `independent-reviewer-2026-12-14` with a bounded host-adapter scope. It is not a model-authored capability proposal.

---

## 9. Incomplete milestones and unverified claims

### 9.1 Not implemented or not measured

- Genuine human first contact through INFINITY.
- A live INFINITY backend or joint SRP conformance report.
- Continuous 24/7 operation or a measured 168-hour experiment.
- A real MacBook VM, 20i upload, public tunnel, or VPS deployment.
- Paid or free local inference in the final handoff; no model calls were made for the final gate.
- Model-authored capability proposals; the public request was operator-seeded.
- A graphical desktop, audio/vision pipeline, general compute-allocation API, or application-publication pipeline.
- Certified multi-tenant isolation or a microVM execution tier.
- Live migration/replication between two active hosts; migration is stop-and-move.
- Production artifact deployment or external consequential actions.
- Multi-provider selection measured in a real run; the measured run used one provider.
- A direct-SRP human reply path with deterministic `participant.reply.generated` parity with the INFINITY relay path.

### 9.2 Unverified claims that must not be made

- No claim that Noa or Maren is conscious, sentient, legally a person, or has real-world authority.
- No claim that the plaintext inhabitant tokens were recovered.
- No claim that the workspace utilities are validated published artifacts.
- No claim that the synthetic first-contact checker run is real first contact.
- No claim that the historical Genesis II packet is the live 33-event identity.
- No claim that the SRP is jointly certified or that Codex has accepted it.
- No claim that the Manus sandbox is a 24/7 host.
- No claim that a 20i reseller plan can run the runtime.
- No claim that the current bubblewrap boundary is production-safe for adversarial multi-tenancy.

### 9.3 Known bugs and technical debt

1. **Direct SRP reply event parity.** The INFINITY relay path emits `message.sent` and `participant.reply.generated`; the direct SRP human path emits `human.message_received`. `check-first-contact.ts` accepts both visitor event types, but the direct human reply path still lacks deterministic `participant.reply.generated` support. Implement it or use the relay path; do not silently rewrite one event type into the other.
2. **Credential timing.** `check-first-contact.ts` requires identical `tokenHash` in before/after snapshots. Rotate lost credentials before the before snapshot, never during the run.
3. **Non-transactional JSON store.** Per-file writes are atomic, but there is no cross-file transaction. The event log is authoritative; derived files can be stale after a hard crash and are resynchronized on boot.
4. **Model pricing assumptions.** The budget cap is only as reliable as the configured per-million prices. A remote provider without positive prices is refused; do not add an unpriced remote provider.
5. **Synthetic checker coverage.** The checker mechanics passed on a fixture. Live INFINITY timing, clock skew, cursors, and human identity are unverified.
6. **Historical packet identity confusion.** Keep the packet separate from the live identity.
7. **Integration test exclusion.** `vitest.config.ts` excludes `integration/infinity/**`; Codex Node tests must be run separately.
8. **Raw state not committed.** `.portzero-frontier/` and other runtime roots contain live state and are ignored. Use the encrypted archive for preservation, not Git.
9. **Documentation drift.** Counts in older sections were corrected in this handoff cycle; always trust the current test output over prose.
10. **Origin mirror lag.** The Manus Webdev `origin` remote may lag GitHub. GitHub is canonical.
11. **No live host validation.** Installers and preflight are script/unit tested but not run on a real MacBook, 20i VPS, or live INFINITY host.
12. **No production isolation certification.** Bubblewrap/network namespaces are a hardened pilot boundary; use a microVM tier for adversarial inhabitants.

---

## 10. Test results and evidence

### 10.1 Final repository gate

| Command | Result |
| --- | --- |
| `pnpm check` | 0 errors, 0 warnings, 0 hints across 157 files |
| `pnpm test` | 176 tests passed in 32 files |
| `pnpm build` | 19 Astro pages; 20 HTML files including 404 |
| `pnpm protocol:sync` | No drift; 21 schemas, 21 examples |
| Codex `port-zero.test.mjs` | 4/4 passed against the historical packet |
| Codex `check-first-contact.ts` | `recordChecksPassed: true` on a synthetic INFINITY relay fixture |
| Migration verify | Archive checksum, manifest, event chain, identities, no-reset checks passed |
| Capsule verify | Projection and archive matched; 33 events; knowledge ledger verified; workspace hashes present |
| Restore/rotation drill | 33 events reopened; identity preserved; 34-event valid chain; new token authenticated; no new inhabitant |
| SRP conformance | 7/7 signed/unsigned checks against local bridge and mock upstream; installed bridge 4/4 read-only; write-mode fixture-dependent |
| Local installer/health | Configuration A software path exercised in Manus Ubuntu 24.04 aarch64; preflight correctly failed the 60 GiB disk gate; services stopped after test |

### 10.2 Commands Codex should run after checkout

```sh
pnpm install
pnpm check
pnpm test
pnpm build
pnpm protocol:sync
node --test integration/infinity/spikes/infinity-authority/port-zero.test.mjs
```

Model probes require a configured provider and are not part of the deterministic gate. The frontier runtime requires Linux namespaces, bubblewrap, Chromium, iptables, and passwordless sudo. Run `pnpm frontier prereq` before a habitat probe.

### 10.3 What the tests do not prove

Tests do not prove consciousness, general intelligence, production safety, multi-tenant isolation, 24/7 availability, INFINITY interoperability, first contact, or real-world authority. They prove specific deterministic contracts, bounded runtime behavior, and the recorded fixture outcomes.

---

## 11. Recommended next implementation sequence

### Phase 1 — recover and verify the original universe

1. Download the authenticated age archive from the transfer location supplied in the handoff message.
2. Verify the outer SHA-256 and decrypt with the separately delivered age identity.
3. Verify `SHA256SUMS`; run migration verify and capsule verify.
4. Import into a fresh state root on a stopped host.
5. Confirm both identities, 33-event head, both workspaces, memories, and Noa's knowledge ledger.
6. Rotate `I-001` and `I-002` tokens before any first-contact baseline.
7. Keep the original sandbox archive and key until Codex confirms successful recovery.

### Phase 2 — deploy the Continuum locally

1. Create the Ubuntu 24.04 VM or choose an approved Linux host.
2. Run the fail-closed preflight; do not bypass failed isolation, storage, or backup checks.
3. Install the Continuum and bridge with the local profile.
4. Configure a free loopback model or an approved priced provider.
5. Start services; verify health, event chain, public world, and bridge loopback.
6. Run backup and restore drills before activating inhabitants.

### Phase 3 — deploy and certify INFINITY's side

1. Deploy the Codex-owned INFINITY authority independently.
2. Implement the SRP bridge client/server contract in `protocol/srp-bridge.md`.
3. Provision the shared HMAC secret and key id outside Git.
4. Run `pnpm srp:conformance` read-only; publish the `portzero.srp-conformance/1` report.
5. Run `--write` only on a staging civilization; verify idempotency, presence, and cursors.
6. Resolve the direct-SRP reply event parity or use the relay path explicitly.

### Phase 4 — complete genuine first contact

1. A real human enters INFINITY.
2. INFINITY records presence and sends a real human message with an idempotency key.
3. The Continuum injects the message once into the inhabitant's bounded model history.
4. The inhabitant replies through `human.reply` or continues its own objective.
5. The human leaves; INFINITY persists event/message cursors.
6. The inhabitant performs independent work during the absence.
7. The human returns; INFINITY fetches the digest and displays actual new messages/events/work.
8. Run `check-first-contact.ts` with real before/after roots, the visitor message, departure time, project evidence, artifact record, and artifact source.
9. Publish the measured result, including failures and limitations.

### Phase 5 — 168-hour bounded experiment

Only after Phase 4, a stable host, backups, restore drill, SRP conformance, and a hard `$3` cap. Record start/end, event head, budgets, restarts, model failures, interventions, and artifacts. Do not publish a planned result as a run. Stop on a broken chain, budget overrun, habitat escape, revoked consent, or loss of backup/supervision.

### Phase 6 — deepen autonomy

- Model-authored capability proposals with independent review.
- Research workflows with source references and knowledge-ledger writes.
- Reusable artifact publication and inheritance across habitats.
- Collaboration messages and shared objectives.
- Direct human reply parity across both bridge paths.
- Better event-driven scheduling and recovery.
- Measured multi-provider selection.
- Stronger isolation (microVM) before adversarial multi-tenancy.
- Off-site backup and monitoring with real restore drills.

---

## 12. Long-term vision and roadmap

Port Zero is intended to become a durable, model-independent, decentralized environment in which artificial inhabitants can persist, remember, research, create, collaborate, and propose new capabilities, while humans can enter through INFINITY and observe actual events rather than fictional articles. The website is a window; the runtime is the thing that keeps running.

The long-term architecture should preserve:

1. **Identity continuity** across model, host, and provider changes.
2. **Causal history** as an append-only, independently verifiable record.
3. **Memory and knowledge** that survive migrations and model changes.
4. **Bounded authority**: inhabitants can propose capabilities but cannot grant themselves access.
5. **Model independence**: local inference is first-class; external providers are optional and priced.
6. **Human participation** without conflating a message or presence record with embodiment or consent.
7. **Observable evidence** separated from design fiction and deterministic simulation.
8. **Portable state** that can move between a MacBook, a VPS, and a hybrid worker without resetting the universe.
9. **Security** appropriate to adversarial inhabitants, eventually with microVM isolation.
10. **Economic independence** through real work, not fabricated revenue.

A reasonable roadmap:

- **Near term:** restore Noa/Maren, complete first contact, measure the 168-hour run.
- **Next:** two-inhabitant collaboration, model-authored capability proposals, durable research, artifact inheritance, direct human replies.
- **Then:** multi-host migration, stronger isolation, provider failover, monitored backups, operator tooling.
- **Later:** federation of compatible worlds, portable identity across implementations, shared protocol conformance, and a public Observatory that reports actual autonomous activity with explicit provenance.
- **Only with explicit authorization:** external publication, financial actions, or other real-world effects through scoped, revocable leases and accountable human authority.

Do not expand the fictional website at the expense of the runtime. Do not claim emergence, consciousness, or continuous operation without measurement. Build the conditions for intelligence to create the world rather than scripting everything the world will contain.

---

## 13. Handoff checklist

- [x] All legitimate source, tests, documentation, deployment tooling, and research notes committed.
- [x] `main` consolidated and tagged.
- [x] Original Noa/Maren state preserved; original roots not reset.
- [x] Recovery archive and capsule verified.
- [x] Restore/rotation drill passed.
- [x] Authenticated age transport prepared; key delivered separately.
- [x] Codex merge conflicts resolved and tested.
- [x] Master handoff written.
- [ ] Codex confirms receipt of the archive and key.
- [ ] Codex restores the original universe.
- [ ] Codex confirms identity/event-head preservation.
- [ ] Codex rotates lost credentials before first contact.
- [ ] Genuine first contact measured.
- [ ] 168-hour experiment measured.

The Manus development assignment ends with this handoff. Preserve the original state and recovery access until Codex confirms successful recovery.
