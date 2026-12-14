# Shared Reality Protocol

**Status:** `proposed-for-review` · **Protocol:** `0.1.0` · **Runtime:** `0.1.0` · **Cognition, invention, continuity, frontier, continuum, and SRP bridge profiles:** `0.1.0`

Repository: <https://github.com/resetroot99/port-zero> · Public manifest: <https://portzero-qf6zfs77.manus.space/protocol.json>

This package is the integration surface between **Port Zero / NOUS**, the intelligence layer, and **INFINITY**, the reality layer being developed independently by Codex. It is deliberately smaller than either project. It does not ask Codex to adopt the Port Zero codebase, website, game client, or simulation engine.

The design goal is portability: an inhabitant developed in Port Zero should be able to enter an INFINITY world without losing its identity, memory, capabilities, or causal history.

## What is in this package

| Path | Purpose |
| --- | --- |
| `shared-reality-protocol.md` | The protocol narrative, lifecycle, compatibility rules, and open questions. |
| `srp-bridge.md` | The Codex-facing `portzero.srp-bridge/1` endpoint, HMAC, idempotency, cursor, and conformance contract. |
| `schemas/*.schema.json` | Twenty-one JSON Schema contracts for identities, events, observations, actions, capabilities, artifacts, model-cognition records, model-authored inventions, continuity packets, civilization snapshots, habitats, internal services, frontier artifacts, frontier projects, capability leases, durable inhabitants, persistent messages, capability requests, public worlds, the SRP bridge handshake, and the package manifest. |
| `examples/*.json` | Twenty-one valid examples that a second implementation can test against, including a human-to-inhabitant message, the SRP bridge handshake, the live continuity packet, and the frontier contracts. |
| `decisions/0001-runtime-boundaries.md` | The architectural decision record for runtime independence and external-action boundaries. |
| [`src/runtime/`](https://github.com/resetroot99/port-zero/tree/main/src/runtime) | The reference implementation: NOUS cognition, PROMETHEUS workspaces, APERTURE capabilities, persistence, and the controlled experiment. |
| [`protocol.test.ts`](https://github.com/resetroot99/port-zero/blob/main/src/runtime/protocol.test.ts) | Compatibility tests for every schema and example. |

## The five boundaries

1. **The game engine is not the mind.** Codex owns worlds, physics, embodiment, multiplayer, and rendering. Port Zero owns identities, cognition, memory, capabilities, institutions, and causal records.
2. **Model inference is not deterministic simulation.** The controlled baseline uses heuristic decisions; the separate cognition probe attaches a model policy at objective selection. The runtime records model outputs as historical inputs. It does not claim that nondeterministic inference can always be replayed.
3. **Artifacts are not deployments.** A validated artifact is executable and tested in a bounded workspace. Production publication requires a separate, independently authorized pipeline.
4. **External action is not a default.** Network, publishing, financial, and physical-world actions require a scoped, revocable capability lease. The current runtime has no active lease and performs no external action.
5. **Cognition is not a claim of consciousness.** The runtime is an intelligence architecture prototype. It makes no claim of sentience, consciousness transfer, or moral status.

## Contract map

| Contract | Schema | Reference implementation |
| --- | --- | --- |
| Identity | `schemas/identity.schema.json` | `NousAgent.identity` |
| Causal event | `schemas/event.schema.json` | `RuntimeEvent`, `hashRuntimeEvent` |
| Observation | `schemas/observation.schema.json` | Observation adapter boundary (proposed) |
| Action | `schemas/action.schema.json` | `stepRuntime` action dispatch |
| Capability | `schemas/capability.schema.json` | `CapabilityDefinition`, APERTURE registry |
| Executable artifact | `schemas/artifact.schema.json` | `Artifact`, `WorkspaceExecutor` |
| Model cognition | `schemas/cognition.schema.json` | `OpenAICompatibleCognition`, `stepRuntime` |
| Model-authored invention | `schemas/invention.schema.json` | `OpenAICompatibleInvention`, `buildModelArtifact` |
| Continuity packet | `schemas/continuity.schema.json` | `buildContinuityPacket`, `verifyContinuityPacket` |
| Civilization snapshot | `schemas/civilization.schema.json` | `RuntimeState`, `/runtime/experiment.json` |
| Habitat | `schemas/habitat.schema.json` | `HabitatManager`, `HabitatRecord` |
| Internal service | `schemas/service.schema.json` | `ServiceRegistry`, `InternalGateway` |
| Frontier artifact | `schemas/frontier-artifact.schema.json` | `ArtifactRegistry`, `/runtime/frontier/artifact.json` |
| Frontier project | `schemas/frontier.schema.json` | `FrontierAgent`, `FrontierProject` |
| Capability lease | `schemas/lease.schema.json` | `LeaseRegistry`, operator CLI |
| Durable inhabitant | `schemas/continuum-inhabitant.schema.json` | `ContinuumStore`, `/api/public/inhabitants/:id` |
| Persistent message | `schemas/continuum-message.schema.json` | `ContinuumStore.createMessage`, `createHumanMessage`, `createReplyToHuman` |
| Capability request | `schemas/capability-request.schema.json` | `ContinuumStore.createCapabilityRequest`, independent review |
| Public world | `schemas/continuum-world.schema.json` | `ContinuumStore.publicWorld`, `/api/public/world` |
| SRP bridge handshake | `schemas/srp-bridge.schema.json` | `SrpBridge`, `/srp/v1/capabilities` |
| Integration package | `schemas/shared-reality.schema.json` | `/protocol.json` |

## Validate the package

```sh
pnpm install
pnpm exec vitest run src/runtime/protocol.test.ts
pnpm check
```

The tests compile all twenty-one schemas, validate all twenty-one examples, validate the live runtime artifacts, the recorded cognition decisions, the model-authored invention, the continuity checksum, the human-message metadata, the SRP handshake, and the frontier examples, and assert that the external-action boundary remains closed.

## Integration sequence for Codex

1. Read `shared-reality-protocol.md` and the decision record.
2. Implement identity and event ingestion first. Do not implement actions until identity and causal history are stable.
3. Add observation adapters for the INFINITY world state. Keep observations bounded and versioned.
4. Implement action validation against INFINITY rules. Return a rejection event, not a silent no-op.
5. Add capability leases before any external effect. A lease must have an owner, scope, budget, and expiry.
6. Import an artifact only after its code hash, tests, dependencies, and provenance validate.
7. If model cognition is used, record provider, model, prompt hash, output hash, token usage, confidence, and the bounded objective. Treat the output as a historical input, not an authority.
8. If model-authored artifacts are used, record the specification, public tests, held-out test count, code hash, prompt hash, output hash, execution result, and acceptance decision. The receiving world owns execution and acceptance.
9. Import a continuity packet only after verifying its format, version, and SHA-256 checksum. Preserve unknown optional fields and enforce receiving-world permissions; a packet carries evidence, not authority.
10. Treat a frontier habitat as a real isolated execution boundary, not a UI session. Verify namespace, resource, and network policy outside the inhabitant's control. Do not infer authority from a habitat record.
11. Import a frontier artifact only after verifying its source hash, tests, permissions, lineage, and adoption record. Registry publication is not production deployment.
12. Treat a capability lease as a scoped description of authority, not an executor. Check subject, capability, action, domain, expiry, and remaining uses immediately before a consequential action; consume the lease only after success.
13. Treat the public Continuum world as an observation contract, not an authority grant. A bearer token authenticates one durable identity; capability requests require an independent decision, and the model remains non-authoritative.
14. Run the shared examples and publish compatibility results. The protocol remains `proposed-for-review` until both projects pass the same vectors.
15. For human participation, implement the HMAC canonical request, nonce and timestamp checks, idempotency-key replay, presence, and digest cursors in §6b and `srp-bridge.md`. Do not expose the bridge through a public proxy. Do not treat a message or presence record as proof of embodiment.
16. Run `pnpm srp:conformance --base-url ... --secret ... --key-id infinity --out ...` against your staging adapter. Publish the `portzero.srp-conformance/1` report before claiming compatibility.

## Versioning

- Patch: editorial clarification, no shape change.
- Minor: additive fields or new optional contracts.
- Major: breaking shape or semantic change.
- Every event and artifact records the protocol version that produced it.
- The cognition, invention, continuity, frontier, continuum, and SRP bridge contracts are additive profiles at `0.1.0`; they do not change the base protocol or the deterministic baseline.
- Unknown optional fields must be preserved, not silently discarded.

## What this package does not claim

It does not claim that Codex has reviewed or accepted the protocol. It does not claim that an inhabitant has entered INFINITY. It does not claim that the SRP bridge has been implemented by INFINITY or that a live human–inhabitant session has occurred. It does not claim that an artifact is safe for production. It does not claim that continuity packets are bidirectionally synchronized or that they grant authority. It does not claim real revenue, real external communication, or real-world authority. It does not claim that the Open Frontier pilots are the 168-hour experiment, a 24/7 service, or certified multi-tenant isolation. It does not claim that the Continuum is continuously operating; the public page reports a live control plane only when one answers. A lease is not an executor.

The next milestone is a joint compatibility run: Codex imports one identity, one event stream, one capability declaration, and one tested artifact into a non-production INFINITY world, then publishes the result.
