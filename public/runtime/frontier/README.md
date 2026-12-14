# Open Frontier operational evidence

This directory contains public copies of real runtime evidence from Port Zero Genesis IV. The raw records are produced by `pnpm frontier` against actual Linux habitats; they are not simulated terminal transcripts.

| File | What it records |
| --- | --- |
| `pilot-001.json` | A model-driven inhabitant that chose an objective, wrote `dirhash.py`, ran real tests, and recorded durable memory across nine steps. |
| `pilot-002.json` | A second model-driven run in which the inhabitant inspected the existing artifact, chose its own validation objective, and recorded the tested outcome. |
| `capability-probe.json` | A deterministic host probe that opened a real public page in Chromium, captured a screenshot, published an internal Node service, verified gateway discovery, and confirmed POST rejection. |
| `artifact.json` | The validated `dirhash` capability with its source hash, test record, permissions, lineage, and adoption into habitat `i-002`. |
| `dirhash.py` | The inhabitant-authored source that was hashed and adopted. |
| `browser-example-com.png` | The screenshot captured inside the habitat browser. |
| `summary.json` | A compact machine-readable index with explicit limitations. |

These pilots do not establish the 168-hour experiment, sustained 24/7 operation, certified multi-tenant isolation, external authority, or INFINITY interoperability. See `README.md` and `deploy/README.md` at the repository root for the operational boundary.
