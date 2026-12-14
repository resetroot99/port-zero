# 0007 · Connected Covenant expedition

**Status** · Accepted for the local prototype.

Use one Node process and a file-backed SQLite event store to establish continuity before production identity or service infrastructure. The renderer and compatible MCP client share the same validation and persistence. Existing simulation and narrative modules remain the source of game rules. Retain [ADR 0004](0004-universe-authority.md) for production persistence.

A high-entropy recovery key is the account credential. Only its digest is persisted on the server. The browser keeps the active credential in session storage and lets the player reveal or copy the issued key. The first upload is player-supplied evidence with structural validation and import provenance. It does not establish competitive authority. Local progress after migration stays local. Connected clients reject stale mutations and can refresh the server checkpoint. General merging needs additional causal rules.

The connected writer supports directed frontier travel, one no-cost research project per established settlement, and a validated observation. The client requests a preview before approval. The server checks confirmation, expected revision and idempotency. Production conversational clients need authenticated confirmation and narrowly scoped permission. The browser gates the field interaction by proximity. The server verifies the path and correct observation. Player movement remains client-side.

MIRROR derives records from explicit evidence. Forge receives the current region pin. Optional provider requests carry a timeout, response budget and per-process cooldown. Private drafts expire and publication requires the editor identity and exact reviewed digest. Published drafts live in their own immutable catalog.

For rollback, stop the connected server and restore the previous static preview under the same `/awakening/` route. Keep the database files and browser keys. The prior build resumes the offline Journey. To restore the connected expedition, restart the server with the same database path. Use a SQLite backup or stop the service before copying data to preserve WAL consistency.

Snapshot materialization, pagination, production migrations, credentials and abuse controls remain release gates. The preview is private to the workspace.
