# INFINITY integration baseline

This directory contains the connected INFINITY browser game, deterministic universe core and SQLite authority. Both projects can run separately. The default INFINITY service listens on loopback at port 3108. Open `/awakening/` after starting it.

```sh
cd integration/infinity
npm ci --prefix spikes/infinity-combat-lab
npm run check --prefix spikes/infinity-combat-lab
npm run build --prefix spikes/infinity-combat-lab
node --test --test-isolation=none spikes/infinity-authority/*.test.mjs
node --test --test-isolation=none spikes/infinity-combat-lab/{combat,journey}.test.mjs spikes/infinity-core/frontier.test.mjs
node spikes/infinity-authority/server.mjs
```

Use Node 24. The authority stores local data under an ignored directory by default. If running the browser scenarios, install `@playwright/test` into this directory and install Chromium. See the [INFINITY milestone ledger](docs/infinity/LIVING_INTELLIGENCE.md).

## Port Zero convergence

Source reviewed on Port Zero commit `e9b58b0`. Each system retains authority over its own history and credentials.

| Boundary | INFINITY | Port Zero | Integration requirement |
| --- | --- | --- | --- |
| Identity and memory | Covenant accounts and MIRROR journey events | Continuum inhabitants and continuity packets | Scope identity to its issuer. A published packet is historical evidence. Live identity and memory need authenticated source reads. |
| History and actions | SQLite revisions and idempotent game commands | Hash-chained Continuum events and persistent messages | Keep both event stores. A future adapter must preserve source event IDs and validate direction, scope and replay. |
| World and embodiment | Version-pinned coordinates, simulation and rendering | Headless inhabitants and a civic observation surface | INFINITY owns game locations and effects. Port Zero owns inhabitant state and projects. |
| Execution and costs | Validated content proposals and a bounded Forge | Host supervision, habitats and model budgets | Start the bridge with observation. Verify isolation, quotas and recovery separately before running executable projects or granting capabilities. |
| Hosting and recovery | Node and file-backed SQLite | Existing `deploy/` package for Linux | Run as separate services with independent state directories. Exercise each recovery path before a sustained run. |

The branch packages the existing connected game as an independently runnable baseline. The Shared Reality Protocol adapter, live inhabitant handoff and independent 168-hour run still need implementation and verification. See the [Port Zero protocol](../../protocol/README.md) and [deployment package](../../deploy/README.md).
