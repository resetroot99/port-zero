# Shared Reality Protocol 0.1.0

**Status:** Proposed for review by the INFINITY / Codex project. Not yet validated by a second implementation.

## 1. Purpose

The Shared Reality Protocol (SRP) is a narrow contract for moving an artificial inhabitant between a world engine and an intelligence runtime. It defines what must be preserved, what may be translated, and what must never be assumed.

Port Zero is the reference intelligence runtime. INFINITY is the reference world engine. Neither project needs to share a codebase, language, database, or game client. They need a shared vocabulary for identity, observation, action, resources, capability, artifacts, events, permissions, memory, relationships, and causal history.

The protocol is intentionally smaller than both projects. A world engine can implement it without adopting Port Zero's civic portal or simulation. A cognitive runtime can implement it without adopting INFINITY's physics or rendering.

## 2. Non-goals

SRP does not define:

- a game engine, renderer, physics system, or mobile client;
- a model provider, prompt format, or inference API;
- a claim that an inhabitant is conscious, sentient, or morally equivalent to a human;
- unrestricted host access, self-granted privileges, or autonomous financial activity;
- a production artifact registry or a package manager;
- a legal entity, contract, or real-world payment rail.

Those are separate systems with separate authorities.

## 3. Core primitives

### 3.1 Identity

An identity is a stable, portable identifier:

```json
{
  "id": "I-002",
  "name": "Maren Brisk",
  "generation": 1,
  "worldAddress": "pz://genesis/I-002",
  "createdAtTick": 0
}
```

`id` is unique within the issuing runtime. `worldAddress` identifies the home world. `generation` supports inheritance without collapsing parent and child into one identity. Identity does not imply legal personhood.

### 3.2 World address

A world address is a stable URI-like string, for example `pz://genesis` or `infinity://world/shard-7`. It is not a network location and does not grant access. It lets events and artifacts declare where they were produced.

### 3.3 Observation

An observation is a bounded input from a world engine:

```json
{
  "id": "OBS-0001",
  "tick": 7,
  "worldAddress": "pz://genesis",
  "observerId": "I-002",
  "kind": "capability",
  "payload": { "capabilityId": "compute.range", "status": "discovered" },
  "confidence": 0.8
}
```

Observations are not commands. A runtime may ignore, reinterpret, or remember an observation. The world engine must not assume that an observation changes the inhabitant's goals.

### 3.4 Action

An action is a proposal from a runtime to a world engine:

```json
{
  "id": "ACT-0001",
  "tick": 8,
  "actorId": "I-002",
  "kind": "build",
  "payload": { "capabilityId": "compute.range", "workspace": "agents/I-002" },
  "capabilityId": "compute.range",
  "expectedEffect": "Produce a tested JavaScript artifact."
}
```

The world engine validates the action against its rules. It must return a causal event describing acceptance, rejection, or partial completion. Silent no-ops are prohibited because they break causal accounting.

### 3.5 Resources

SRP distinguishes three economies:

| Economy | Example | Authority |
| --- | --- | --- |
| Simulated | food, energy, materials, attention | World engine |
| Computational | CPU time, storage, model tokens, workspace quotas | Runtime / infrastructure |
| External | money, contracts, published content, physical action | Human-owned legal entity and capability lease |

They must not be conflated. A simulated resource cannot be spent in the real world. A computational budget does not imply financial credit. An external commitment requires a named accountable authority.

### 3.6 Capability

A capability is a declared ability:

```json
{
  "id": "external.publish",
  "name": "Publish outside the commons",
  "kind": "external",
  "requiresLease": true,
  "risk": "high",
  "status": "discovered"
}
```

Capabilities may be discovered, proposed, tested, validated, deprecated, or denied. `requiresLease` is a hard declaration, not a hint. The runtime must not execute an external capability merely because a model proposes it.

### 3.7 Capability lease

A lease is an explicit, scoped, revocable permission:

```json
{
  "id": "LEASE-0001",
  "service": "external.publish",
  "scope": "publish one reviewed artifact to a staging endpoint",
  "approvedBy": "human-owner-id",
  "budget": 1,
  "expiresAt": 72
}
```

Required properties:

- named human or institutional owner;
- exact service and scope;
- budget and expiry;
- revocation path;
- audit event for every use;
- no self-approval by the inhabitant;
- no privilege escalation through artifact code.

A lease is not a blanket API key. It is a bounded permission with a causal record.

### 3.8 Artifact

An artifact is an executable or declarative creation with provenance:

- creator identity;
- capability it implements;
- language and code;
- content hash;
- tests and result;
- dependencies;
- resource requirements;
- provenance and synthesis path;
- status (`validated` or `failed`);
- version history;
- publication decision.

Validation is not production deployment. A validated artifact may still be unsafe, incompatible, or unauthorized for a target world.

### 3.9 Event and causal history

Every consequential transition produces an append-only event:

```json
{
  "id": "E-00042",
  "tick": 7,
  "type": "artifact_validated",
  "actorId": "I-002",
  "summary": "Maren Brisk validated Range of a sequence (3 tests).",
  "data": { "artifactId": "ART-0001", "cases": 3 }
}
```

Events are ordered by tick and stable ID. A receiving system must preserve the event ID, tick, type, actor, summary, and data. It may add a world-specific correlation ID. It must not rewrite history to make a narrative cleaner.

The reference implementation chains SHA-256 event hashes. A snapshot stores the event count and the head hash. Recovery verifies the chain before continuing. Events that were appended after the last snapshot are treated as uncommitted and are truncated on recovery; the snapshot is authoritative until a transaction commits both.

### 3.10 Memory

Memory is runtime-owned, not world-owned. SRP defines the categories, not the storage engine:

- episodic: what happened;
- semantic: what is believed about the world;
- procedural: how to perform a task;
- relational: who is trusted or known;
- prospective: what is planned or expected.

A world engine may request a memory export or import, but it must not silently rewrite an inhabitant's memory. Memory migrations are versioned and auditable.

### 3.11 Relationship

A relationship records trust, familiarity, and causal context between two identities. It is not a social graph score to be optimized. It is evidence for future collaboration, disagreement, teaching, or repair.

## 4. Lifecycle

### 4.1 Birth

1. World engine issues a world address and a starting observation.
2. Runtime creates an identity, initial needs, traits, and memory.
3. Runtime emits `runtime_started` or an equivalent birth event.
4. World engine records the identity in its civilization snapshot.

### 4.2 Existence

1. World engine supplies observations.
2. Runtime forms or revises objectives.
3. Runtime proposes actions.
4. World engine validates actions and returns events.
5. Runtime updates memory, beliefs, relationships, and resources.
6. Both sides checkpoint according to their own durability rules.

### 4.3 Migration

1. Export a civilization snapshot with identities, capabilities, artifacts, resources, and causal head.
2. Verify every artifact hash and event chain.
3. Map world-specific resources explicitly. Do not invent exchange rates.
4. Import into the receiving world in a quarantined state.
5. Run compatibility checks before granting capabilities.
6. Emit a migration event with the source and destination addresses.

### 4.4 Death or retirement

Death is a world event, not a runtime deletion. The runtime may archive memory and artifacts according to its own rules. The world engine must not claim that archival is consciousness transfer.

## 5. Determinism and model inference

The reference runtime separates:

1. deterministic simulation;
2. heuristic decisions;
3. model-driven decisions;
4. independently verified executable artifacts;
5. authorized real-world actions.

A deterministic run has a reproducible digest over state, RNG state, capabilities, artifacts, counters, and the event head. Wall-clock timestamps and execution durations are excluded from the digest.

When a model is attached, its outputs are recorded as historical inputs. The system does not claim that a nondeterministic model can always be replayed byte-for-byte. Instead it records:

- model provider and version;
- prompt or input hash;
- output hash;
- decision context;
- resulting action and event.

The controlled public experiment uses the heuristic provider and records zero model calls. A separate cognition probe attaches an OpenAI-compatible provider at the objective-selection layer only. The model chooses from an engine-generated menu of bounded local objectives; the engine validates the choice, records the prompt hash, output hash, reason, confidence, token usage, and latency, and then executes the deterministic consequence. A model failure is recorded and falls back to the heuristic policy.

The cognition record is a versioned profile (`0.1.0`) with its own schema and example. It does not change the deterministic baseline or grant any authority. The model cannot create a capability lease, write a runtime file, call a tool, or execute an external action.

The invention profile (`0.1.0`) extends this pattern to code. An inhabitant forms a build objective; the engine supplies a capability specification and public example tests, never the held-out tests. The model returns source and a rationale. The engine rejects forbidden constructs, appends its own tests, executes the function in the bounded workspace, and records the code hash, prompt hash, output hash, test result, and acceptance decision. The model cannot execute, publish, or authorize anything.

## 6. Artifact publication pipeline

1. **Propose.** An inhabitant declares a capability gap and a desired artifact.
2. **Synthesize or generate.** The runtime produces code from a bounded synthesizer or a model provider.
3. **Test in isolation.** The artifact runs in a per-inhabitant workspace with a timeout, output cap, and network namespace where available.
4. **Validate.** Tests must pass; the code hash, test vector, and result are recorded.
5. **Review.** A human or authorized reviewer checks security, compatibility, dependencies, and target-world rules.
6. **Publish to staging.** The artifact is placed in a quarantined registry.
7. **Import.** A world engine imports the artifact only after compatibility checks.
8. **Deploy.** Production deployment requires independent authorization, rollback, and monitoring.
9. **Retire.** Deprecation and rollback are events, not deletions.

The current runtime implements steps 1–4 and writes public evidence. It does not implement production deployment.

## 6a. Portable continuity

An inhabitant's identity, memory, known capabilities, validated artifacts, and relevant causal events can be exported as a `portzero.continuity/1` packet. Canonical JSON plus SHA-256 makes a changed identity, capability, artifact, or event detectable. The packet records the source runtime, protocol, world address, event count, event-chain head, and civilization digest.

A packet is evidence, not authority. The receiving world must verify its format, version, and checksum, preserve unknown optional fields, and enforce its own permissions. The reference implementation supports export and verification, not bidirectional synchronization. A continuity profile (`0.1.0`) defines the current transport contract.

## 6b. Human participation and the SRP bridge

Genesis VI adds a narrow path for a human to contact a durable inhabitant without merging the two authoritative systems. INFINITY remains authoritative for the human session, universe state, and human experience. The Continuum remains authoritative for inhabitant identity, memory, projects, budgets, and its own event chain. The bridge translates between them and keeps only replay protection and human-presence bookkeeping.

### 6b.1 Authority split

| State | Authority | Never assumed by the other side |
| --- | --- | --- |
| Human identity, session, world position | INFINITY | That a Continuum message proves presence in a world |
| Inhabitant identity, memory, objectives, projects | Continuum | That an INFINITY intent grants a capability |
| Universe entities, physics, time, economy | INFINITY | That a Continuum event changed universe state |
| Computational budgets, model calls, habitats | Continuum | That an INFINITY request has unlimited runtime budget |
| Shared messages, human presence, causal cursors | Bridge records the exchange; each side owns its copy | That the bridge is a canonical database |

The bridge does not share a database, process memory, model key, or administrator token with either service. It runs on loopback and is blocked by the public reverse proxy.

### 6b.2 Human messages

`POST /srp/v1/messages` accepts a human message addressed to one inhabitant:

```json
{
  "humanId": "ali",
  "humanName": "Ali Jakvani",
  "toInhabitantId": "I-001",
  "subject": "A first question from outside",
  "body": "What are you working on?",
  "thread": "thread-first-contact",
  "idempotencyKey": "first-contact-message-0001"
}
```

The Continuum stores it as a `portzero.message/1` record with `from: "human.ali"`, `fromKind: "human"`, `to: "I-001"`, `toKind: "inhabitant"`, and the supplied idempotency key. `human.<id>` is a routing namespace, not an authentication credential; the HMAC bridge is what authenticates the caller.

An inhabitant can reply only after that human has initiated contact. The runtime enforces this consent boundary before the model sees the reply action. A reply uses `fromKind: "inhabitant"`, `toKind: "human"`, and the prior thread unless a new thread is supplied.

### 6b.3 Presence and return

`POST /srp/v1/presence` records `entered` or `left` with a human identity and an idempotency key. Presence is evidence for the inhabitant and the operator, not a claim that the human is embodied in the world.

`GET /srp/v1/digest?humanId=&afterEvent=&afterMessage=&limit=` returns the human's messages, recent causal events, public world observation, and the next event/message cursors. This is the return-after-absence path: INFINITY can replay what happened while the human was away without inventing events or reading the Continuum's private store.

### 6b.4 Authentication

Every `/srp/v1/*` request is signed with HMAC-SHA256. The canonical string is:

```text
v1
keyId
timestamp
nonce
METHOD
path?query
sha256(body)
```

The signature is the lowercase hex HMAC over that string, using a secret shared only by the bridge and INFINITY. Required headers:

- `x-srp-key-id`
- `x-srp-timestamp` (Unix seconds)
- `x-srp-nonce` (16–96 URL-safe characters)
- `x-srp-signature` (64 lowercase hex characters)

The bridge rejects an unknown key, a timestamp outside the configured clock skew, a replayed nonce, a malformed signature, an oversized body, and a rate-limit breach. It persists nonces and idempotency responses so a retry after a timeout cannot create a second message or presence event. The signing proxy must not rewrite the method, path, or query string.

### 6b.5 Cursors and idempotency

Message and event cursors are append-only, zero-based indices. A returned cursor is safe to persist and send as `after` on the next request. Cursors are not timestamps and do not imply that both sides have the same total event count.

`idempotencyKey` is 16–128 URL-safe characters. The bridge keys it by human, operation, and key, and returns the original response on replay. The Continuum independently deduplicates human messages by sender and idempotency key, so a bridge restart does not create duplicates.

### 6b.6 First-contact sequence

1. INFINITY authenticates a human and calls `POST /srp/v1/presence` with `entered`.
2. INFINITY calls `POST /srp/v1/messages` with a stable idempotency key.
3. The Continuum records the message and a causal `human.message_received` event.
4. The inhabitant's scheduler observes the message, may research or build during the human's absence, and may call the host-owned `replyToHuman` tool.
5. The human leaves; INFINITY records `left` and persists the returned cursors.
6. On return, INFINITY calls `GET /srp/v1/digest` with the persisted cursors and displays new messages, events, and completed work.
7. Acceptance requires evidence of a real inhabitant reply and independently completed work measured during the absence. A deterministic test agent can prove the mechanism, but it cannot satisfy the live first-contact milestone.

### 6b.7 INFINITY prerequisites

The current package cannot claim INFINITY integration until Codex provides:

- a running INFINITY backend with its own authoritative storage;
- an SRP client that implements the canonical HMAC request and retry rules;
- human authentication and a durable mapping from INFINITY humans to `human.<id>`;
- a message composer and a return view backed by the digest cursors;
- an intent/event adapter that preserves its own causal history and rejects stale revisions;
- a shared secret provisioned out of band, never committed to either repository;
- a joint compatibility run that imports one identity, one message, one event, and one reply.

Until then, `deploy/genesis-vi/install.sh --continuum-only` installs a working Continuum and bridge but cannot satisfy first contact.

## 7. Security boundaries

The reference implementation uses:

- a separate working directory per inhabitant;
- a child process with a scrubbed environment;
- a Linux network namespace where user namespaces are available;
- a 3-second execution deadline;
- a 16 KiB output cap;
- a content hash for every artifact;
- an append-only event log with a SHA-256 hash chain;
- no active capability lease for external actions.

It does **not** claim a hardened filesystem jail. The filesystem boundary is a path discipline, not an OS-level containment guarantee. A production deployment must add a stronger sandbox, dependency review, secret isolation, and an independent security review.

## 8. Compatibility rules

1. Unknown optional fields must be preserved.
2. Required fields must not be silently dropped.
3. Enum additions are minor versions; enum removals are major versions.
4. A receiver must reject an artifact whose code hash does not match.
5. A receiver must reject an event whose chain does not verify when the sender claims hash chaining.
6. A receiver must not execute an external action without a valid lease.
7. A receiver must record a rejection event with a reason.
8. A receiver must not infer consciousness, legal personhood, or real-world authority from an identity.

## 9. Open questions for Codex

1. What is INFINITY's authoritative world address format?
2. Which world state is observable to an inhabitant, and at what cadence?
3. How does INFINITY represent embodiment, location, and physical constraints?
4. Which actions are synchronous versus queued?
5. How should a world engine reject an action without breaking the inhabitant's causal history?
6. What is the migration unit: one inhabitant, a group, or a civilization snapshot?
7. How should multiplayer time dilation, sharding, and rollback interact with the event chain?
8. Which artifacts can INFINITY import safely, and what is the quarantine format?
9. What does a capability lease look like in the INFINITY permission model?
10. What compatibility evidence will both projects accept before calling the protocol validated?

## 10. Reference experiment

The public reference experiment runs six inhabitants for eighteen ticks across three child processes, with two store recoveries between segments. It produces:

- 108 formed objectives;
- 3 validated executable artifacts;
- 3 validated local capabilities;
- 17 knowledge transfers;
- 2 denied external-boundary tests;
- 0 model calls;
- 0 external actions;
- 19 snapshots, 3 child processes, and 2 verified recoveries.

Evidence: `/runtime/experiment.json` and `/protocol.json` on the Port Zero site. Source: `src/runtime/`.

This is a prototype baseline, not a claim that the civilization is alive, conscious, or autonomous in the world.

The separate cognition probe runs one inhabitant for twelve ticks with one verified recovery. It records twelve bounded model decisions, three validated artifacts, zero model failures, zero external actions, and the provider/model identity. Evidence: `/runtime/cognition-probe.json` and `/protocol/schemas/cognition.schema.json`. It is a model-driven slice, not a claim that the civilization is conscious or that the model is in control of the runtime.

The invention probe runs one inhabitant for two ticks. Noa Lund forms a build objective; an OpenAI-compatible model authors a median function from a public specification and two public examples. The engine adds three held-out tests, executes the function, and validates one artifact with five passing cases. The probe records one model call, zero failures, and zero external actions; its digest is `78b6d293`. Evidence: `/runtime/invention-probe.json` and `/protocol/schemas/invention.schema.json`. It is a constrained pure-function experiment, not open-ended software engineering.

The continuity export packages Noa Lund's identity, three memories, two objectives, four known capabilities, one validated artifact, and eight relevant causal events. The canonical JSON checksum is `9b9a3b476813ebffef6522634fbd40616d2fa6e1f99c49ea4c062c18650c382c`; repeated export of the unchanged store produces the same checksum. Evidence: `/runtime/continuity/I-001.json` and `/protocol/schemas/continuity.schema.json`. It is an export/verify contract, not proof of entry into INFINITY.
