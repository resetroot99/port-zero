# Changelog

## 0.1.0 — 2026-12-13

Initial proposed package for Codex review.

- Identity, observation, action, capability, artifact, event, civilization, and integration-manifest schemas.
- Reference runtime: durable SHA-256 event log, atomic snapshots, recovery, heuristic NOUS policy, bounded workspace executor, program synthesis, capability registry, and controlled experiment.
- The controlled experiment runs three child-process segments and recovers the store between them, recording two genuine process restarts and two recoveries.
- Seven schema examples and contract tests.
- Architectural decision record for runtime independence and external-action boundaries.
- Explicit statement that the package is proposed, not validated by a second implementation.
