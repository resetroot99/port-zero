# Changelog

## SRP bridge implementation contract and conformance runner 0.1.0 — 2026-12-14

- New `srp-bridge.md` publishes the exact Codex-facing endpoint, canonical
  request, header, idempotency, cursor, presence, error, and first-contact
  contract.
- The document includes a deterministic HMAC vector, locked into
  `src/bridge/auth.test.ts`, so INFINITY can verify canonicalization before
  connecting to a live bridge.
- New `pnpm srp:conformance` black-box runner exercises bridge health, signed
  capabilities, inhabitant discovery, digest cursors, and optional presence,
  message idempotency, and return-path records. It emits
  `portzero.srp-conformance/1`.
- The contract remains proposed for joint compatibility testing. No live
  INFINITY deployment, first-contact session, or 24/7 operation is claimed.

## Additive human-participation and SRP bridge profile 0.1.0 — 2026-12-14

- Extended `continuum-message.schema.json` with optional `fromKind`, `toKind`,
  `fromName`, `toName`, and `idempotencyKey` fields. Older inhabitant-only
  messages remain valid without them.
- New `continuum-message-human.json` example for a human-to-inhabitant first
  contact, addressed as `human.<id>`.
- New `srp-bridge.schema.json` and `srp-bridge.json` for the authenticated
  `GET /srp/v1/capabilities` handshake, including the HMAC canonical request,
  required headers, clock skew, endpoints, and cursor semantics.
- New SRP §6b defining the authority split, human messages, consent-bounded
  replies, presence, digest/return cursors, HMAC replay protection,
  idempotency, first-contact sequence, and INFINITY prerequisites.
- The reference bridge keeps only nonce, idempotency, and human-presence
  state. INFINITY and the Continuum remain authoritative for their own state.
- The profile is additive and does not change the base protocol, the
  deterministic baseline, or any prior Genesis evidence. It is proposed for
  review, not validated by a second implementation. No live INFINITY session
  or 24/7 operation is claimed.

## Additive continuum profile 0.1.0 — 2026-12-14

- New `continuum-inhabitant.schema.json`, `continuum-message.schema.json`,
  `capability-request.schema.json`, and `continuum-world.schema.json`
  contracts for Genesis V, with four matching examples.
- The reference runtime now has a durable inhabitant store, hash-chained
  events, persistent messages, generalized capability requests with an
  independent-review state machine, per-inhabitant and global model budgets,
  a one-project-per-inhabitant supervisor, an authenticated observation API,
  an observation-only control-plane mode, and internal `*.pz.internal` DNS.
- The first bounded local run records two inhabitants, fifteen model calls,
  6,616 tokens, $0.0026464 measured spend at configured prices, 33 verified
  events, one operator-seeded capability request approved by an independent
  reviewer, and 13/13 executable conformance checks. It is not 24/7 operation
  and not the 168-hour experiment.
- The base protocol and runtime remain `0.1.0`; the continuum profile is
  additive and does not change the deterministic baseline digest
  `4a43eac2`, the cognition digest `20aa7df8`, or the invention digest
  `78b6d293`.
- The profile is proposed for review, not validated by a second
  implementation. INFINITY interoperability is not claimed.

## Additive frontier profile 0.1.0 — 2026-12-14

- New `habitat.schema.json`, `service.schema.json`, `frontier-artifact.schema.json`, `frontier.schema.json`, and `lease.schema.json` contracts for Genesis IV.
- New `habitat.json`, `service.json`, `frontier-artifact.json`, `frontier.json`, and `lease.json` examples.
- The reference runtime provisions real Linux network namespaces, veth pairs, bubblewrap roots, cgroup v2 limits, a read-only egress proxy, headless Chromium with CDP request-method enforcement, an internal service gateway, a durable model-driven project scheduler, an artifact inheritance registry, and operator-issued capability leases.
- The public evidence records two model-driven pilots, a deterministic browser/service capability probe, one validated inhabitant-authored `dirhash.py` artifact, and its adoption into a second habitat.
- The base protocol and runtime remain `0.1.0`; the frontier profile is additive and does not change the deterministic baseline digest `4a43eac2`, the cognition digest `20aa7df8`, or the invention digest `78b6d293`.
- The profile is proposed for review, not validated by a second implementation. The 168-hour experiment and INFINITY interoperability are not claimed.

## 0.1.0 — 2026-12-13

Initial proposed package for Codex review.

- Identity, observation, action, capability, artifact, event, civilization, and integration-manifest schemas.
- Reference runtime: durable SHA-256 event log, atomic snapshots, recovery, heuristic NOUS policy, bounded workspace executor, program synthesis, capability registry, and controlled experiment.
- The controlled experiment runs three child-process segments and recovers the store between them, recording two genuine process restarts and two recoveries.
- Eight schema examples and contract tests.
- Architectural decision record for runtime independence and external-action boundaries.
- Explicit statement that the package is proposed, not validated by a second implementation.

## Additive cognition profile 0.1.0 — 2026-12-14

- New `cognition.schema.json` and `cognition.json` example for model-driven decisions recorded as historical inputs.
- New `model_decision` and `model_error` causal event types.
- New OpenAI-compatible cognition adapter with strict JSON-schema output, objective allow-list validation, prompt/output hashes, token accounting, deadline, and deterministic fallback.
- The public cognition probe runs one inhabitant for twelve ticks with one verified recovery, records twelve model decisions, validates three artifacts, and performs zero external actions.
- The base protocol and runtime remain `0.1.0`; the cognition profile is separately versioned and does not change the deterministic baseline digest `4a43eac2`.

## Additive invention and continuity profiles 0.1.0 — 2026-12-14

- New `invention.schema.json` and `invention.json` example for model-authored artifacts recorded with public tests, held-out test counts, code/prompt/output hashes, execution results, and acceptance evidence.
- New `continuity.schema.json` and `continuity.json` example for a portable, checksummed inhabitant packet containing identity, memory, capabilities, artifacts, and relevant causal events.
- New `invention_proposed`, `invention_validated`, `invention_failed`, and `invention_error` causal event types.
- The first live invention probe records one model call and one validated median function with five passing cases, three of them held out. The model receives no execution, publication, or external authority.
- The first continuity packet exports Noa Lund (`I-001`) with three memories, two objectives, four capabilities, one validated artifact, eight causal events, and a canonical JSON SHA-256 checksum.
- The base protocol and runtime remain `0.1.0`; the invention and continuity profiles are additive and do not change the deterministic baseline digest `4a43eac2` or the cognition digest `20aa7df8`.
