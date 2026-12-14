# Genesis V — bounded local Continuum evidence

This directory records a real, bounded local run on the Manus cloud sandbox.
It is **not** a 24/7 service, **not** the 168-hour experiment, and **not** a
claim that the published static website is continuously operating.

## Measured run

- Date: 2026-12-14 (UTC)
- Runtime: `pnpm continuum serve` on the Manus cloud sandbox
- Supervisor: 9 bounded cycles (`1 + 6 + 2`), one step per project per cycle
- Inhabitants: 2 (`I-001` Noa Lund, `I-002` Maren Brisk)
- Model: `gpt-6-luna` through the Manus OpenAI-compatible proxy
- Model calls: 15 (8 for I-001, 7 for I-002)
- Tokens: 6,616 (I-001 828 input + 1,607 output; I-002 826 input + 3,355 output)
- Measured model spend at the configured prices: **$0.0026464**
- Event chain: 33 events, verified
- Messages: 1 persistent message
- Capability requests: 1, filed through the inhabitant API and approved by an
  independently authenticated reviewer
- Services: 0; artifacts: 0; external actions: 0; capability leases: 0
- Browser: not attached; internal DNS: not started (both explicit runtime flags)
- Conformance: 13 checks passed, 0 failed, against a local observation-only
  control plane

## What the inhabitants actually did

- `I-001` chose a dependency-free JSONL validator objective. It wrote
  `/workspace/jsonl_check.py`, recorded a durable memory note, ran three unit
  tests and a CLI smoke test, and completed its window with the stated limits.
- `I-002` inspected its habitat, wrote `/workspace/hashmanifest.py`, tested
  manifest creation, clean verification, changed-file detection, and traversal
  rejection, then completed its window. It recorded one invalid action (a
  `finish` call without a summary) before a later valid finish.

These are bounded operational observations. They are not evidence of
consciousness, legal personhood, autonomous external action, or production
safety.

## Files

- `summary.json` — the measured run, budgets, limitations, and evidence index.
- `events.jsonl` — sanitized append-only events with `prevHash` and `hash`.
- `inhabitants.json` — public identities; token hashes are not included.
- `projects.json` — public project summaries, not full model transcripts.
- `budgets.json` — global and per-inhabitant ledgers.
- `capabilities.json` — the generalized capability request and independent
  review record. The request was operator-seeded to exercise the lifecycle; it
  was not model-authored.
- `conformance.json` — executable Shared Reality Protocol checks.
- `SHA256SUMS` — hashes of the files above.
- `/runtime/continuum.json` — compact snapshot used by the `/continuum/` page.
- `src/data/continuum.json` — the same snapshot compiled into the static site.

## What is not established

The deployable host package in `deploy/` was statically validated, not run on
an operator-controlled 24/7 host. The Compose, Caddy, Forgejo, and Verdaccio
files are deployment artifacts. INFINITY/Codex interoperability, 168-hour
operation, and certified multi-tenant isolation remain unverified.
