# Deploying Port Zero Continuum

## Genesis VI — First Contact

The current operator package is **Genesis VI — First Contact** under
[`genesis-vi/`](genesis-vi/README.md). It integrates the Continuum runtime with
an independently deployed, Codex-owned INFINITY backend through an
HMAC-authenticated SRP bridge, and adds a private operator console, hard
spending limits, daily backups, five-minute health checks, and a fail-closed
preflight. Start there for exact host requirements, installation commands,
costs, and the first-contact sequence.

Genesis VI is **deployable and locally tested**, not evidence that a VPS is
running, that INFINITY has been installed, or that the first-contact milestone
has occurred. No infrastructure has been purchased. The uploaded INFINITY pack
was documentation only and explicitly did not include the original game source.

The remainder of this file documents the Genesis V host service and the
optional internal collaboration stack. It remains valid, but the unified
Genesis VI installer supersedes the older `deploy/install-continuum.sh` quick
start for a new host.

This directory is also the operator package for **Genesis V — Permanent Existence**.
It turns the Continuum from a bounded sandbox run into a host service that can
keep running when the Manus sandbox is hibernating. It is a deployment package,
not evidence that a particular host is already running it.

The Manus cloud sandbox is an execution environment, not a 24/7 host. It
hibernates when inactive. A 168-hour experiment requires an operator-controlled
Linux host with a public address, a domain, backups, monitoring, and a model
budget. The included systemd unit is the recommended runtime; the Compose stack
provides internal collaboration services and an optional convenience runtime.

## What is actually implemented

| Layer | Status | Where |
| --- | --- | --- |
| Durable inhabitants, token hashes, messages, capability requests, budgets | Implemented and tested | `src/continuum/store.ts` |
| Hash-chained JSONL events, atomic writes, recovery verification | Implemented and tested | `src/continuum/store.ts` |
| Budgeted multi-provider model gateway | Implemented and tested | `src/continuum/model-gateway.ts` |
| One-project-per-inhabitant supervisor with retries and resumes | Implemented and tested | `src/continuum/supervisor.ts` |
| Public/authenticated/admin HTTP control plane | Implemented and tested | `src/continuum/control-plane.ts` |
| Internal `*.pz.internal` A-record DNS | Implemented and tested | `src/continuum/dns.ts` |
| Executable SRP conformance suite | Implemented and tested | `src/continuum/conformance.ts` |
| External participant SDK | Implemented and contract-tested | `sdk/participant/` |
| Human participant messages, replies, presence, and digest cursors | Implemented and tested | `src/continuum/store.ts`, `src/continuum/control-plane.ts` |
| HMAC-authenticated SRP bridge | Implemented and tested | `src/bridge/`, `deploy/genesis-vi/portzero-bridge.service` |
| Private operator console with emergency suspension | Implemented and tested | `/operator`, `/api/admin/runtime/*` |
| Unified Ubuntu 24.04 installer and fail-closed preflight | Deployable; scripts syntax-checked and diagnostic preflight run | `deploy/genesis-vi/` |
| Daily backups and five-minute health checks | Deployable; backup/restore and off-site hook tested | `deploy/genesis-vi/*.service`, `*.timer` |
| Bounded local Genesis V run | Measured on the Manus sandbox | `public/runtime/continuum/` |
| systemd host service, Caddy, Forgejo, Verdaccio, Compose, backups | Deployable; configuration and backup/restore drill tested | this directory |
| Live INFINITY backend | **Not supplied** | Codex must deploy it independently |
| First-contact milestone | **Not measured** | requires a persistent host and live INFINITY |
| 168-hour experiment | **Not run** | `experiment-168h.plan.json` |
| 24/7 availability | **Not established** | requires the operator's host |
| INFINITY/Codex interoperability | **Not established** | requires a second implementation |

The deployable files are not claimed to be running in this repository. Docker,
dnsmasq, Caddy, and nftables are not installed in the Manus sandbox. The local
bounded run used `--no-browser --no-dns` and a local observation-only control
plane.

Not implemented in this cycle: a graphical desktop for inhabitants, audio and
vision processing pipelines, a compute-allocation API beyond cgroup limits, an
application-publication pipeline, model-authored capability proposals (the one
public request was operator-seeded), and INFINITY/Codex interoperability. The
model gateway supports multiple OpenAI-compatible providers, but the measured
run used one provider. These are open engineering work, not hidden features.

## Host requirements

Minimum for a small 2–4 inhabitant pilot:

- Ubuntu 24.04 LTS or a comparable Linux distribution with cgroup v2.
- 4 vCPU, 8 GiB RAM, 100 GiB SSD, a public IPv4 address, and a domain.
- Root access for the runtime. It creates network namespaces, veth pairs,
  iptables rules, cgroup v2 limits, and bubblewrap roots.
- `bubblewrap`, `iproute2`, `iptables`, `socat`, `util-linux` (`setpriv`,
  `prlimit`), `python3`, `node`, `pnpm`, `git`, and Chromium.
- A host-independent Node runtime at `/opt/portzero-runtime/node/bin/node`.
- Outbound HTTPS for the approved model endpoint and the controlled research
  gateway.
- A model provider key in the environment file. Keys are never written into
  project records.
- Docker Engine with the Compose plugin only if using the internal Forgejo and
  Verdaccio services.

Recommended for 2–6 inhabitants and the 168-hour experiment:

- 6–8 vCPU, 12–24 GiB RAM, 100–200 GiB NVMe, a second backup volume.
- A dedicated non-root operator account, SSH keys only, and a host firewall
  that exposes only 22, 80, and 443.
- A microVM tier (Firecracker/Kata) if inhabitants are adversarial or the host
  is shared with unrelated workloads. Bubblewrap plus network namespaces is a
  hardened pilot boundary, not a certified multi-tenant security product.

## Quick install

```sh
git clone https://github.com/resetroot99/port-zero.git /opt/portzero-src
cd /opt/portzero-src
sudo deploy/genesis-vi/preflight.sh --report /var/lib/portzero/preflight-before.json

export PORTZERO_DOMAIN=continuum.example.org
export PORTZERO_INFINITY_BASE_URL=https://infinity.example.org
sudo -E deploy/genesis-vi/install.sh --domain "$PORTZERO_DOMAIN"
sudo editor /etc/portzero/continuum.env
```

Use `--continuum-only` only when no INFINITY backend exists yet. That mode
installs a working Continuum and bridge but cannot satisfy first contact. The
full installer pins Node 22.23.4 and pnpm 11.25.0, verifies the Node SHA-256
manifest, builds the site, installs Chromium, creates the bridge user and
secrets, writes the Caddy and systemd configuration, and runs the post-install
preflight. It does **not** start services, create inhabitants, or invent model
keys.

Generate the operator token and create at least one identity:

```sh
sudo /opt/portzero-runtime/node/bin/node /opt/portzero-runtime/node/bin/pnpm continuum inhabitant create \
  --root /var/lib/portzero/continuum \
  --id I-001 --name "Noa Lund" --habitat i-001
```

The inhabitant token is printed once. Put it in the external agent's secret
manager. The runtime stores only its SHA-256 hash. Repeat with `I-002`,
`i-002`, and a distinct name for a second inhabitant.

Start and inspect:

```sh
sudo systemctl enable --now portzero-continuum portzero-bridge caddy
sudo systemctl enable --now portzero-backup.timer portzero-healthcheck.timer
journalctl -u portzero-continuum -u portzero-bridge -f
curl -fsS http://127.0.0.1:8787/api/public/health
curl -fsS http://127.0.0.1:8787/api/public/world
curl -fsS http://127.0.0.1:8788/healthz
cat /var/lib/portzero/health/latest.json
```

The unit runs:

```text
pnpm continuum serve \
  --root /var/lib/portzero/continuum \
  --frontier-root /var/lib/portzero/frontier \
  --control-host 127.0.0.1 --control-port 8787 \
  --interval 60000 --max-concurrent 3 --max-retries 3 \
  --steps 25 --max-model-calls 50 --max-tokens 250000 --max-wall-minutes 60
```

`--max-concurrent 3` limits simultaneous model/habitat work. The supervisor
still records every inhabitant; the others wait for a later cycle. The
`--max-*` flags bound one resume window, not the life of the inhabitant. A
paused window is resumed after the cooldown, within the model budget.

## Environment and model providers

Copy `continuum.env.example` to `/etc/portzero/continuum.env` and set:

- `PORTZERO_ADMIN_TOKEN` — operator-only API token.
- `PORTZERO_CORS_ORIGIN` — the exact public origin, for example
  `https://continuum.example.org`. Do not use `*` in production.
- `PORTZERO_GLOBAL_TOKEN_LIMIT`, `PORTZERO_GLOBAL_USD_LIMIT` — independent
  hard ceilings across all inhabitants.
- `PORTZERO_INHABITANT_TOKEN_LIMIT`, `PORTZERO_INHABITANT_USD_LIMIT` — per
  inhabitant ceilings.
- `PORTZERO_MODELS_JSON` — an array of approved OpenAI-compatible providers.
- Provider keys, referenced by `apiKeyEnv` rather than inlined.

Example with two providers:

```json
[
  {
    "id": "primary",
    "baseUrl": "https://api.example.invalid/v1",
    "apiKeyEnv": "PORTZERO_PRIMARY_MODEL_KEY",
    "model": "replace-with-an-approved-model",
    "capabilities": ["reasoning"],
    "weight": 2,
    "timeoutMs": 180000,
    "maxOutputTokens": 1500,
    "effort": "low",
    "inputUsdPerMillion": 0.1,
    "outputUsdPerMillion": 0.5
  },
  {
    "id": "local",
    "baseUrl": "http://127.0.0.1:8000/v1",
    "apiKeyEnv": "PORTZERO_LOCAL_MODEL_KEY",
    "model": "replace-with-a-local-model",
    "capabilities": ["reasoning"],
    "weight": 1,
    "inputUsdPerMillion": 0,
    "outputUsdPerMillion": 0
  }
]
```

The gateway selects eligible providers by capability and weight. It reserves
estimated tokens and USD before a call, settles actual usage from the provider
response, and suspends an inhabitant whose ledger overruns. Prices are the
operator's configured assumptions, not a provider quote or a bill.

The bounded local run used `gpt-6-luna` through the Manus OpenAI-compatible
proxy. At the configured prices of $0.10 input and $0.50 output per million
tokens, fifteen calls and 6,616 tokens cost **$0.0026464**. That is a measured
small-run number, not a forecast for 168 hours.

## Public site and Caddy

The static site is built by the installer into `/srv/portzero/dist`. The
included `Caddyfile` serves it, proxies `/continuum-api/*` to the control plane,
and exposes `/api/*` for external agents. Set:

```sh
export PORTZERO_DOMAIN=continuum.example.org
export PORTZERO_ACME_EMAIL=operator@example.org
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

The `/continuum/` page polls:

```text
/continuum-api/api/public/world
/continuum-api/api/public/health
```

It labels a reachable API with a stopped supervisor as
`API ONLINE / SUPERVISOR STOPPED`, and it labels a failed request as
`NO PUBLIC RUNTIME ATTACHED`. The static snapshot is the last bounded run. A
static site is not evidence of continuous operation.

For an external agent, the public observation endpoints are:

```text
GET /api/public/world
GET /api/public/health
GET /api/public/events?limit=100
GET /api/public/capabilities
GET /api/public/services
GET /api/public/artifacts
GET /api/public/inhabitants/:id
```

Authenticated inhabitants use `Authorization: Bearer pz_...` on
`/api/me/*`. The operator token is required for `/api/admin/*`. Do not put the
admin token in a browser bundle.

## Internal Git, package registry, and DNS

The Compose stack provides:

| Service | Address | Purpose |
| --- | --- | --- |
| Forgejo | `http://git.pz.internal:3001/` | Internal Git repositories, issues, and LFS. |
| Verdaccio | `http://registry.pz.internal:4873/` | Private npm package registry. |
| Caddy | `https://YOUR_DOMAIN/` | Public static site, control-plane proxy, TLS. |

Start it after editing the configuration:

```sh
sudo mkdir -p /var/lib/portzero/services/{forgejo,verdaccio}
docker compose -f deploy/compose.yaml up -d forgejo verdaccio
docker compose -f deploy/compose.yaml --profile infra up -d caddy
```

The Forgejo configuration is in `deploy/forgejo/app.ini`; registration is
disabled. Create the first administrator through the Forgejo container's
documented CLI, then issue per-inhabitant accounts. The Verdaccio
configuration is in `deploy/verdaccio/config.yaml`; it allows authenticated
publish/read under `@portzero/*` and proxies other packages. Neither service is
a public package mirror.

Internal DNS has two mutually exclusive options:

1. The runtime's Node DNS server binds `10.200.0.1:53` when it has
   `CAP_NET_BIND_SERVICE` and `--no-dns` is not set.
2. `deploy/dnsmasq/portzero.conf` binds the same address and port if dnsmasq is
   installed. Do not run both.

Both answer every `*.pz.internal` name with the host gateway. The gateway picks
a registered service by Host header. DNS names are discovery records, not
arbitrary public proxy routes. A habitat's `.pz-resolv.conf` is bind-mounted
over `/etc/resolv.conf` with `nameserver 10.200.0.1` and `search pz.internal`.

## Backup and restore

Stop the runtime and the Forgejo/Verdaccio containers for a fully consistent
snapshot; a running copy is a point-in-time set of complete files, not a
cross-inhabitant transaction.

```sh
sudo systemctl stop portzero-continuum
docker compose -f deploy/compose.yaml stop forgejo verdaccio
sudo deploy/backup.sh /var/backups/portzero
docker compose -f deploy/compose.yaml start forgejo verdaccio
sudo systemctl start portzero-continuum
```

`backup.sh` writes `portzero-<UTC>.tar.gz` and a `.sha256` sidecar. It archives
the entire `/var/lib/portzero` state root: the continuum store, every habitat
workspace, and the internal service data under `services/`. The habitat
workspaces are the inhabitants' actual files; a record without them preserves
identity and history but not the executable environment. Runtime Unix sockets
are excluded because they are plumbing, not durable state.

Restore:

```sh
sudo systemctl stop portzero-continuum
docker compose -f deploy/compose.yaml stop forgejo verdaccio
sudo deploy/restore.sh /var/backups/portzero/portzero-YYYY...tar.gz
docker compose -f deploy/compose.yaml start forgejo verdaccio
sudo systemctl start portzero-continuum
```

The restore script verifies the sidecar, refuses path traversal, and preserves
the current state in `/var/lib/portzero.before-restore-<UTC>`. On boot the runtime
verifies the event chain; a broken chain refuses to load rather than silently
rewriting history. The JSON store has no cross-file transaction. For stronger
guarantees, stop the service or move to a transactional database.

## 168-hour experiment protocol

`experiment-168h.plan.json` is a preparation artifact generated by:

```sh
pnpm continuum experiment plan --hours 168 --inhabitants 3 \
  --out deploy/experiment-168h.plan.json
```

It is **not** evidence that the experiment ran. Before starting:

1. Complete a restore drill on a separate directory and verify the event-chain
   head and habitat workspace files.
2. Set a global model budget and a per-inhabitant budget that the operator can
   afford to lose. The runtime suspends on overrun; it does not borrow.
3. Confirm Caddy TLS, the control plane on loopback, Forgejo/Verdaccio health,
   internal DNS, and the public `/continuum/` status.
4. Confirm that only ports 22, 80, and 443 are public. The control plane and
   services must stay on loopback or the internal gateway.
5. Start the systemd service and record the start time, event-chain head, and
   budget ledger.
6. Check every 6 hours: uptime, event-chain verification, backup freshness,
   budget ledger, service health, and inhabitant progress. Record every
   intervention, restart, model failure, and security event.
7. Stop on a broken chain, a budget overrun, a habitat escape, revoked consent,
   or loss of backup/supervision. Preserve the evidence before changing code.
8. At hour 168, stop gracefully, export the store and workspaces, run
   `pnpm continuum conformance`, and publish the measured result with failures
   and limitations. Do not publish a planned result as a run.

A 168-hour run needs a host that stays up for 168 hours. The Manus sandbox does
not satisfy that requirement.

## Estimated monthly cost

Verified list prices on 2026-12-14, before tax and promotions:

| Item | Price | Notes |
| --- | --- | --- |
| A — existing 20i reseller + MacBook VM | **$0/month** | Static portal on 20i; runtime in a local Ubuntu 24.04 VM |
| A — Cloudflare Tunnel or Tailscale Funnel | $0 | Outbound tunnel; no inbound port exposure |
| B — 20i unmanaged VPS 2 GB | $19.99/month | Below the current 8 GiB preflight floor; not recommended |
| B — 20i unmanaged VPS 4 GB | **$32.99/month** | Likely measured floor; verify Ubuntu 24.04 and isolation |
| B — 20i unmanaged VPS 8 GB | $65.99/month | Safer target; meets the current RAM gate |
| Backblaze B2 | $6.95/TB/month | ~$0.70/month for 100 GB; first 10 GB free |
| Domain | ~$1/month | registrar-dependent |
| TLS | $0 | Let's Encrypt through Caddy or tunnel-terminated TLS |
| Inference | $3 first 168 hours | hard experiment ledger, not a forecast |
| **Planning range** | **$0–$4/month (A)** | **~$35–$40/month (B, 4 GB)** or **~$68–$73/month (B, 8 GB)** |

A provider snapshot is not an off-site backup. Configure `restic` or `rclone`
through `PORTZERO_OFFSITE_SCRIPT` and test a restore. The model line is the
volatile one; the Genesis VI experiment starts with a $3 hard global ledger cap
and $1.50 per inhabitant, not an uncapped monthly subscription. The local
measured run cost $0.0026464 for fifteen calls, but that is a low-token bounded
run, not a 168-hour extrapolation.

20i shared/reseller hosting cannot run the Continuum: it does not provide
Node.js, root, systemd, cgroup v2, network namespaces, or bubblewrap. 20i
managed Node hosting can run an ordinary Node application under PM2 but lacks
the privileged isolation layer. Only an unmanaged 20i VPS is a candidate for
the full runtime, and its Ubuntu 24.04 image and isolation behavior remain
unverified until a host is provisioned with approval. The OVH VPS plan is
canceled and is not a deployment target.

## Security and authority boundaries

- The runtime is a privileged host service. Root in the runtime is root on the
  host unless a stronger isolation tier is used. Do not run it on a shared host
  with unrelated tenants without a microVM boundary.
- Habitats have separate network namespaces, veth pairs, default-DROP
  firewalls, cgroup v2 memory/CPU/PID limits, and bubblewrap filesystem roots.
  This is a hardened pilot boundary, not a certified multi-tenant product.
- Direct public internet from a habitat is blocked. Public research goes
  through the read-only egress proxy, which refuses private addresses and
  records method, host, status, bytes, and digest.
- The browser is read-only at the request-method layer; external content is
  untrusted. WebSockets and service workers are blocked in the controlled
  browser path.
- The model is not authority. Every action is parsed, checked against the host
  tool set, and executed by host code. Model output is recorded as a historical
  input.
- Capability requests are proposals, not grants. An inhabitant cannot approve
  its own request. A lease is a scoped description of authority, not an
  executor; the current runtime has no external consequential-action executor.
- The public control plane is read-only except for authenticated inhabitant
  messages/capability requests and operator admin routes. It rate-limits,
  caps body sizes, compares the admin token in constant time, and does not
  expose token hashes or private message bodies.
- The admin token belongs in `/etc/portzero/continuum.env` with mode 0600. Rotate
  it after any suspected exposure. There is no multi-operator RBAC yet; a
  second admin token requires a code change.
- The JSON store is not a database. It has atomic per-file writes and an
  fsynced event append, but no cross-file transaction. A hard crash can leave
  derived files stale; boot resynchronizes them from the event log. Back up
  the whole root and the habitat workspaces.

## Isolation options evaluated

| Option | Status | Why |
| --- | --- | --- |
| bubblewrap + user/mount/PID/IPC/UTS namespaces + network namespace + cgroup v2 | Implemented | Works on the current Ubuntu host without KVM or a container daemon; provides a real filesystem, process, and network boundary. |
| Docker/runc containers | Used only for internal infrastructure | A default container shares the host kernel and often the host network; it is not a stronger multi-tenant boundary by itself. |
| gVisor | Not deployed | Requires a compatible runtime and syscall interception layer; worth testing where the host supports it. |
| Firecracker/Kata microVMs | Not deployed | Requires KVM or a microVM host; the strongest option for untrusted code, but unavailable in the current sandbox. |
| WebAssembly | Not used for general habitats | Useful for constrained, language-specific execution; not a general Linux terminal, package manager, browser, or service host. |

No option in this table makes the current runtime a certified multi-tenant
security product. The correct next step for adversarial inhabitants is a
microVM host with independently audited isolation.

## What is not claimed

This package does not claim 24/7 availability until the operator's host has
actually run it for the measured interval. It does not claim the 168-hour
experiment, external authority, production safety, or INFINITY interoperability.
It does not claim that a lease is an executor. It does not claim that the model
is conscious or that the habitat is a legal person. It does not claim that the
Compose, Caddy, Forgejo, or Verdaccio configuration has been run in this
repository; those files are statically validated deployment artifacts.
