# ADR 0006 · Bounded settlement and expedition history

Status · Adopted for the browser-local prototype

Existing restoration and accord records already identify a place and a crossing. Extend that timebase with a deterministic integer reducer and append-only interventions. Replay at the browser journal boundary and on entering a changed settlement. Cache the derived aggregate in the renderer while the inputs remain stable. An order-sensitive evidence graph supplies prerequisite checks for the freight investigation. Refuge population decisions and the cargo receipt require matching source events during journal validation.

Continuous wall-clock simulation would make a reload, suspension or calendar adjustment affect world state. Per-agent ticking would add coordination cost to the first playable proof. Aggregate replay from a committed checkpoint keeps the prototype's results reproducible. Its 96-epoch limit and event quotas make replay bounded. This version freezes autonomous catch-up at its local cap. A later authoritative store can compact replay prefixes into validated snapshots before expanding the simulation cadence.

The migration reads v1 through v4 while preserving the Covenant ID and pinned generator. Stable overlays attach to existing branch coordinates. The base generator's digests and reachability fixtures remain unchanged. Browser backup recovery continues to use the last valid snapshot. Restore the previous Invisible Flame artifact, `INFINITY-Invisible-Flame.html`, to roll back the private preview and leave the v5 keys available for reactivation.

Server ownership, trusted receipts and cross-device conflicts require a separate decision against the project's existing account and storage boundaries. The local reducer contains no model decisions or renderer authority. [Implementation and measurements](../HIDDEN_ARCHITECTURE.md)
