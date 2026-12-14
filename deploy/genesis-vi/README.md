# Genesis VI — First Contact deployment package

This directory is the reproducible Ubuntu 24.04 package for the two-service
Port Zero / INFINITY deployment. It is **designed and tested at the script and
unit level**, not a claim that a particular VPS is running, that Codex has installed INFINITY, or
that the first-contact milestone has occurred.

## What is in the package

| Component | Authority | State |
| --- | --- | --- |
| Continuum runtime | Port Zero / Manus | Implemented, tested, installed by `install.sh` |
| SRP bridge | Shared protocol boundary | Implemented, HMAC-authenticated, loopback only |
| INFINITY backend | Codex | **Not supplied**; must be deployed independently |
| Caddy | Host edge | Public static site, `/api/*`, private `/operator` |
| Backups and health | Host operator | Daily archive, five-minute read-only health check |
| Preflight | Host operator | Fails closed before inhabitants are activated |

The bridge keeps nonce, idempotency, and human-presence state. It never shares
the Continuum store or process memory, and it never becomes a canonical
database. INFINITY and the Continuum remain authoritative for their own state.

## Host requirements

Target: Ubuntu 24.04 LTS, x86_64 or aarch64, cgroup v2, systemd, root access,
public IPv4, and a DNS name. The package has not yet been exercised on a real
VPS; the diagnostic preflight and unit tests run in the Manus sandbox.

| Item | Minimum | Recommended |
| --- | --- | --- |
| vCPU | 4 | 6–8 |
| RAM | 8 GiB | 12–24 GiB |
| Disk | 60 GiB | 100–200 GiB NVMe |
| Inhabitants | 1 | 2 initially, expand after testing |
| Inference | $3 hard ceiling for the first 168 hours | $3 first week, then operator-set ceiling |
| Backups | local daily archive | off-site replication plus restore drill |

The installer needs outbound HTTPS to Node.js, the npm registry, Playwright,
the model provider, and the INFINITY health endpoint. It creates privileged
network namespaces, veth pairs, iptables rules, cgroup limits, and bubblewrap
roots for the habitats. That is a hardened pilot boundary, not a certified
multi-tenant security product.

## Estimated monthly cost

Verified list prices on 2026-12-14, before tax and any provider promotion:

| Item | Price | Notes |
| --- | --- | --- |
| OVHcloud VPS-3 | **$12.32/month** | 6 vCPU, 12 GB RAM, 100 GB NVMe, daily provider backup |
| OVHcloud VPS-4 | $23.37/month | 8 vCPU, 24 GB RAM, 200 GB NVMe |
| Backblaze B2 | $6.95/TB/month | about $0.70/month for 100 GB; first 10 GB free |
| Domain | ~$1/month | registrar-dependent |
| Inference | $3 first week | hard experiment ledger, not a forecast |

Planning range for the first week: **~$17–$24/month** on VPS-3, or **~$27–$34/month**
on VPS-4, including domain, backup storage, and the $3 inference ceiling.
A provider snapshot is not an off-site backup. Configure `restic` or `rclone`
through `PORTZERO_OFFSITE_SCRIPT` and run a restore drill.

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
the real backup script, INFINITY health, systemd units, and NTP clock skew.
It writes `portzero.preflight/1` JSON and exits non-zero on a fatal check.

### Temporary HTTPS hostname

Before a permanent domain is configured, the package can use a public
`sslip.io` name that resolves to the VPS IPv4 address:

```sh
export PORTZERO_DOMAIN="$(deploy/genesis-vi/temp-hostname.sh)"
printf '%s\n' "$PORTZERO_DOMAIN"
```

Caddy obtains a normal Let's Encrypt certificate for that name. `sslip.io` is a
temporary testing convenience, not a permanent brand, and it depends on a
third-party DNS service. Replace it with a controlled domain before describing
the deployment as permanent.

## 2. Install the Port Zero side

Full first-contact install, with a live Codex-owned INFINITY endpoint:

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

The installer pins Node `22.23.4` and pnpm `11.25.0`, verifies the Node SHA-256
manifest, copies the package to `/opt/portzero`, builds the site, installs
Playwright Chromium, creates the `portzero-bridge` system user, generates the
admin token, read-only operator token, SRP token, bridge HMAC secret, and
operator password, installs Caddy and the systemd units, and runs the
post-install preflight. Ubuntu 24.04 ships Caddy 2.6.2; the Caddyfile uses the
compatible `basicauth` spelling. It does not start services, create
inhabitants, or invent model keys.

Generated files:

| Path | Contents |
| --- | --- |
| `/etc/portzero/continuum.env` | Admin/read-only/SRP tokens, model providers, hard budgets, experiment defaults |
| `/etc/portzero/bridge.env` | Loopback bridge config and shared HMAC secret |
| `/etc/portzero/genesis-vi.env` | Domain, INFINITY URL, off-site hook |
| `/etc/caddy/portzero.env` | Caddy domain, ACME email, operator bcrypt hash |
| `/etc/portzero/operator-password` | Private `/operator` basic-auth password |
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

The complete Codex-facing contract is [`protocol/srp-bridge.md`](https://github.com/resetroot99/port-zero/blob/main/protocol/srp-bridge.md).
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

Open `https://YOUR_DOMAIN/operator` with the operator password from
`/etc/portzero/operator-password` and the admin bearer token. The private
console can inspect and manage inhabitants, projects, budgets, providers,
capabilities, resources, experiment state, and emergency suspend/resume. A
separate read-only token in `/etc/portzero/continuum.env` can inspect the same
status without mutating it. Never put either token in a browser bundle or the
public site.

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
event-chain integrity, and spending reconciliation have been measured.

## 9. Backup and restore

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

## 10. Migration without losing identity, memory, or history

The durable state is file-based: `continuum/` contains inhabitants, budgets,
messages, capability requests, the experiment ledger, and the hash-chained
events; `frontier/` contains habitats, projects, memories, services, artifacts,
and evidence. A migration is a stop, backup, restore, and verification:

```sh
sudo systemctl stop portzero-continuum portzero-bridge
sudo /opt/portzero/deploy/backup.sh
sudo /opt/portzero/deploy/restore.sh /var/lib/portzero/backups/portzero-YYYYMMDDTHHMMSSZ.tar.gz
sudo /opt/portzero/deploy/genesis-vi/preflight.sh --report /var/lib/portzero/health/preflight-migration.json
sudo /opt/portzero/deploy/genesis-vi/activate.sh
```

`restore.sh` verifies the archive checksum, writes a pre-restore safety copy,
and restores paths without traversal. The event chain, identities, model
history, memories, projects, and artifact lineage travel in the archive. A
larger host or a local/distributed node is a deployment change, not a new
civilization. Verify `/api/public/health` and `eventChain.ok` before resuming
the experiment.

## 11. Emergency suspension

From `/operator`, use emergency suspend. From the command line:

```sh
curl -fsS -X POST http://127.0.0.1:8787/api/admin/runtime/suspend \
  -H "Authorization: Bearer $PORTZERO_ADMIN_TOKEN"
```

Suspension stops new model work. It does not delete the store, revoke a human
message, or erase evidence. Resume only after inspecting the event chain,
budget ledger, and health report.

## What is not claimed

- No VPS has been purchased or provisioned by this repository.
- No live INFINITY backend is included. The upload was documentation only and
  explicitly says the original game source was not supplied.
- No 24/7 operation, 168-hour experiment, or live first-contact session has
  been measured.
- The $3 ledger, event-driven scheduler, operator controls, and SRP conformance
  runner are tested at the unit/script level; they have not been exercised on
  a provisioned VPS.
- No external consequential action or capability lease is authorized.
- No claim of consciousness, legal personhood, or real-world authority.

Do not report continuous operation until a persistent host is provisioned, the
preflight passes, two inhabitants are created, live communication is verified,
and independent work during absence is measured.
