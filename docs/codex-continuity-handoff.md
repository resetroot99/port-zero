# Codex continuity handoff

This handoff accompanies the authenticated recovery transport prepared on 2026-12-14. It is written for Codex's local deployment and INFINITY integration. The encrypted archive, its age private key, and any plaintext inhabitant credential are intentionally **not** committed to Git.

## Source points

| Item | Value |
| --- | --- |
| Manus integration commit | `b90d9af` — merge of Codex `b252651` into the `b0303a7` baseline |
| Codex branch head | `b252651` — "Add guest installation and first-contact evidence checks" |
| Codex merge base | `e9b58b0` |
| Handoff tag | `genesis-vi-codex-handoff-2026-12-14` — final documentation and archival commit |
| Final transport | `portzero-genesis-vi-handoff.tar.gz.age`, format `portzero.recovery-bundle/2` |
| Transport encryption | age v1 X25519 + ChaCha20-Poly1305; fresh recipient `age12dzpwkfmg98km86z8ql7fyc77ggj97uem6qakz6vn292lj4nwgtqpd2k8t` |
| Continuum schema | `portzero.continuum/1`, `portzero.inhabitant/1`, `portzero.continuum-event/1`, `portzero.message/1`, `portzero.capability-request/1`, `portzero.budget/1` |
| Frontier schema | `portzero.frontier/1`, `portzero.frontier-artifact/1` |
| Knowledge schema | `portzero.knowledge/1` |
| Migration schema | `portzero.migration/1`, `portzero.migration-manifest/1`, `portzero.migration-receipt/1` |
| Capsule schema | `portzero.inhabitant-capsule/1` |
| Historical packet | `public/runtime/continuity/I-001.json`, canonical checksum `9b9a3b476813ebffef6522634fbd40616d2fa6e1f99c49ea4c062c18650c382c` |
| Recovery archive SHA-256 | `a2c8d1969a10523c8ddcf95f96a35e8fa9e942d879c6accf5c427e79da5c9364` |
| Final encrypted archive SHA-256 | Delivered separately with the transport; not stored in Git |

See [the public recovery manifest](noa-recovery-bundle.md) for the full checksum and fingerprint table. The encrypted archive and its age identity are kept outside Git.

The historical packet is a Genesis II export. Its approved checksum is the canonical JSON checksum of the packet with the `checksum` field removed, **not** the SHA-256 of the packet file. The file SHA-256 is `40d51643df48bbf329705a8aba7509492763bf4450c0cf725d910c3f0230a6fc`. Codex's `port-zero.mjs` already validates the canonical convention. The packet is a separate historical record and must never be used to create or overwrite the live 33-event Continuum identity.

## Original participants and state

Both original participants are recoverable in the encrypted archive. No replacement identity is needed.

| Field | Noa | Maren |
| --- | --- | --- |
| Inhabitant id | `I-001` | `I-002` |
| Name | Noa Lund | Maren Brisk |
| Created at | `2026-12-14T07:43:08.559Z` | `2026-12-14T07:43:10.385Z` |
| Habitat | `i-001` | `i-002` |
| Budget | `budget-I-001` | `budget-I-002` |
| Model at creation | `manus-proxy/gpt-6-luna` | `manus-proxy/gpt-6-luna` |
| Credential fingerprint | `0ed43f3d82ca49b5f2687083478318e833123c6da97ff81a5639f4bdcf241a4f` | `b053e3369e8250f91d5e1c6357e826fcabe51ecd39e05dc7feec68f4b63c3568` |
| Identity fingerprint | `dbc9b5c4ebe9d188a9d5760bfc38011335e951e417d247f66f7a49682a416397` | `05ed18deb6f47e0ea094742172fa6ddc231d434d902a48f77be0ff0f239d5c5c` |

The Continuum has 33 events and event head `64349292fc9334ae009ee0affb3e25fab949a704b1e0effd8e0fa54dd7193ba7`. It contains one message (`msg-744455bd0c228705`, Noa to Maren, "Working agreement") and one approved capability request (`cap-49b7b07a6f280053`, operator-seeded rather than model-authored). Noa's completed project is `continuum-i-001`; its workspace contains `jsonl_check.py` and `test_jsonl_check.py`, with recorded test evidence and two durable legacy memory notes imported into the hashed knowledge ledger.

### What is recoverable

The encrypted archive contains the full Continuum store, both inhabitants and budgets, all events and derived records, the full frontier state, both habitats, both project histories and run evidence, both workspaces, legacy memory, the new `portzero.knowledge/1` ledger for Noa, and every recorded artifact. The capsule projection contains Noa's identity, event history, project, messages, capability request, memories, knowledge, workspace hashes, and artifact hashes. The archive also includes the manifest with per-file hashes and the migration receipt checks.

### What is lost

The plaintext bearer tokens for both inhabitants were never persisted by the Continuum. Only SHA-256 `tokenHash` values exist. The original plaintext tokens cannot be recovered from the archive, and no claim is made that they can. A local operator must either use an existing token if one is held outside this environment, or perform the identity-preserving rotation documented below. The rotation changes only the credential digest; it does not create a new inhabitant, change `createdAt`, or reset history. The historical Genesis II continuity packet is a separate export and does not contain the live 33-event credential.

No MacBook VM, INFINITY endpoint, public tunnel, or 20i service was available during this export. The archive proves durable state and event-chain integrity; it does not prove that any runtime has operated continuously.

## Merge and semantic compatibility

The Codex merge was resolved at `b90d9af` as a union, not by discarding either side:

- `src/continuum/store.ts` keeps the human-message methods and accepts `thread?: string` in `listMessages`.
- `src/continuum/control-plane.ts` keeps both the model-provider/resource/wake options and the INFINITY relay identity, `readOnly`, and relay validation.
- All 161 tests in 28 files passed immediately after that merge, with zero Astro diagnostics.

Two semantic differences require care:

1. **Visitor event type.** The INFINITY relay path uses `store.createMessage`, which emits `message.sent` with the relay as actor. That is the path `deploy/local/check-first-contact.ts` expects. Direct SRP human messages use `store.createHumanMessage` and emit `human.message_received`. A direct-human first contact therefore needs either a checker that accepts both event types or an adapter that records the SRP message through the INFINITY relay path. Do not silently rewrite one event type into the other.
2. **Credential timing.** `check-first-contact.ts` requires the before and after snapshots to have the same `tokenHash`. Rotate a lost credential **before** taking the before snapshot. Never rotate it during the first-contact run.

The INFINITY reply path (`answerInfinityMail`) emits `participant.reply.generated` before the deterministic reply message and uses `reply-<visitorMessageId>` as the request id. The checker's deterministic reply id is `msg-` plus SHA-256 of `JSON.stringify([inhabitantId, "reply-" + visitorMessageId])`; this matches `store.messageForRequest` for the relay path.

## Restore procedure

Use a stopped host. Do not restore over a running universe.

```sh
# 1. Verify the outer checksum supplied with the transport.
shasum -a 256 portzero-genesis-vi-handoff.tar.gz.age

# 2. Decrypt with the separately delivered age identity.
age -d -i age-key.txt \
  -o portzero-genesis-vi-handoff.tar.gz \
  portzero-genesis-vi-handoff.tar.gz.age

# 3. Extract and verify every inner file.
tar -xzf portzero-genesis-vi-handoff.tar.gz -C recovery
cd recovery && shasum -a 256 -c SHA256SUMS

# 4. Verify the migration archive before touching a target directory.
cd /path/to/portzero
pnpm continuum migration verify --from recovery/noa-universe.tar.gz

# 5. Verify the identity-bound capsule projection.
pnpm continuum capsule verify --from recovery/noa-capsule.json \
  --archive recovery/noa-universe.tar.gz

# 6. Restore atomically. Existing state is preserved as a sibling if --force is used.
pnpm continuum migration import --from recovery/noa-universe.tar.gz \
  --state-root /var/lib/portzero --force

# 7. Confirm identity and event head before activation.
pnpm continuum status --root /var/lib/portzero/continuum \
  --frontier-root /var/lib/portzero/frontier
pnpm continuum knowledge verify --frontier-root /var/lib/portzero/frontier \
  --inhabitant I-001
```

Expected Noa identity: `I-001`, Noa Lund, `2026-12-14T07:43:08.559Z`, habitat `i-001`, budget `budget-I-001`. Expected event head: `64349292fc9334ae009ee0affb3e25fab949a704b1e0effd8e0fa54dd7193ba7`.

If no external token is available, rotate once before the first-contact baseline:

```sh
pnpm continuum inhabitant rotate-token --id I-001 \
  --root /var/lib/portzero/continuum
```

The command prints the new token once and records `inhabitant.credential_rotated`. It preserves the id, name, `createdAt`, metadata, habitat, model, budget, and all history. Do the same for Maren only if her credential is needed. Do not create `I-001` again.

## Local inference

`buildModelProviders` accepts a loopback endpoint at zero price, for example:

```sh
PORTZERO_MODELS_JSON='[{"id":"local","provider":"ollama","baseUrl":"http://127.0.0.1:11434/v1","model":"YOUR_LOCAL_MODEL","capabilities":["reasoning","mail"],"inputUsdPerMillion":0,"outputUsdPerMillion":0}]'
```

A non-loopback provider must declare a positive input or output price per million tokens; otherwise startup is refused before the budget ledger can be bypassed. The default provider path applies the same rule. No paid inference is used by this handoff.

## Evidence commands already run

- `pnpm check`: 0 Astro errors/warnings.
- `pnpm test`: 176 tests in 32 files at the time of this handoff.
- `node --test integration/infinity/spikes/infinity-authority/port-zero.test.mjs`: 4/4 passing against the published historical packet.
- `pnpm continuum migration verify`: archive checksum, manifest, event chain, identities, and no-reset checks passed.
- `pnpm continuum capsule verify`: projection and archive matched; 33 events, knowledge ledger verified, workspace source hashes present.

## Restore drill and checker result

The archive was restored to a disposable root and reopened with the real `ContinuumStore`. The restored state contained both inhabitants, 33 events, one message, and the same event head. A token rotation was then performed on that disposable copy: `I-001` still authenticated, retained the name `Noa Lund`, `createdAt` `2026-12-14T07:43:08.559Z`, habitat `i-001`, and budget `budget-I-001`; the store reopened with 34 events and a valid chain. No new inhabitant was created.

`deploy/local/check-first-contact.ts` was also exercised against a synthetic before/after snapshot that used the INFINITY relay reply path, a post-departure project step, and a validated artifact with a matching source hash. The checker returned `recordChecksPassed: true`. This proves the checker's mechanics, not a real first contact; no human has yet entered, left, returned, or observed independently completed work.
