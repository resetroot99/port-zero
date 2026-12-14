# The Living Intelligence

The first connected expedition spans Equilibrium and Stillwater. A player-approved browser checkpoint becomes the starting state of a Covenant account. The Interpreter commissions a survey, the web game renders the signal at the settlement, and the traveler compares two clocks at the refuge. The committed discovery appears in MIRROR with provenance. Lumen can link it to that traveler's earlier chamber visit.

## Play

Open the web preview at `/awakening/`. The original Awakening remains playable without an account. Once at a frontier checkpoint, open **Covenant account** and approve uploading that browser journey. Save the generated recovery key to resume the connected Covenant in another browser. The preview host has a separate workspace sign-in.

With a mature Equilibrium restoration, ask **What happened to Equilibrium?**, **Talk to Lumen**, or **Propose a survey** in the Interpreter. Approve the survey, refresh the other client, and approach the ring at the foundry. Follow the signal, walk to the chamber, and compare the clocks. Ask about journey history to find the discovery. Select and approve an interest under **Expedition interests** for an optional route. Inspect or delete it from the same panel. **Forge trials → Enter a generated trial** opens an isolated trace and return sequence.

## Architecture

```mermaid
flowchart LR
  Local["Local Journey and checkpoint"] -->|Approved import| HTTP["HTTP and MCP"]
  Web["Web and field controls"] <-->|Scoped requests| HTTP
  Interpreter["Compatible conversational client"] <-->|MCP| HTTP
  HTTP --> Authority["Covenant and command validation"]
  Authority --> Core["Pinned manifests and simulation"]
  Authority --> History["SQLite checkpoint and append-only events"]
  HTTP --> Mirror["MIRROR and Lumen"]
  History --> Mirror
  HTTP --> Director["Optional expedition director"]
  Director --> Core
  Director --> Imprint["Separate IMPRINT record"]
  HTTP --> Forge["Private Forge validation"]
  Provider["Optional structured proposal provider"] --> Forge
  Core --> Forge
  Forge -->|Authorized exact review| Catalog["Immutable local catalog"]
```

The account pins Covenant identity, addresses and generator version. Existing v1–v5 journal formats enter through the same decoder. Historical memories carry the original import event and its provenance. The writer checks the account, command, current destination, revision, confirmation and idempotency before appending an event. Lumen cites recorded evidence and can suppress hints. IMPRINT stores enumerated preferences separately from journey history.

Forge accepts two existing frontier compositions. It validates world pins, permitted capabilities, objective reachability and safe return. When a proposal fails, it falls back deterministically. A model receives the region pin and a bounded schema. The web trial isolates objective and movement progress. An editor configured by account ID can publish the exact reviewed digest to an immutable local catalog, separate from established geography and journey events. The preview has no editor configured.

## Milestone ledger

| Milestone | Verified capability | Remaining gate |
| --- | --- | --- |
| D | Recovery-key sign-in, v1–v5 import, isolated accounts, transactional writes, directed travel, research and replay. Two browser contexts share a discovery. | Production recovery and credential revocation, finer permissions, broader inventory and civilization mutations, general offline reconciliation and production persistence operations. |
| F | Deterministic memory of Equilibrium, Stillwater and the ferry. Lumen distinguishes incomplete evidence and links the new survey to a previous event. | Indexed retrieval for larger streams, richer relationship state and broader grounded conversation. |
| G | Authenticated local Streamable HTTP, tool discovery, structured reads, explicit web approval and a consequential research operation. Short questions work in the compatible web client. | Hosted OAuth, verified ChatGPT connection, supported app components, broader tools and voice. |
| H | Approved preferences, inspection and deletion. Optional routes vary by interest within the pinned map. | Persistent adaptive hypotheses, broader templates and external profile handoff. |
| E | Validated provider contract, deterministic fallback, playable trial, local publication and rejected invalid proposals. | Live inference and cost evidence, richer proposals, scheduled operations and gameplay analyst. |
| I | Walkable temporal survey and isolated multi-objective Forge trial. | Interacting combat abilities and equipment in the new expedition, presentation and unfamiliar-player testing. |
| J | Existing Origin and Covenant remain playable. | Customizable sanctuary and resource-validated GENESIS construction. |
| K | Chromium mouse, keyboard and emulated portrait touch. | Physical iPhone, native lifecycle, authentication and performance. |

## Reproduce

```sh
npm test
npm run check --prefix spikes/infinity-combat-lab
npm test --prefix spikes/infinity-combat-lab
npm run build --prefix spikes/infinity-combat-lab
node --test --test-isolation=none spikes/infinity-authority/*.test.mjs
node --expose-gc spikes/infinity-core/frontier-benchmark.mjs 1
node --expose-gc spikes/infinity-core/frontier-benchmark.mjs 2
node spikes/infinity-authority/server.mjs
```

Node 24 supplies SQLite. The application binds locally to port 3108 by default and serves `/awakening/`. Set `INFINITY_DB` to a private writable path. For a private HTTPS reverse proxy, set the exact `INFINITY_PUBLIC_ORIGIN`. The [browser evidence script](../../spikes/infinity-authority/connected-browser-check.mjs) starts a loopback service and uses a temporary SQLite file. Set `QU4RTER_CHROMIUM` to use an installed Chromium and `INFINITY_CONNECTED_CAPTURES` to save screenshots and video. Playwright needs its FFmpeg package for recording. [Authority decision and rollback](adr/0007-covenant-authority.md)

## Evidence

The Linux baseline passed 25 prototype and 52 repository tests. All five Chromium scenarios passed against the updated build, including keyboard and touch Awakening, Refuge, Eclipse, Foundry and Relay Trial. Baseline Refuge and Foundry passed on retry after initial interaction timeouts. The connected suite passed 27 tests. Its separate browser scenario exercised a v5 import, real MCP research, 390 × 844 emulated touch, the archive callback, approved interest changes and isolated Forge play. Both generator versions preserved their checked-in digests with 10,000 reachability checks, 500 revisits and 10,000 streamed transitions each.

The civilization benchmark recorded P95 0.047 ms across 3,200 replays of 32 settlements. Peak sampled post-collection JavaScript heap was 8.92 MB. A one-account SQLite benchmark recorded P95 33.4 ms over 1,000 serial commits and 36.8 ms for snapshots at the end of that stream, with a 0.53 MB post-collection JavaScript heap increase. The samples exclude native memory and renderer performance. One Architect run accepted 10,000 deterministic drafts per generator with a maximum verified route of 27 grid steps. Provider tests used injected fixtures. Live inference was unavailable.

The web build emitted a 107 KB minified entry bundle and a 1.08 MB dynamically imported Babylon renderer. Vite flagged the renderer size. The standalone build uses the Canvas2D path. Physical-device frame time and memory remain unmeasured.

Protocol tests exercise current 2026-07-28 and legacy 2025-11-25 MCP transport. A compatible local client demonstrates the cross-client behavior. A ChatGPT deployment needs hosted OAuth discovery, audience validation and testing in the intended host. [Current MCP transport](https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http) · [ChatGPT app authentication](https://developers.openai.com/apps-sdk/build/auth)
