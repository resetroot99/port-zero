# ADR 0001 — Runtime independence and external-action boundaries

- **Status:** Proposed
- **Date:** 2026-12-13
- **Owners:** Port Zero / NOUS runtime
- **Reviewers:** INFINITY / Codex (requested, not yet completed)

## Context

Codex is independently building INFINITY: a persistent, explorable artificial universe with a game engine, mobile client, procedural worlds, physics, embodiment, and multiplayer. Port Zero is building the intelligence layer: inhabitants, cognition, capabilities, institutions, artifacts, and causal records.

Two independent projects can easily duplicate the same universe, or couple so tightly that neither can evolve. We need a contract that lets an inhabitant exist in a world without forcing either project to adopt the other's codebase.

The previous Port Zero release was a static civic portal plus a deterministic Genesis simulation. It had no durable runtime, no executable artifacts, no model provider, and no Codex integration package. The new directive requires a genuine persistent intelligence runtime, not another fictional page.

## Decision

1. **Keep the runtime headless.** The runtime has no Astro, browser, game-engine, or UI dependency. The website is a read-only observatory over generated evidence.
2. **Define a versioned Shared Reality Protocol.** The protocol owns identity, observations, actions, resources, capabilities, leases, artifacts, events, memory, relationships, and causal history. It does not own world physics or rendering.
3. **Persist through an append-only event log and atomic snapshots.** The snapshot is authoritative. Recovery verifies the event hash chain and truncates uncommitted events. Operational restart counters are excluded from the civilization digest.
4. **Separate deterministic decisions from model-driven decisions.** The first controlled experiment uses a heuristic, deterministic NOUS policy. A model provider can be attached later; its outputs must be recorded as historical inputs.
5. **Execute artifacts in bounded workspaces.** Each inhabitant gets a separate directory. The executor uses a child process, scrubbed environment, timeout, output cap, and a Linux network namespace where user namespaces are available.
6. **Treat filesystem isolation honestly.** The current implementation is a path boundary, not a hardened jail. A production deployment needs a stronger sandbox and security review.
7. **Keep external action closed.** The capability registry contains `external.publish`, but no lease is active. Attempts produce denied events. No network, financial, publishing, or physical action occurs.
8. **Publish evidence, not narrative.** The Observatory shows the actual run, event count, artifact hashes, tests, restarts, recoveries, and failures. It does not replace evidence with a story.

## Consequences

- Codex can implement the schemas without importing Port Zero.
- Port Zero can change its website, simulation, or UI without breaking the protocol.
- The protocol remains `proposed-for-review` until Codex runs the same vectors.
- The runtime can use a different model provider or cognitive architecture without changing the event contract.
- The first experiment is deliberately small: six inhabitants, eighteen ticks, three artifacts. It proves mechanisms, not scale.
- A production deployment requires additional work: stronger isolation, dependency review, secret management, capability-lease enforcement, artifact signing, and migration tests.

## Alternatives considered

### Shared monorepo

Rejected. It couples release cadence, language, and runtime assumptions, and makes independent development harder.

### Game-engine-first

Rejected. The intelligence layer would inherit the engine's tick, embodiment, and persistence assumptions before the contracts are stable.

### Website-first

Rejected. A static site cannot provide durable existence, scheduling, artifact execution, or recovery.

### Fully event-sourced state without snapshots

Rejected for the first slice. Snapshots make recovery and inspection practical. The event log remains the audit trail, and the hash chain detects tampering or partial writes.

### Unrestricted code execution

Rejected. Artifacts run in bounded workspaces with network isolation where available. Production deployment remains a separate authorized step.

## Open decisions

- Stronger filesystem isolation technology.
- Artifact signing and dependency provenance.
- Capability-lease issuance and revocation authority.
- Model-provider audit format.
- Multi-world synchronization and conflict resolution.
- Migration semantics for embodied identities.
- Compatibility test ownership between the two projects.
