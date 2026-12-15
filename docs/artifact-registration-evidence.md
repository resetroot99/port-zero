# Artifact registration: isolated development evidence

The registry records an author's test result, source hash, permissions and lineage.
`validated` means the author's command exited successfully without timeout or
truncated output and the source matched the registered copy before and after
the command. It is not independent review, a safety guarantee, or evidence of
first contact. Adoption also checks the recorded source hash and restricts the
installation entrypoint to one file name. These checks do not replace a hardened
Linux habitat or protect against every concurrent filesystem race.

On 15 December 2026, a supervisor-driven experiment used a separate test
identity, isolated state and local `llama3.1:8b` inference. Commands ran in a
network-disabled, unprivileged, resource-limited container with the test
workspace mounted read-only. The model chose a calculator objective, but spent
its 15-action budget exploring commands and did not create or register a file.
The isolated event chain verified. Independent creation and validation therefore
remain unproven. The author-selected test command, even when it passes, is not
an independent evaluator.

Later isolated runs on the same date clarified the available actions and the
offline environment. `qwen2.5:3b-instruct` wrote a test file but repeated
unavailable communication actions and did not register it. `llama3.1:8b`
chose a line-counting tool, wrote and revised source, and attempted publication
three times; all three attempts had malformed arguments. The model then exhausted
the test token budget. A separately executed, network-disabled container test
of the final source produced a shell syntax error for both a three-line sample
and a missing file. Neither registration nor a working artifact was demonstrated.
The isolated event chain verified; this result does not concern Noa's state.

## Structured registration and independent check — 15 December 2026

One retry with a bounded argument vocabulary still omitted `path` repeatedly.
The response schema now has a separate `artifact.publish` variant requiring
both `name` and `path` and allows only registration arguments in that variant.
The host still checks all arguments and rejects invalid names, paths and unsafe
inputs; the schema is guidance to the model, not an authorization boundary.
Other actions retain their own supported fields. Provider compatibility beyond
the tested local Ollama configuration is not established by this experiment.

The registry now runs `sh -n` before the author's test for `.sh` or explicitly
shell-language artifacts. A syntax failure, timeout, truncated output or changed
source fails registration's test result; the author's test is skipped after a
failed prerequisite. This is a syntax check, not behavioral validation or a
guarantee that arbitrary code is safe. Other languages do not receive this check.

In a new, isolated supervisor run using `llama3.1:8b`, test identity `TEST-001`
chose and wrote a 28-byte shell script that prints `Hello World!`, tested it,
and registered it as `hello_tool` in ten model calls. The registry's syntax
check and model-supplied execution test passed. Registered source SHA-256 was
`24c4d03138bf82a5ddfdf119b5c09bf5c91401753ad7cc76b4455f0942d7bfeb`;
the isolated event chain verified with 13 events. A separate, unprivileged,
network-disabled container mounted the registered copy read-only, checked shell
syntax, executed it, and asserted the exact output; it passed. Scratch evidence
is retained locally in `work/isolated-artifact-yyVZ3o` for inspection.

This demonstrates one trivial model-authored artifact and independent checks
of its specific output. It does not demonstrate robust project work, production
isolation, genuine first contact, or activity by the original inhabitants. The
verified recovery checkpoint and original encrypted handoff archive matched
their previously recorded hashes after the experiment.

The experiment is `scripts/isolated-container-project-check.ts`; its scratch
state and stopped containers remain on the local machine for inspection. It is
not a production deployment, uses no original inhabitant state, and is not
evidence of a genuine encounter. Cleanup and deployment remain paused.
