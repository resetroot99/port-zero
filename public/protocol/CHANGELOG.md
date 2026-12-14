# Changelog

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
