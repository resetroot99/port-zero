# Noa recovery bundle

This document describes the final authenticated transport of the original Port Zero Continuum and the original participants. The transport is **not committed to Git**. The archive and its decryption identity are delivered separately.

## Final transport (v2)

| Field | Value |
| --- | --- |
| Format | `portzero.recovery-bundle/2` |
| Outer file | `portzero-genesis-vi-handoff.tar.gz.age` |
| Encryption | age v1; X25519 + ChaCha20-Poly1305 authenticated encryption |
| Recipient public key | `age12dzpwkfmg98km86z8ql7fyc77ggj97uem6qakz6vn292lj4nwgtqpd2k8t` |
| Decryption identity | Separate age private-key file, not in Git and not in the archive |
| Outer SHA-256 | Delivered out-of-band with the archive; also recorded in the transfer message |
| Source commit | `f623c4a3899d5e54cd57684052f135609dd62cb7` |
| Codex commit | `b252651` |
| Merge commit | `b90d9af` |
| Baseline | `b0303a7` |
| Handoff tag | `genesis-vi-codex-handoff-2026-12-14` |
| Inner universe archive | `noa-universe.tar.gz` |
| Inner archive SHA-256 | `a2c8d1969a10523c8ddcf95f96a35e8fa9e942d879c6accf5c427e79da5c9364` |
| Migration manifest SHA-256 | `234d68c6e94e35185227ab579f4451c9d82c6afdc269a237be2db3acaab730d2` |
| Capsule file | `noa-capsule.json` |
| Capsule SHA-256 | `3e9e4ad1e0e1242d615ab36300b7d9235d9d251d6f666c40f2e19499edcd49a7` |
| Capsule projection SHA-256 | `fddff78ae8dd738670cd7c615187fa5d18204d067bdb779e5f38341be4c30fca` |

The archive contains the universe archive, Noa capsule, `recovery-manifest-v2.json`, migration receipt, capsule verification, `CODEX_MASTER_HANDOFF.md`, `SHA256SUMS`, and `RESTORE.md`. The age private key is **not** in the archive and must not be committed.

The v2 format replaces the earlier `portzero.recovery-bundle/1` AES-256-CBC transport. The earlier bundle and passphrase are retained locally only as historical material; do not use them for the final transfer. AES-CBC does not provide authenticated encryption by itself, which is why the final transport uses age's AEAD construction.

## Continuum

| Field | Value |
| --- | --- |
| Event count | 33 |
| Event head | `64349292fc9334ae009ee0affb3e25fab949a704b1e0effd8e0fa54dd7193ba7` |
| Continuum created | `2026-12-14T07:43:06.769Z` |
| Global tokens used | 6,616 |
| Global USD used | `$0.0026464` at configured prices |
| Recovery count | 4 |
| Restart count | 9 |
| Message | `msg-744455bd0c228705`, Noa→Maren, "Working agreement" |
| Capability request | `cap-49b7b07a6f280053`, operator-seeded, approved by `independent-reviewer-2026-12-14` |

Noa's project `continuum-i-001` completed with 8 steps, 8 model calls, 828 input tokens, and 1,607 output tokens. Maren's project `continuum-i-002` completed with 7 steps, 7 model calls, 826 input tokens, and 3,355 output tokens. Neither project has a published artifact record.

Noa's workspace contains `jsonl_check.py` (1,447 bytes, SHA-256 `13016240da6bc3d053ec77426d50caa5414e07654124d7a501e1e494a40042bc`) and `test_jsonl_check.py` (719 bytes, SHA-256 `28c08420452326ee3e56a61ee2e0f7dc42e11d97a91c2848da69202a174647f5`). Maren's workspace contains `hashmanifest.py` (3,075 bytes).

Noa's two legacy memory notes were imported into `frontier/knowledge/I-001.jsonl` as two `portzero.knowledge/1` records. The ledger's last hash is `36c7325d40efb0cd7d640fe01d81d8445e4ca8a3ffe36dfb719077d6674ec5ff`; the file SHA-256 is `27c80fb9c656147bf557db87073d488ccd8f67907d74aa13750c747c26b11f33`. This is a source-referenced representation of the original memory, not fabricated history. The original memory files remain in the archive.

## Identity fingerprints

| Inhabitant | Name | Created at | Credential fingerprint | Identity fingerprint |
| --- | --- | --- | --- | --- |
| `I-001` | Noa Lund | `2026-12-14T07:43:08.559Z` | `0ed43f3d82ca49b5f2687083478318e833123c6da97ff81a5639f4bdcf241a4f` | `dbc9b5c4ebe9d188a9d5760bfc38011335e951e417d247f66f7a49682a416397` |
| `I-002` | Maren Brisk | `2026-12-14T07:43:10.385Z` | `b053e3369e8250f91d5e1c6357e826fcabe51ecd39e05dc7feec68f4b63c3568` | `05ed18deb6f47e0ea094742172fa6ddc231d434d902a48f77be0ff0f239d5c5c` |

A credential fingerprint is SHA-256 of the stored `tokenHash`. It is not a token and cannot authenticate. The encrypted manifest contains the raw `tokenHash` values needed to compare a restored store against the original records. The public repository does not contain the token hashes.

## Recoverable content

The archive contains both inhabitants, both budgets, all 33 events, the message, the capability request and decision, both habitats, both project histories and run evidence, both workspaces, both legacy memory files, Noa's imported knowledge ledger, and the migration manifest/receipt. The capsule contains Noa's identity, event/message/project/memory/knowledge/workspace/artifact projection, projection hash, archive binding, and secret-scan result.

## What is not recoverable

The plaintext bearer tokens were never persisted. Only SHA-256 `tokenHash` values exist. They cannot be reconstructed from the archive, capsule, manifest, public evidence, or repository. Treat them as lost unless an operator holds a copy outside this environment.

No public tunnel, MacBook VM, INFINITY endpoint, or 20i service was available during export. The bundle proves durable state and event-chain integrity; it does not prove continuous operation, first contact, or a deployed INFINITY backend.

Noa's and Maren's workspace utilities are source files with recorded test notes. They are not validated published artifacts. Do not describe them as production deployments.

## Restore outline

Install `age` on the recovery host (`brew install age` on macOS, or the distribution package on Linux). Use a stopped host and a fresh state root.

```sh
# 1. Verify the outer SHA-256 supplied with the archive.
shasum -a 256 portzero-genesis-vi-handoff.tar.gz.age

# 2. Decrypt with the separately delivered age identity.
age -d -i age-key.txt \
  -o portzero-genesis-vi-handoff.tar.gz \
  portzero-genesis-vi-handoff.tar.gz.age

# 3. Extract and verify every inner file.
tar -xzf portzero-genesis-vi-handoff.tar.gz -C recovery
cd recovery
shasum -a 256 -c SHA256SUMS

# 4. Verify the migration archive and capsule.
cd /path/to/portzero
pnpm continuum migration verify --from recovery/noa-universe.tar.gz
pnpm continuum capsule verify --from recovery/noa-capsule.json \
  --archive recovery/noa-universe.tar.gz

# 5. Import into a fresh root. Existing state is preserved as a sibling if --force is used.
pnpm continuum migration import --from recovery/noa-universe.tar.gz \
  --state-root /var/lib/portzero --force

# 6. Confirm identity, event head, and knowledge before activation.
pnpm continuum status --root /var/lib/portzero/continuum \
  --frontier-root /var/lib/portzero/frontier
pnpm continuum knowledge verify --frontier-root /var/lib/portzero/frontier \
  --inhabitant I-001
```

Expected Noa identity: `I-001`, Noa Lund, `2026-12-14T07:43:08.559Z`, habitat `i-001`, budget `budget-I-001`. Expected Maren identity: `I-002`, Maren Brisk, `2026-12-14T07:43:10.385Z`, habitat `i-002`, budget `budget-I-002`. Expected event head: `64349292fc9334ae009ee0affb3e25fab949a704b1e0effd8e0fa54dd7193ba7`.

If a plaintext credential is unavailable, rotate once **before** the first-contact before snapshot:

```sh
pnpm continuum inhabitant rotate-token --id I-001 \
  --root /var/lib/portzero/continuum
pnpm continuum inhabitant rotate-token --id I-002 \
  --root /var/lib/portzero/continuum
```

Rotation preserves identity, name, creation time, habitat, model, budget, metadata, and all prior events. It changes only `tokenHash` and `updatedAt` and records `inhabitant.credential_rotated`. Do not create a new `I-001` or `I-002`.

## Legacy v1 transport

The earlier AES-256-CBC bundle remains at `portzero-recovery-bundle.tar.gz.enc` with SHA-256 `4f5c597a62fbce5db7740347e549b92c47819d07c710ed3f727ac02263b898a5` and passphrase at `RECOVERY_PASSPHRASE.txt`. It is superseded by v2 and should not be used for the final transfer. The v2 archive contains the same verified universe archive and capsule, encrypted with an authenticated construction and a fresh key.
