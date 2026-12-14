# Genesis VI — portable two-service deployment

This directory is the reproducible Ubuntu 24.04 package for the Port Zero
Continuum and the Codex-owned INFINITY authority. It is **tested at the
script, unit, and local-edge level**, not a claim that a particular MacBook,
VPS, 20i account, or INFINITY instance is already running, or that first
contact has occurred.

The deployment is provider-portable by design. The runtime, event chain,
habitats, memories, projects, budgets, and experiment ledger are file-based.
A host is a place to run the civilization, not the civilization itself.

## Three profiles

| Profile | Public frontend | Runtime host | Incremental hosting |
| --- | --- | --- | --- |
| **A — local-first** | 20i reseller static site | MacBook Linux VM + outbound tunnel | **$0/month** if the reseller plan already covers the domain |
| **B — 20i VPS** | 20i VPS Caddy or 20i static site | 20i unmanaged VPS | $19.99–$65.99/month list, reseller discount unverified |
| **C — hybrid** | 20i static site + DNS | interchangeable Mac/VPS worker | $0 when the Mac is the worker; VPS price only when a cloud worker is active |

20i's shared/reseller hosting **does not support Node.js** and does not provide
root, systemd, cgroup v2, network namespaces, or bubblewrap. It hosts the
static portal, domains, DNS, SSL, and public assets. It does not host this
runtime. The managed Node.js product is also unsuitable for the habitat layer
because it lacks those kernel controls.

The full evaluation, prices, sources, and compatibility matrix are in
[`docs/20i-deployment-evaluation.md`](../../docs/20i-deployment-evaluation.md).
The local-first guide is [`deploy/local/README.md`](../local/README.md). The
20i static guide is [`deploy/20i/README.md`](../20i/README.md).

## What is in the package

| Component | Authority | State |
| --- | --- | --- |
| Continuum runtime | Port Zero / Manus | Implemented, tested, installed by `install.sh` |
| SRP bridge | Shared protocol boundary | Implemented, HMAC-authenticated, loopback only |
| INFINITY backend | Codex | **Not supplied**; must be deployed independently |
| Caddy public profile | Host edge | Public TLS site, `/api/*`, private `/operator` |
| Caddy local profile | Host edge | Loopback-only `/healthz` and `/api/public/*` |
| Backups and health | Host operator | Daily archive, five-minute read-only health check |
| Migration bundle | Host operator | Checksummed export, verification, reattachment |
| Preflight | Host operator | Fails closed before inhabitants are activated |

The bridge keeps nonce, idempotency, and human-presence state. It never shares
the Continuum store or process memory, and it never becomes a canonical
database. INFINITY and the Continuum remain authoritative for their own state.

## Host requirements

Target: Ubuntu 24.04 LTS, x86_64 or aarch64, cgroup v2, systemd, root access,
and a kernel of 6.1 or newer. The package has been exercised in the Manus
Ubuntu 24.04 sandbox and at the script/unit level; it has not been exercised on
a real 20i VPS or a real MacBook VM.

| Item | Minimum | Recommended |
| --- | --- | --- |
| vCPU | 4 | 6–8 |
| RAM | 8 GiB | 12–24 GiB |
| Disk | 60 GiB | 100–200 GiB NVMe |
| Inhabitants | 1 | 2 initially, expand after testing |
| Inference | $3 hard ceiling for the first 168 hours | $3 first week, then operator-set ceiling |
| Backups | local daily archive | off-site replication plus restore drill |

A 2 GB 20i VPS is **not validated** against this floor. A 4 GB VPS is the
likely practical floor after measurement; 8 GB is safer for two inhabitants,
Chromium, backups, and INFINITY. Do not lower the preflight gate merely to fit a
cheaper plan.

The installer needs outbound HTTPS to Node.js, the npm registry, Playwright,
the model provider, and the INFINITY health endpoint. It creates privileged
network namespaces, veth pairs, iptables rules, cgroup limits, and bubblewrap
roots for the habitats. That is a hardened pilot boundary, not a certified
multi-tenant security product.

## Cost summary

Verified 20i US list prices on 2026-12-14, before tax, promotions, and any
reseller discount:

| Item | Price | Notes |
| --- | --- | --- |
| 20i reseller 25 | $19.99/month after $1 first month | Existing plan; static portal only |
| 20i VPS 2 GB | $19.99/month | Unverified for the full profile |
| 20i VPS 4 GB | $32.99/month | Likely practical floor |
| 20i VPS 8 GB | $65.99/month | Safer target; meets the 8 GiB gate |
| 20i managed Node 1 GB | $10.99/month | Not suitable for habitats |
| Cloudflare Tunnel | $0 | Free plan; requires Cloudflare DNS |
| Tailscale Funnel | $0 | Free plan; beta; `*.ts.net` URL |
| Backblaze B2 | $6.95/TB/month | About $0.70/month for 100 GB; first 10 GB free |
| Inference | $3 first week | Hard experiment ledger, not a forecast |

Configuration A's incremental hosting cost is **$0/month** if the existing
reseller plan already covers the domain. The only new recurring cost is
inference, capped at $3 for the first week, plus electricity and MacBook wear.
No 20i VPS was purchased. The reseller discount is not public and must be
checked in My20i.

## 1. Preflight before installation

From a source checkout on the candidate host:

```sh
sudo apt-get update
sudo apt-get install -y --no-install-recommends git curl ca-certificates
git clone https://github.com/resetroot99/port-zero.git /opt/portzero-src
cd /opt/portzero-src

sudo deploy/genesis-vi/preflight.sh \
  --report /var/lib/portzero/preflight-before.json
```

A diagnostic run on a non-target host must not be treated as host validation:

```sh
deploy/genesis-vi/preflight.sh \
  --json --allow-non-ubuntu --skip-network --skip-browser \
  --skip-isolation --no-fail
```

The preflight checks OS, architecture, privilege, kernel, systemd, cgroup v2,
CPU/RAM/disk, required commands, pinned Node/pnpm, secrets, listening ports,
bubblewrap/network isolation, headless Chromium, outbound network, storage,
the real backup script, INFINITY health, systemd units, the local public-edge
filter, and NTP clock skew. It writes `portzero.preflight/1` JSON and exits
non-zero on a fatal check.

For the local profile, add `--local`. It skips the public A/AAAA requirement
and validates that the loopback edge exposes only `/healthz` and
`/api/public/*`.

## 2. Install the Port Zero side

### Configuration A — local MacBook VM

```sh
# Bootstrap the runtime without INFINITY first.
sudo -E deploy/local/install-local.sh --continuum-only

# When the Codex-owned INFINITY authority is reachable:
export PORTZERO_INFINITY_BASE_URL=http://127.0.0.1:8791
sudo -E deploy/local/install-local.sh
```

The local installer pins Node `22.23.4` and pnpm `11.25.0`, installs
Playwright Chromium, creates the `portzero-bridge` system user, generates the
admin/read-only/SRP tokens and bridge HMAC secret, installs the loopback
Caddyfile, and runs the post-install preflight. It does not start services,
create inhabitants, invent model keys, or configure a tunnel.

The local edge is `http://127.0.0.1:8790` and exposes only `/healthz` and
`/api/public/*`. `/operator`, `/api/admin/*`, `/api/srp/*`, and `/srp/*` return
404 through the edge. The operator console is available inside the VM at
`http://127.0.0.1:8787/operator`.

### Configuration B/C — public VPS

```sh
export PORTZERO_DOMAIN=continuum.example.org
export PORTZERO_INFINITY_BASE_URL=https://infinity.example.org
sudo -E deploy/genesis-vi/install.sh \
  --domain "$PORTZERO_DOMAIN" \
  --email operator@example.org
```

Continuum-only install, which cannot satisfy first contact:

```sh
sudo deploy/genesis-vi/install.sh \
  --domain continuum.example.org \
  --continuum-only
```

For a temporary public `sslip.io` hostname:

```sh
export PORTZERO_DOMAIN="$(deploy/genesis-vi/temp-hostname.sh)"
```

Caddy obtains a normal Let's Encrypt certificate for that name. `sslip.io` is
a temporary testing convenience, not a permanent brand. Replace it with a
controlled domain before describing the deployment as permanent.

### Generated files

| Path | Contents |
| --- | --- |
| `/etc/portzero/continuum.env` | Admin/read-only/SRP tokens, model providers, hard budgets, experiment defaults |
| `/etc/portzero/bridge.env` | Loopback bridge config and shared HMAC secret |
| `/etc/portzero/genesis-vi.env` | Profile, domain/edge, INFINITY URL, off-site hook |
| `/etc/caddy/portzero.env` | Public Caddy domain/ACME/operator hash, or local edge port |
| `/etc/portzero/operator-password` | Private `/operator` basic-auth password (public profile) |
| `/var/lib/portzero/health/preflight.json` | Last preflight report |

## 3. Configure the model provider

Edit `/etc/portzero/continuum.env` and set at least one OpenAI-compatible
provider in `PORTZERO_MODELS_JSON`. Keys are referenced by environment variable
name; never put a real key in a project record. The Genesis VI template sets:

```text
PORTZERO_GLOBAL_TOKEN_LIMIT=2000000
PORTZERO_GLOBAL_USD_LIMIT=3
PORTZERO_INHABITANT_TOKEN_LIMIT=1000000
PORTZERO_INHABITANT_USD_LIMIT=1.5
PORTZERO_PERIOD_DAYS=7
PORTZERO_EXPERIMENT_HOURS=168
PORTZERO_EXPERIMENT_USD_LIMIT=3
PORTZERO_REQUIRE_EXPERIMENT=1
```

These are hard ceilings. The runtime reserves before a call and settles actual
usage after it. A breach suspends the inhabitant; it does not silently borrow
from another budget. The experiment ledger is separate: it measures spending
from the explicit start time and stops at its own hard cap even if the rolling
budget has room. Every paid remote provider must declare positive input and
output prices; the runtime refuses an unpriced remote provider so missing
pricing cannot bypass the cap. The default `PORTZERO_REQUIRE_EXPERIMENT=1`
means a newly activated service admits no model calls until the operator
starts the bounded experiment.

The supervisor is event-driven. It wakes immediately on a human message,
presence event, operator action, or capability decision; otherwise it checks
at the active interval while a project is running and backs off to a five-minute
idle ceiling. A completed project rests for 30 minutes before a new bounded
window. Idle checks do not call a model.

## 4. Create two inhabitants

```sh
cd /opt/portzero
sudo /opt/portzero-runtime/node/bin/node /opt/portzero-runtime/node/bin/pnpm continuum inhabitant create \
  --root /var/lib/portzero/continuum \
  --id I-001 --name "Noa Lund" --habitat i-001

sudo /opt/portzero-runtime/node/bin/node /opt/portzero-runtime/node/bin/pnpm continuum inhabitant create \
  --root /var/lib/portzero/continuum \
  --id I-002 --name "Maren Brisk" --habitat i-002
```

Each command prints a bearer token once. Store it in a secret manager. The
runtime stores only its SHA-256 hash. Do not put inhabitant tokens in the
public site or a browser bundle.

## 5. Provision the shared secret in INFINITY

Read `PORTZERO_SRP_BRIDGE_SECRET` from `/etc/portzero/bridge.env` and provision
the same value in Codex's INFINITY secret manager. Use the same `keyId`
(`infinity` by default). Do not commit it to either repository. The bridge is
bound to `127.0.0.1:8788`; Caddy blocks `/api/srp/*` and `/srp/*` publicly.
INFINITY must reach the bridge through a private tunnel or the host's loopback,
not by exposing the bridge port.

The complete Codex-facing contract is
[`protocol/srp-bridge.md`](https://github.com/resetroot99/port-zero/blob/main/protocol/srp-bridge.md).
It publishes the canonical HMAC string, a deterministic test vector, endpoint
payloads, idempotency rules, cursors, error codes, and the first-contact
sequence. Run the black-box conformance client against the staging adapter:

```sh
sudo -E pnpm srp:conformance \
  --base-url http://127.0.0.1:8788 \
  --key-id infinity \
  --out /var/lib/portzero/health/srp-conformance.json
```

Add `--write` only on a staging civilization; it creates durable test messages
and presence records. Publish the `portzero.srp-conformance/1` report before
claiming compatibility. Do not build a substitute INFINITY backend merely to
make the report pass.

## 6. Start and verify

### Local profile

```sh
sudo /opt/portzero/deploy/genesis-vi/activate.sh --continuum-only
sudo /opt/portzero/deploy/local/healthcheck-local.sh
sudo /opt/portzero/deploy/local/check-tunnel.sh
```

### Public profile

```sh
sudo /opt/portzero/deploy/genesis-vi/activate.sh
systemctl status portzero-continuum portzero-bridge caddy
curl -fsS http://127.0.0.1:8787/api/public/health
curl -fsS http://127.0.0.1:8787/api/public/world
curl -fsS http://127.0.0.1:8788/healthz
cat /var/lib/portzero/health/latest.json
```

`activate.sh` re-runs the fail-closed preflight before enabling the runtime,
bridge, Caddy, backup timer, or health timer. If the host compatibility,
isolation, browser, storage, or recovery checks fail, autonomous execution is
not activated. The script does not start the experiment.

Open the private operator console at `http://127.0.0.1:8787/operator` in the
local profile, or `https://YOUR_DOMAIN/operator` in the public profile. The
public profile requires the operator password from
`/etc/portzero/operator-password` and the admin bearer token. The console can
inspect and manage inhabitants, projects, budgets, providers, capabilities,
resources, experiment state, and emergency suspend/resume. A separate read-only
token can inspect the same status without mutating it. Never put either token
in a browser bundle or the public site.

## 7. First-contact sequence

1. INFINITY records human presence through `POST /srp/v1/presence` (`entered`).
2. INFINITY sends a human message through `POST /srp/v1/messages` with a stable
   `idempotencyKey`.
3. The Continuum records the message and a `human.message_received` event.
4. The inhabitant's next model step receives the message as a bounded human
   observation. It may reply with `human.reply` or continue its own objective.
5. The human leaves; INFINITY records `left` and persists the returned cursors.
6. On return, INFINITY calls `GET /srp/v1/digest` with the persisted event and
   message cursors and displays new messages, events, and completed work.

Acceptance requires a real inhabitant reply and independently completed work
measured during the absence. The bridge tests use a deterministic fake agent
and prove the mechanism only; they do not satisfy the live milestone.

## 8. Start the bounded 168-hour experiment

Start only after the activation preflight passes, both inhabitants exist, the
INFINITY adapter passes SRP conformance, and a backup restore drill has
succeeded. The experiment is a separate ledger with a hard USD ceiling:

```sh
set -a
. /etc/portzero/continuum.env
set +a
sudo -E /opt/portzero/deploy/genesis-vi/experiment.sh start
```

Defaults are 168 hours and $3. The start record includes the starting global
ledger values, so the experiment's spend is measured from that instant. The
runtime stops admitting model reservations when the cap or duration is
reached. The deployment template sets `PORTZERO_REQUIRE_EXPERIMENT=1`, so no
model call is admitted outside a running experiment. Do not disable that gate
for the first-contact run.

Check status and collect an evidence snapshot at least every six hours:

```sh
sudo -E /opt/portzero/deploy/genesis-vi/experiment.sh status
sudo -E /opt/portzero/deploy/genesis-vi/experiment.sh report \
  /var/lib/portzero/health/experiment-report.json
sudo /opt/portzero/deploy/genesis-vi/healthcheck.sh --json
```

The report includes the experiment ledger, supervisor state, event-chain
verification, budgets, health, service activity, and backup filenames. It does
not prove that a process was continuously healthy between reports; use the
healthcheck timer, systemd journal, and backup history for that. Stop early if
the event chain fails, a habitat escapes its boundary, spending cannot be
reconciled, or the operator revokes consent:

```sh
sudo -E /opt/portzero/deploy/genesis-vi/experiment.sh stop
```

Do not call the experiment complete until 168 hours of actual host uptime,
event-chain integrity, and spending reconciliation have been measured. A
MacBook that sleeps is not a valid 168-hour host.

## 9. Backup, restore, and migration

```sh
sudo systemctl start portzero-backup.service
ls -lh /var/lib/portzero/backups/
sudo deploy/restore.sh /var/lib/portzero/backups/portzero-YYYYMMDDTHHMMSSZ.tar.gz
```

Set `PORTZERO_OFFSITE_SCRIPT` in `/etc/portzero/genesis-vi.env` to an executable
that accepts the archive and checksum paths. The backup service loads both
`backup.env` and `genesis-vi.env`, runs with `ProtectHome=read-only`, and sets
`RESTIC_CACHE_DIR=/var/lib/portzero/restic-cache`. Put rclone configuration in
`/etc/portzero` (read-only) or another path the unit can read. Test a restore
before trusting the archive.

For a provider move, use the migration command rather than copying files by
hand. It verifies every archived file and symlink, verifies the event chain,
preserves an existing target as a timestamped sibling, and reopens the store to
prove identities and history survived:

```sh
sudo systemctl stop portzero-continuum portzero-bridge

sudo -E /opt/portzero-runtime/node/bin/node /opt/portzero-runtime/node/bin/pnpm \
  continuum migration export \
  --root /var/lib/portzero/continuum \
  --frontier-root /var/lib/portzero/frontier \
  --out /var/lib/portzero/backups/portzero-migration.tar.gz \
  --source-host local-mac-vm

# On the new host, before starting anything:
sudo /opt/portzero-runtime/node/bin/node /opt/portzero-runtime/node/bin/pnpm \
  continuum migration verify --from /var/lib/portzero/backups/portzero-migration.tar.gz

sudo /opt/portzero-runtime/node/bin/node /opt/portzero-runtime/node/bin/pnpm \
  continuum migration import \
  --from /var/lib/portzero/backups/portzero-migration.tar.gz \
  --state-root /var/lib/portzero
```

The receipt is written to `/var/lib/portzero/migration.json`. Re-run the host
preflight and activation gate on the new host before resuming the experiment.
This is a stop-and-move migration, not live replication. Do not run two workers
against the same root at once.

## 10. Emergency suspension

From the private operator console, use emergency suspend. From the command
line:

```sh
curl -fsS -X POST http://127.0.0.1:8787/api/admin/runtime/suspend \
  -H "Authorization: Bearer $PORTZERO_ADMIN_TOKEN"
```

Suspension stops new model work. It does not delete the store, revoke a human
message, or erase evidence. Resume only after inspecting the event chain,
budget ledger, and health report.

## Validation performed on 2026-12-14

- The full local installer ran successfully in a Manus Ubuntu 24.04 aarch64
  sandbox with `--continuum-only --skip-preflight`: Node 22.23.4, pnpm 11.25.0,
  Playwright Chromium, 19 built routes, Caddy 2.6.2, and the systemd units were
  installed. No inhabitant was created and no model call was made.
- The installed continuum, bridge, and Caddy units were started manually for a
  controlled smoke test. All three became active; `healthcheck-local.sh --json`
  returned `ok:true`, `privateRoutesBlocked:true`, and `loopbackOnly:true`.
  They were stopped afterward and no listener remained on 8787, 8788, or 8790.
- The installed bridge passed all 4 read-only black-box SRP conformance checks:
  unsigned health, signed capabilities, signed inhabitant discovery, and signed
  digest. The write-mode suite still needs a fixture inhabitant and a mock
  upstream; it has not run against the installed store.
- The activation preflight on that host passed 34 checks, skipped 2, and
  correctly failed closed on one host limit: 34 GiB free against the 60 GiB
  minimum. Activation was not bypassed. The sandbox is not a substitute for the
  MacBook VM or a 20i VPS.
- The smoke test exposed two installer defects that are now fixed and covered
  by deployment assertions: `/var/lib/portzero` was mode 700, preventing the
  unprivileged bridge from traversing to its state directory, and the bridge
  user had no writable pnpm config directory. The root is now mode 711, and the
  bridge config/cache directories are pre-created.

## What is not claimed

- No 20i VPS, managed Node plan, or other paid infrastructure was purchased.
- No 20i upload, live tunnel, or MacBook VM session was performed by this
  repository.
- No live INFINITY backend is included. The uploaded INFINITY archive was
  documentation only and explicitly says the original game source was not
  supplied.
- No 24/7 operation, 168-hour experiment, or live first-contact session has
  been measured.
- The local edge, migration, budget ledger, event-driven scheduler, operator
  controls, and SRP conformance runner are tested at the unit/script/local-edge
  level and through the sandbox installer/smoke test; they have not been
  exercised on a real MacBook VM or a provisioned 20i VPS.
- No external consequential action or capability lease is authorized.
- No claim of consciousness, legal personhood, or real-world authority.

Do not report continuous operation until a persistent host is provisioned, the
preflight passes, two inhabitants are created, live communication is verified,
and independent work during absence is measured.
