# The Hidden Architecture of Creation

The local continuation extends the tested P2 journal, the P3 Interpreter and the P5 Equilibrium prototype. It preserves the Covenant, pinned v1 and v2 geography, Record 019, the seven tones and glyphs, and the Eclipse progress. The private master plan holds the source register for all twelve archetypes. The player-facing build uses original fiction and mechanics.

## Milestone sequence

| Milestone | Executable result | Boundary |
| --- | --- | --- |
| A · Civilization | Equilibrium settlements replay harvest cycles and demographic changes from the original restoration. Each reached epoch applies the selected investment and later arrivals. Food storage and power compete for finite alloy. Physical storehouse and power indicators follow the ledger. | The simulation has aggregate households, bounded migration and two institutions with competing projects. It runs locally and models a limited economy. |
| B · Stillwater Refuge | Walk to the local exchange and compare the chamber's hours with outside years. Wake the residents, reload, retry an obsolete transit chit and choose a consented outcome. Equilibrium receives four residents or a copy of the Stillwater archive. | An authored procedural overlay uses a local time rule and two historical snapshots. More languages, governments and independent NPC schedules remain open. |
| C · The Two Currents | Follow the freight record after Stillwater. Inspect the halted ferry, cross-check the dated transfer ledger and inspect the preserved cargo. An initial witness account remains unverified until evidence changes the interpretation. An optional shipment changes the settlement stores once. | The reusable prerequisite graph supports independent evidence order and proof-gated effects. The transport investigation is the first graph. |
| D · Authoritative continuity | A connected prototype imports v1–v5 journals, replays an append-only stream and shares a research expedition across authenticated clients. | [The Living Intelligence](LIVING_INTELLIGENCE.md) records the verified commands and production gates. |
| E · Intelligent expansion | A generated Private Forge trial plays in isolation. The typed provider, fallback and reviewed local catalog are executable. | [The Living Intelligence](LIVING_INTELLIGENCE.md) records the remaining live inference and content gates. |

## Simulation contracts

Equilibrium matures after the existing four crossings. Two subsequent linked crossings advance one civilization epoch. The pure replay reduces integer food, alloy, demographics, technology and accepted interventions. It stops at 96 epochs per settlement and keeps at most 128 intervention events across the browser-local profile. No background renderer, network request or device wall clock is needed to replay a settlement. Trade is represented by a conserved allocation from the one verified cargo delivery. A full store accepts only what fits.

Stillwater and the ferry use the matching Veil 4 and Veil 6 branch with stable overlay sites. Two local clocks compare dated events. The temporal rules keep paired facts while the timeline advances. A checked plate makes existing chamber details readable. The traveler’s knowledge changes the observation, with the same base address, visibility-independent collision and underlying world. The clue requirements for the ferry are a directed graph separate from the witness's opinion. The decision to send the freight requires all three evidence events and links back to the settlement write.

Journal v5 keeps v1–v4 keys and their checkpoints for rollback. The decoder rejects reordered evidence, impossible allocations and outcome events without matching history. Refuges and the ferry are playable outside the main authored Journey. Private Forge has no civil-history writer. The current scope leaves public history, independent agents, qualified cultural review and physical-device verification open.

### Local constitution contract v1

The Covenant decoder validates the identity, fixed Origin and motif before opening its journal. Settlement decisions carry their crossing and address. Refuge and cargo consequences must match the accepted observation that caused them. A witness's suspicion cannot unlock a route or move resources. Player actions may leave a foundry dormant, decline awakening or stop the freight investigation while keeping ordinary passages available. Draft validation has no permission to change these rules or write the journal. A change to the reducer or evidence rules requires a versioned compatibility fixture before it can replay an established journal.

## Reproduction and rollback

```sh
npm test --prefix spikes/infinity-combat-lab
node --expose-gc spikes/infinity-core/civilization-benchmark.mjs
node --expose-gc spikes/infinity-core/frontier-benchmark.mjs 1
node --expose-gc spikes/infinity-core/frontier-benchmark.mjs 2
```

The [combined browser scenario](../../spikes/infinity-combat-lab/refuge-browser-check.mjs) reaches the three new milestones with a seed save from the prior browser build. The full Journey, Equilibrium, Eclipse and Relay Trial scenarios remain in the regression suite. For rollback, restore `INFINITY-Invisible-Flame.html` to the private preview. That version reads its previous checkpoint. Journal v5 progress stays in its separate keys and resumes when the continuation is restored.

Linux Chromium reached the final settlement with simulated touch after resettling the four residents and with mouse and keyboard after preserving their archive. Both reloaded after investigating the ferry, dispatched once and confirmed the receipt in Equilibrium. The type check, 25 prototype tests, 52 repository tests and both web builds passed. The earlier browser routes also passed, including corrupt-checkpoint recovery, Eclipse, the full Journey and Relay Trial. Generator v1 and v2 each passed 10,000 reachability cases and 500 revisits with their previous digests. At the 96-epoch cap, 3,200 replays across 32 settlements recorded P95 0.05527 ms on Linux Node. Post-collection heap started at 8,582,816 bytes and peaked at 8,927,048 bytes in those samples. The run measures the reducer without a renderer.

[Civilization benchmark](civilization-benchmark.json) · [Deterministic settlement decision](adr/0006-settlement-history.md)
