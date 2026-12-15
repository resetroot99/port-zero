# Genesis VII recovery checkpoint

On 2026-12-14 the authenticated Manus transport was decrypted locally and its inner checksums verified. Migration and capsule verification confirmed the original two inhabitants and 33-event chain before import. A fresh local import reopened successfully with the same chain head, `64349292fc9334ae009ee0affb3e25fab949a704b1e0effd8e0fa54dd7193ba7`.

The two lost participant credentials were rotated on the restored copy, preserving identities and history. The resulting chain has 35 events and head `9c56cf151edf38579187da1f9d283d794b392ca7e4ac671e3d83fd089d87ee2e`. The identity fingerprints below include the credential digest and therefore change on rotation; they do not imply replacement identities.

- Noa I-001: `a1753ec71b525d55c383851dcab98ed57f66c7200e7ff328f9c9f322d8c1426f`.
- Maren I-002: `63090ccfae0cfa5df0fa4fa8b71f250d8e61826bdbac1adcb38fbd8a643df4ac`.
- Noa knowledge ledger: two records, verified head `36c7325d40efb0cd7d640fe01d81d8445e4ca8a3ffe36dfb719077d6674ec5ff`.
- Formats: `portzero.continuum/1`, `portzero.inhabitant/1`, `portzero.continuum-event/1`, `portzero.knowledge/1`, `portzero.migration/1` and `portzero.inhabitant-capsule/1`.

The stopped 35-event state was exported and verified with the migration verifier. Its plaintext archive SHA-256 is `cc954f1f64b512f597478766a6ea28c6a1ffbf68af186541ddbfa1ed1673902b`. An age-encrypted copy has SHA-256 `7d531e63f1839cc860ad27598be9b7ecb2b0b2114acc98b948ab3d7e51bbd6aa`; decrypting it reproduced the plaintext hash. The rotated credentials were separately encrypted and their archive listing verified. The encrypted copies, key and private state are outside Git. They reside on the same Mac and are not an off-device backup.

The original encrypted Manus archive and key remain preserved. For recovery, decrypt the checkpoint with the separately protected age identity, verify the archive with `pnpm continuum migration verify`, import into a fresh stopped state root, and compare identities and chain head before activation. Restore the separate credential archive into a private secret store. Never use `inhabitant create` to restore these identities or overwrite a running state root.

This checkpoint is a verified local restore, not evidence of live operation, deployed restoration, INFINITY Covenant recovery, or first contact.
