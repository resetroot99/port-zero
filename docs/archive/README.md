# Archival working notes

These files preserve research, implementation history, and operational observations that were originally kept in the ignored `.portzero-frontier/` local runtime directory. They are committed here so the reasoning and the reproduction utility survive beyond this sandbox.

They are **not** current status documents. They contain superseded test counts, local network-namespace addresses, incomplete observations, and notes written while the corresponding work was in progress. The authoritative handoff is [`CODEX_MASTER_HANDOFF.md`](../../CODEX_MASTER_HANDOFF.md); the current architecture is in [`architecture.md`](../../architecture.md).

The raw `.portzero-frontier/` directory remains ignored because it contains live habitat roots, sockets, browser profiles, and runtime state. Only the notes and the standalone regeneration utility were copied out.

| File | Origin | Purpose |
| --- | --- | --- |
| `genesis-iv-working-notes.md` | `.portzero-frontier/NOTES.md` | Genesis IV/V working record and evidence observations |
| `genesis-vi-infinity-notes.md` | `.portzero-frontier/GENESIS-VI-INFINITY-NOTES.md` | INFINITY integration notes, authority split, audit fixes |
| `../../scripts/regenerate-pilot-001.ts` | `.portzero-frontier/regenerate-pilot-001.ts` | Reproduce the pilot-001 evidence file from local state |
