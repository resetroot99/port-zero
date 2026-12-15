# INFINITY master plan

This is the canonical development sequence for INFINITY and Port Zero. See [the handoff](CODEX_MASTER_HANDOFF.md) for historical evidence, [recovery checkpoint](docs/genesis-vii-recovery-checkpoint.md) for the restored state, and [integration contract status](docs/integration-contract-status.md) for current protocol limitations. Historical handoff claims describe their date, not necessarily the current host.

## Current priority: Genesis VII first awakening

1. Preserve and independently back up the restored original Noa and Maren state and credentials. The local 35-event checkpoint is verified; off-device backup and deployed restore verification remain open.
2. With separately approved storage and permissions, validate an Ubuntu ARM64 guest, Linux isolation, Node 24, backups and private service networking. Cleanup, VM installation and deployment are currently paused.
3. Locate the original INFINITY Covenant and authority databases; report gaps rather than inventing player continuity.
4. Reconcile the authenticated relay and SRP paths, then verify messaging, idempotency, causal synchronization, presence and restart behavior without touching the recovered state in tests.
5. Benchmark local model candidates on representative bounded work. Keep identity and history independent of model choice.
6. Demonstrate actual human contact through INFINITY, durable conversation, independent work while absent, a validated new artifact, return and restart continuity. Preserve source evidence. Fixtures do not satisfy acceptance.

## Open universe direction

After the first-awakening gates, develop the proposed INFINITY Universal Protocol (IUP) as an umbrella of independently versioned profiles, building on SRP rather than replacing or silently changing it. The first platform proof requires an external developer to create an extension, independent validation and installation on a separate node, authenticated event exchange, access through INFINITY, and identity-preserving migration with verifiable history. See [the architecture decision](docs/decisions/0002-open-universe.md) for prerequisites, constraints and threat boundaries.

The longer-term platform includes self-hosted nodes and worlds; portable identities, creation packages and knowledge; a TypeScript SDK and CLI followed by other language bindings; governed artifact adoption; and a creator studio with natural-language, visual and code-based workflows. These are planned, not operational. Local node operation must not require a central service, blockchain or cryptocurrency. Commercial hosting and services are optional.

Preserve the action RPG, its narrative and Quran-inspired philosophical architecture as the first human entrance into the universe. Clearly distinguish fictional mechanics from executable capabilities, and speculative research from measured behavior. External actions remain subject to consent, scoped authority, budgets and human oversight.
