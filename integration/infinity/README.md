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

Use Node 24. Run `pnpm install --frozen-lockfile` at the repository root before running the authority tests. The continuity adapter uses the repository's Ajv dependency and published schemas. The authority stores local data under an ignored directory by default. If running the browser scenarios, install `@playwright/test` into this directory and install Chromium. See the [INFINITY milestone ledger](docs/infinity/LIVING_INTELLIGENCE.md).

## Port Zero convergence

Source reviewed on Port Zero commit `e9b58b0`. Each system retains authority over its own history and credentials.

| Boundary | INFINITY | Port Zero | Integration requirement |
| --- | --- | --- | --- |
| Identity and memory | Covenant accounts and MIRROR journey events | Continuum inhabitants and continuity packets | Scope identity to its issuer. A published packet is historical evidence. Live identity and memory need authenticated source reads. |
| History and actions | SQLite revisions and idempotent game commands | Hash-chained Continuum events and persistent messages | Keep both event stores. A future adapter must preserve source event IDs and validate direction, scope and replay. |
| World and embodiment | Version-pinned coordinates, simulation and rendering | Headless inhabitants and a civic observation surface | INFINITY owns game locations and effects. Port Zero owns inhabitant state and projects. |
| Execution and costs | Validated content proposals and a bounded Forge | Host supervision, habitats and model budgets | Start the bridge with observation. Verify isolation, quotas and recovery separately before running executable projects or granting capabilities. |
| Hosting and recovery | Node and file-backed SQLite | Existing `deploy/` package for Linux | Run as separate services with independent state directories. Exercise each recovery path before a sustained run. |

### First continuity exchange

From the repository root, build the game using the commands above. Start it with the repository's public Noa Lund record and its approved checksum.

```sh
INFINITY_PORT_ZERO_ARCHIVE=public/runtime/continuity/I-001.json \
INFINITY_PORT_ZERO_CHECKSUM=9b9a3b476813ebffef6522634fbd40616d2fa6e1f99c49ea4c062c18650c382c \
node integration/infinity/spikes/infinity-authority/server.mjs
```

Sign in to a Covenant account at `/awakening/`. Open **Port Zero archive** and select **Read inhabitant record**. The record shows the exported identity, memories, objectives, artifact metadata and causal event IDs. The source namespace and checksum distinguish it from INFINITY history. The archive opens a historical record with a timestamp.

The independent receiver validates the published continuity schema, canonical SHA-256 and the operator-approved pin. It also checks source/identity agreement, event order and artifact source hashes. It sends only an explicit display projection to the authenticated browser. The checksum verifies content against an approved export and does not establish a live identity. The receiver executes no artifacts and grants no capabilities. To disable the archive, restart with both archive environment variables unset.

### Open a live Port Zero conversation

The optional bridge opens a durable mailbox to the bound inhabitant and synchronizes their Port Zero project events. Sign in to the paired Covenant, open **Contact Noa**, and send a message. **Check for updates** refreshes the thread and project evidence. Noa's own Port Zero participant client can read the message and reply in the same thread.

Port Zero owns messages and projects. INFINITY keeps its own Covenant SQLite state plus a separate SQLite checkpoint and cache for the live relationship. The UI shows **live** when the source catches up and its supervisor reports running, **stale** when a last verified view is available during an outage or sync is still catching up, and **offline** when the remote supervisor reports stopped or the link has never synchronized. A status only describes the last check.

See [Local Genesis](../../deploy/LOCAL-GENESIS.md) for the MacBook VM and 20i setup, and the [service handoff](../../deploy/INFINITY-HANDOFF.md) for the versioned wire contract and unsimulated acceptance test.
