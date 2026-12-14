# Changelog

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
