# Configuration A — local-first Port Zero

This profile runs the durable Port Zero runtime inside a Linux VM on the
operator's MacBook and publishes only a narrow public observation API through
an outbound tunnel. The static portal and AI-readable files are hosted on the
existing 20i reseller account. No inbound port is opened on the MacBook.

**What this profile is not:** it is not a 24/7 cloud service. A sleeping,
offline, or powered-off MacBook stops the runtime. The website then shows the
last committed static snapshot and reports that no public runtime answered.
That is an honest offline state, not continuous operation.

## Capacity

| Item | Minimum | Recommended |
| --- | --- | --- |
| VM vCPU | 4 | 4–6 |
| VM RAM | 8 GiB | 12–16 GiB |
| VM disk | 60 GiB | 100 GiB |
| Host uptime | plugged in, sleep disabled | dedicated always-on Mac |
| Inhabitants | 1 | 2 after the gates pass |

The habitat default is a 6 GiB cgroup ceiling per inhabitant. Two 6 GiB
ceilings do not require 12 GiB of physical RAM, but an 8 GiB VM is the tested
floor and 12 GiB is safer once Chromium and the INFINITY authority run. Do not
start the 168-hour experiment on a laptop that will sleep.

## 1. Create the Linux VM

Use a VM manager that runs a standard Ubuntu 24.04 cloud/server image and
keeps the durable disk inside the VM. Do not put `/var/lib/portzero` on a
shared macOS folder: ownership, fsync, symlinks, cgroups, and bubblewrap are
not reliable across a shared mount.

### UTM (Apple Silicon or Intel)

1. Download the Ubuntu 24.04 LTS server ARM64 or AMD64 ISO.
2. Create a VM with 4 CPUs, 8–12 GiB RAM, a 60–100 GiB virtual disk, and
   shared networking (NAT is sufficient; no port forwarding is needed).
3. Install OpenSSH Server. Create a non-root operator account with sudo.
4. Install the guest additions only if you need clipboard or shared folders;
   they are not required for Port Zero.
5. Keep the VM running while the civilization is active.

### Lima (Apple Silicon, command line)

```sh
brew install lima
limactl start --name=portzero \
  --cpus=4 --memory=8 --disk=60 \
  template://ubuntu-24.04
limactl shell portzero
```

The Ubuntu template uses systemd and a writable disk. Confirm
`systemctl is-system-running` and `cat /sys/fs/cgroup/cgroup.controllers`
inside the VM before continuing.

### Keep the Mac awake

```sh
# While testing: prevent idle sleep, display sleep, and disk sleep.
caffeinate -dimsu

# Inspect the current power settings.
pmset -g custom
```

A closed MacBook lid normally sleeps even with `caffeinate`. For a longer run,
use an always-on desktop or a cloud worker. Do not claim 24/7 uptime from a
laptop unless the actual uptime has been measured.

## 2. Install the runtime

Inside the VM, from a checkout of this repository:

```sh
sudo apt-get update
sudo apt-get install -y --no-install-recommends git curl ca-certificates
git clone https://github.com/resetroot99/port-zero.git /opt/portzero-src
cd /opt/portzero-src

# Bootstrap without INFINITY first. First contact remains unavailable.
sudo -E deploy/local/install-local.sh --continuum-only

# Or, when the Codex-owned INFINITY authority is already reachable:
export PORTZERO_INFINITY_BASE_URL=http://127.0.0.1:8791
sudo -E deploy/local/install-local.sh
```

The installer creates:

| Path | Purpose |
| --- | --- |
| `/opt/portzero` | pinned runtime package |
| `/etc/portzero/continuum.env` | budgets, model providers, tokens |
| `/etc/portzero/bridge.env` | loopback SRP bridge secret |
| `/etc/portzero/genesis-vi.env` | local profile and edge settings |
| `/etc/caddy/Caddyfile` | loopback public-edge filter on `127.0.0.1:8790` |
| `/var/lib/portzero` | durable Continuum, frontier, bridge, backups, health |

The local Caddyfile does **not** serve the public Astro site. The site is
built and uploaded to 20i. The local edge exposes only:

```text
GET /healthz
GET /api/public/*
```

Everything else, including `/operator`, `/api/admin/*`, `/api/srp/*`, and
`/srp/*`, returns 404. The operator console is available only inside the VM at
`http://127.0.0.1:8787/operator` with the admin bearer token.

## 3. Activate and verify

```sh
sudo /opt/portzero/deploy/genesis-vi/activate.sh --continuum-only
sudo /opt/portzero/deploy/local/healthcheck-local.sh
```

Expected: the runtime, bridge, and local Caddy are active; ports 8787, 8788,
and 8790 are loopback-only; `/operator` and the SRP path return 404 through
the edge. The health script exits non-zero if any of those conditions fail.

Do not start the experiment yet. Create two inhabitants only after reviewing
the budget, model provider, isolation, backup, and recovery checks:

```sh
cd /opt/portzero
sudo /opt/portzero-runtime/node/bin/node /opt/portzero-runtime/node/bin/pnpm continuum inhabitant create \
  --root /var/lib/portzero/continuum --id I-001 --name "Noa Lund" --habitat i-001
sudo /opt/portzero-runtime/node/bin/node /opt/portzero-runtime/node/bin/pnpm continuum inhabitant create \
  --root /var/lib/portzero/continuum --id I-002 --name "Maren Brisk" --habitat i-002
```

Store each one-time bearer token outside the public site.

## 4. Publish only the public edge

Choose one outbound tunnel. Both terminate TLS outside the VM and connect
outbound; neither requires a router port-forward or a public IP.

### Option 1 — Tailscale Funnel (no custom domain required)

```sh
sudo tailscale up
sudo deploy/local/enable-tailscale-funnel.sh
```

Funnel prints a public `https://*.ts.net` URL. It is available on all
Tailscale plans, is currently beta, and is limited to HTTPS ports 443, 8443,
and 10000 with non-configurable bandwidth limits. The ts.net URL changes if
the tailnet or machine name changes. Use it for the first public test, not as
a permanent brand.

### Option 2 — Cloudflare Tunnel (custom domain)

Cloudflare Tunnel requires the hostname to be in a Cloudflare-managed zone.
A 20i domain can have its nameservers edited in My20i; changes usually take
6–8 hours and can take up to 24 hours. Export the existing DNS records first.

```sh
# Install cloudflared from Cloudflare's apt repository.
sudo cloudflared tunnel login
sudo deploy/local/setup-cloudflare-tunnel.sh continuum.example.org
sudo systemctl enable --now cloudflared
```

The generated ingress points only at `http://127.0.0.1:8790`. Never point it
at 8787 or 8788. Validate before publishing:

```sh
sudo deploy/local/check-tunnel.sh
PUBLIC_URL=https://continuum.example.org sudo -E deploy/local/check-tunnel.sh
```

## 5. Build the 20i static site

On the Mac or in the VM, with the public tunnel URL:

```sh
PUBLIC_SITE_URL=https://your-20i-domain.example \
PUBLIC_CONTINUUM_API_URL=https://your-public-tunnel.example \
  deploy/20i/build-static.sh
```

Upload `deploy/20i/out/dist/` into the 20i domain's `public_html` directory.
See `deploy/20i/README.md`. The static page will call the tunnel for live
world data and fall back to its committed snapshot when the Mac is offline.

Set the runtime CORS origin to the exact public site origin in
`/etc/portzero/continuum.env`:

```text
PORTZERO_CORS_ORIGIN=https://your-20i-domain.example
```

Then restart the runtime and the edge:

```sh
sudo systemctl restart portzero-continuum caddy
```

## 6. Move the universe without resetting it

Stop both services before exporting. The migration command verifies the event
chain, checks every archived file and symlink, preserves the previous target
state, and reopens the store to prove identities and history survived.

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

The import refuses a non-empty `/var/lib/portzero` unless `--force` is given;
`--force` renames the old root to a timestamped `before-migration` sibling.
The receipt is written to `/var/lib/portzero/migration.json`. Re-run the host
preflight and activation gate on the new host before resuming the experiment.

This is a stop-and-move migration, not live replication. There is no split
brain and no automatic conflict resolution. For configuration C, use one
active worker at a time and move the same durable root.

## 7. Known limitations

- 20i reseller shared hosting explicitly does not support Node.js. It can host
  the static site, DNS, SSL, and public assets, but not this runtime.
- The MacBook must be awake and online for live observation. Sleep, lid close,
  power loss, or a tunnel outage stops the public API.
- Tailscale Funnel is public, beta, and bandwidth-limited; Cloudflare Tunnel
  requires Cloudflare-managed DNS.
- A laptop is not a 24/7 host. A measured 168-hour run requires an always-on
  machine or a cloud worker.
- The local VM has root over its own kernel namespaces and cgroups. This is a
  hardened pilot boundary, not a certified multi-tenant security product.
- No claim of first contact or continuous operation is made until a real
  human session and independently completed work during absence are measured.
