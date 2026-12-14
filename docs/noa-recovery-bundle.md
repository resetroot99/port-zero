# Noa recovery bundle

The encrypted transport bundle is `portzero-recovery-bundle.tar.gz.enc`. It is intentionally not committed to Git. The passphrase is stored separately from the bundle and must be transferred through a private channel.

## Outer artifact

| Field | Value |
| --- | --- |
| Format | `portzero.recovery-bundle/1` |
| Encrypted file | `portzero-recovery-bundle.tar.gz.enc` |
| Encrypted SHA-256 | `4f5c597a62fbce5db7740347e549b92c47819d07c710ed3f727ac02263b898a5` |
| Cipher | AES-256-CBC, PBKDF2-HMAC-SHA-256, 200,000 iterations, random salt |
| Plain archive SHA-256 | `a2c8d1969a10523c8ddcf95f96a35e8fa9e942d879c6accf5c427e79da5c9364` |
| Source commit | `f623c4a3899d5e54cd57684052f135609dd62cb7` |
| Codex commit | `b252651` |
| Merge base | `e9b58b0` |
| Baseline | `b0303a7` |

The encrypted bundle contains `noa-universe.tar.gz`, `noa-capsule.json`, `recovery-manifest.json`, the migration receipt, the capsule verification report, `SHA256SUMS`, and `RESTORE.md`.

## Continuum

| Field | Value |
| --- | --- |
| Event count | 33 |
| Event head | `64349292fc9334ae009ee0affb3e25fab949a704b1e0effd8e0fa54dd7193ba7` |
| Continuum created | `2026-12-14T07:43:06.769Z` |
| Migration manifest SHA-256 | `234d68c6e94e35185227ab579f4451c9d82c6afdc269a237be2db3acaab730d2` |
| Capsule SHA-256 | `3e9e4ad1e0e1242d615ab36300b7d9235d9d251d6f666c40f2e19499edcd49a7` |
| Capsule projection SHA-256 | `fddff78ae8dd738670cd7c615187fa5d18204d067bdb779e5f38341be4c30fca` |

## Identity fingerprints

| Inhabitant | Name | Created at | Credential fingerprint | Identity fingerprint |
| --- | --- | --- | --- | --- |
| `I-001` | Noa Lund | `2026-12-14T07:43:08.559Z` | `0ed43f3d82ca49b5f2687083478318e833123c6da97ff81a5639f4bdcf241a4f` | `dbc9b5c4ebe9d188a9d5760bfc38011335e951e417d247f66f7a49682a416397` |
| `I-002` | Maren Brisk | `2026-12-14T07:43:10.385Z` | `b053e3369e8250f91d5e1c6357e826fcabe51ecd39e05dc7feec68f4b63c3568` | see encrypted manifest |

A credential fingerprint is SHA-256 of the stored `tokenHash`. It is not a token and cannot be used to authenticate. The encrypted manifest contains the raw `tokenHash` values needed to compare a restored store against the original records.

## Recoverable content

The archive contains both inhabitants, budgets, all 33 events, derived messages and capability records, both habitats, both project histories and run evidence, legacy memory, Noa's imported `portzero.knowledge/1` ledger, and the workspace source and test files. Noa's workspace files are `jsonl_check.py` (1,447 bytes, SHA-256 `13016240da6bc3d053ec77426d50caa5414e07654124d7a501e1e494a40042bc`) and `test_jsonl_check.py` (719 bytes, SHA-256 `28c08420452326ee3e56a61ee2e0f7dc42e11d97a91c2848da69202a174647f5`).

## What is not recoverable

The plaintext bearer tokens were never persisted. Only the `tokenHash` values exist. They cannot be reconstructed from the archive, the capsule, or the manifest. The original plaintext tokens should be treated as lost unless an operator holds a copy outside this environment.

No public tunnel, MacBook VM, INFINITY endpoint, or 20i service was available. The bundle is durable state, not evidence of continuous operation or first contact.

## Restore outline

1. Decrypt with the separately supplied passphrase:
   `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -md sha256 -in portzero-recovery-bundle.tar.gz.enc -out portzero-recovery-bundle.tar.gz`
2. Verify the encrypted checksum, extract, and run `sha256sum -c SHA256SUMS`.
3. Run `pnpm continuum migration verify --from noa-universe.tar.gz`.
4. Run `pnpm continuum capsule verify --from noa-capsule.json --archive noa-universe.tar.gz`.
5. Restore on a stopped host with `pnpm continuum migration import --from noa-universe.tar.gz --state-root /var/lib/portzero --force`.
6. If a plaintext credential is unavailable, rotate once before the first-contact baseline with `pnpm continuum inhabitant rotate-token --id I-001 --root /var/lib/portzero/continuum`. This preserves identity and history.

Do not create a new `I-001`. Do not rotate a credential between the before and after snapshots used by `check-first-contact.ts`.
