# ADR 0004 — Client-independent universe

**Status** Proposed design. P0 has a portable region fixture and deterministic replay. Persistent services and cross-client accounts belong to later phases.

Keep identity, region manifests, object IDs, consequences and permissions in an authoritative universe model. Client views, input and meshes map to that model through versioned contracts. Orthographic combat constrains 3D movement to a local plane. A future desktop or VR client consumes an embodiment-specific projection with compatible anchors and actions. The canonical object persists across those projections.

| Boundary | Proposed behavior |
| --- | --- |
| World and creation | Address a region by versioned hierarchical integers across universe, domain, galaxy, system, body, region, cell and interior. Generate from seed, generator version, blueprint hash and parent constraints. Use local origins and bounded queries. Derive stable object IDs from region identity and local spawn IDs. A directed portal declares local transforms, access and destination capabilities. |
| History and civilization | Append validated events with actor, simulation time, causal parents, provenance and revision. Keep snapshots and meaningful deltas. Active cells tick at a fixed rate. Nearby inactive cells use coarse events and distant regions use bounded catch-up on revisit. Distinguish observed facts, beliefs, rumors and forecasts. |
| Intelligence | Opt-in personal adaptation uses editable and deletable preferences. World learning updates scoped beliefs, plans and faction state from events. Development agents can use approved telemetry to propose isolated patches through tests and owner-reviewed releases. |
| Constitution | Unbroken Root and supporting policies run in deterministic code. Verify signed versions and apply authority, schema, data and resource limits before any canonical commit. Runtime AI proposes typed content within a capability registry. Private and experimental worlds use scoped state and cannot mutate canon. |
| Creation pipeline | Bound retrieval and retries. Validate schemas, provenance, capabilities, resource budgets, generation, navigation and puzzle solvability. Preview in isolation. Commit an immutable content version through an authorized service. Curated canon changes require owner review. |

Adopt PostgreSQL events and snapshots when P2 needs shared persistence. A repeat visit loads its original version and applies recorded deltas. Each consequential write checks expected revision and an idempotency key. Provide backward compatibility and rollback fixtures before introducing version migrations. P0 fixture fields and spawn-index IDs stay scoped to this benchmark. Agree on durable serialization and object identity before any production history is written.

A client-owned save would simplify early offline play and couple shared history to a particular interface. A globally synchronous simulation would simplify some real-time interactions and make distant-world cost scale with every active region. Use scoped offline expeditions and bounded networked instances when the corresponding slices require them.

[Test contracts](../test-contracts.md)
