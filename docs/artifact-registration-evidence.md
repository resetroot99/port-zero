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

The experiment is `scripts/isolated-container-project-check.ts`; its scratch
state and stopped containers remain on the local machine for inspection. It is
not a production deployment, uses no original inhabitant state, and is not
evidence of a genuine encounter. Cleanup and deployment remain paused.
