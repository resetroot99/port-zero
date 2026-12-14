# 20i and local-first deployment evaluation

Status: evaluated 2026-12-14. No 20i VPS, managed Node plan, domain, or other
paid infrastructure was purchased. This document distinguishes verified
provider facts, tested repository behavior, and unverified assumptions.

## Executive decision

The existing **20i reseller hosting account is the public frontend**, not the
civilization runtime. 20i's shared/reseller platform explicitly does not
support Node.js and does not provide root, systemd, cgroup v2, network
namespaces, or bubblewrap. It can host the static Astro portal, domains, DNS,
SSL, email, and public assets at no incremental hosting cost if the existing
plan already covers them.

The runtime belongs in one of two places:

1. **Configuration A (recommended first):** a Linux VM on the operator's
   MacBook, with the Continuum, SRP bridge, and Codex-owned INFINITY authority
   on loopback, plus one outbound tunnel that exposes only the public
   observation edge.
2. **Configuration B/C:** a 20i unmanaged VPS with root, or an interchangeable
   local/cloud worker, using the same durable state root and migration bundle.

The durable state is provider-independent: JSON/JSONL with a SHA-256 event
chain, habitat workspaces, artifacts, memories, projects, messages, budgets,
provider weights, and experiment state. Moving hosts is a stop, export,
verify, import, preflight, and reactivate operation. It is not a new universe.

## Verified 20i facts

### Shared and reseller hosting

Source: <https://www.20i.com/us/reseller-hosting>

- Reseller 25: 25 hosting accounts, 30 GB SSD web space, 25 SSL certificates,
  $19.99/month after a $1 first month.
- Reseller 50: 50 accounts, unlimited SSD web space, $39.99/month after $1.
- Reseller 500: 500 accounts, unlimited SSD web space, $79.99/month after $1.
- Reseller Unlimited: unlimited accounts, unlimited SSD web space,
  $129.99/month after $1.
- Platform features include StackCP, white-label branding, private/virtual
  nameservers, autoscaling PHP workers, CDN, free SSL, WAF, DDoS protection,
  malware scanning, Git, SSH file-space access, cron, DNS management, MySQL,
  and backups.
- The product is PHP/static-first. It is not a root VPS.

Source: <https://docs.20i.com/programming-languages/nodejs-supported>

> "Node.JS isn't currently supported on the shared hosting platform."

The same article directs Node.js users to a Managed Cloud Server or an
unmanaged VPS.

Source: <https://docs.20i.com/reseller-hosting/connect-via-ssh>

- SSH provides access to the site file space, not root.
- The username is the domain name, for example `domain.example`.
- US shared hostname: `ssh.us.stackcp.com`; UK: `ssh.gb.stackcp.com`.
- The exact hostname and port are shown on the package's SSH Access page.
- The documentation warns that unauthorized sudo use can block the account.
- Public keys can take up to 30 minutes to become active.

**Compatibility conclusion:** the reseller plan can host the static portal,
DNS, SSL, and public assets. It cannot run the Continuum, the SRP bridge, the
habitat supervisor, systemd units, cgroups, network namespaces, bubblewrap, or
a long-lived privileged daemon.

### Managed Node.js hosting

Source: <https://www.20i.com/us/nodejs-hosting>

- Micro: 1 core / 1 GB RAM / 25 GB SSD / 1 TB bandwidth, $10.99/month.
- Small: 1 core / 2 GB RAM / 50 GB SSD / 2 TB, $21.99/month.
- Medium: 2 cores / 4 GB RAM / 80 GB SSD / 4 TB, $43.99/month.
- Large: 4 cores / 8 GB RAM / 160 GB SSD / 5 TB, $87.99/month.
- Git, SSH, SFTP, `.env`, `ecosystem.config.js`, PM2-style process management,
  unlimited cron, Redis/Elasticsearch, CDN, SSL, and daily backups.
- This is a separate managed product, not the reseller shared plan.

Source: <https://docs.20i.com/managed-cloud-servers/install-nodejs-cloud-server>

- Node.js deployment requires a **Node.js Optimised Cloud Server**; other
  optimisation profiles cannot deploy Node.js apps.
- The app runs under PM2 from a document root.

**Compatibility conclusion:** it can run an ordinary Node web app, but it does
not provide root, systemd, cgroup v2, network namespaces, or bubblewrap. It is
not a valid host for the habitat layer or the authoritative two-service
runtime. It is also unnecessary for configuration A, because the static site
does not need a Node server.

### Unmanaged VPS

Source: <https://www.20i.com/us/vps>

- Full root access; Linux, BSD, or cPanel; one dedicated IPv4; London or
  Dallas; snapshots/backups; private VLAN, load balancers, and block storage
  available.
- The page lists Docker, Node.js, Python, PostgreSQL, VPNs, cron, and custom
  firewalls as possible because the customer controls the OS.
- 20i manages hardware and network; the customer manages security, software,
  and updates.
- Plans:
  - 1 core / 1 GB RAM / 25 GB SSD / 100 Mbps: $13.99/month
  - 2 cores / 2 GB RAM / 50 GB SSD / 100 Mbps: $19.99/month
  - 4 cores / 4 GB RAM / 75 GB SSD / 250 Mbps: $32.99/month
  - 6 cores / 8 GB RAM / 100 GB SSD / 500 Mbps: $65.99/month
  - 8 cores / 16 GB RAM / 200 GB SSD / 1 Gbps: $105.99/month
  - 10 cores / 32 GB RAM / 400 GB SSD: $263.99/month
  - 12 cores / 64 GB RAM / 800 GB SSD: $527.99/month
- Additional IPv4 addresses: $50/year each.

The pricing page does **not** state exact OS versions. Ubuntu 24.04
availability, cgroup v2, network namespaces, bubblewrap, and systemd behavior
must be confirmed in the order flow and with a diagnostic preflight after
provisioning. They are properties of the installed OS and kernel, not features
that 20i's pricing page guarantees.

**Minimum-size assessment:**

| Plan | Assessment for Noa + INFINITY |
| --- | --- |
| 1 GB / 1 core | Not viable. Node, Chromium, the runtime, and INFINITY cannot coexist safely. |
| 2 GB / 2 cores | **Unverified and not recommended as the floor.** It may boot the runtime, but two habitats plus Chromium and INFINITY leave little headroom. Measure before buying. |
| 4 GB / 4 cores | **Likely practical floor** for one or two lightly active inhabitants with tight cgroup limits. Still needs a measured memory test. |
| 8 GB / 6 cores | **Safer target** for two inhabitants, Chromium, backups, and INFINITY. |

The repository's preflight currently requires 4 vCPU, 8 GiB RAM, and 60 GiB
free disk for the full Genesis VI profile. A 4 GB VPS would fail that gate
until the runtime is measured and the limits are deliberately revised. Do not
lower the gate merely to fit a cheaper plan.

### DNS and Cloudflare Tunnel

Source: <https://docs.20i.com/domain-names/our-nameservers>

- 20i nameservers can be viewed and edited in My20i under **Manage Domains →
  Manage → Nameservers**.
- Nameserver changes usually take 6–8 hours and can take up to 24 hours.

Source: <https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/local-management/create-local-tunnel/>

- A locally managed Cloudflare Tunnel requires the website to be added to
  Cloudflare and the domain's nameservers changed to Cloudflare.
- `cloudflared tunnel route dns` creates a CNAME to the tunnel UUID.
- The tunnel connects outbound; no inbound port-forward is required.

**Compatibility conclusion:** a 20i-registered domain can be used with
Cloudflare Tunnel by exporting DNS records and changing nameservers to
Cloudflare. This moves DNS authority away from 20i. If keeping 20i DNS is a
hard requirement, use Tailscale Funnel instead, which uses a `*.ts.net` name.

### Tailscale Funnel

Source: <https://tailscale.com/kb/1223/funnel>

- Funnel is available on all Tailscale plans and is currently beta.
- It exposes a local service to the public internet through Tailscale relay
  servers.
- It requires MagicDNS, HTTPS certificates, and a Funnel node attribute.
- It only supports HTTPS ports 443, 8443, and 10000.
- It uses a `*.ts.net` DNS name and has non-configurable bandwidth limits.
- Public traffic is TLS-encrypted end to end between the client and the
  Tailscale client on the device.

**Compatibility conclusion:** this is the lowest-friction zero-cost public
path. It does not require a custom domain or 20i DNS changes, but the URL is
not a permanent brand and the service is beta.

## Three configurations

### A — Zero additional hosting cost

```text
20i reseller shared hosting
  └── static Astro portal, DNS, SSL, public assets
        │ browser calls https://<tunnel>/api/public/*
        ▼
Outbound tunnel (Cloudflare Tunnel or Tailscale Funnel)
        │ terminates TLS, forwards only to 127.0.0.1:8790
        ▼
MacBook Linux VM
  ├── Caddy public edge 127.0.0.1:8790  (only /healthz and /api/public/*)
  ├── Continuum control plane 127.0.0.1:8787 (operator/admin/SRP routes private)
  ├── SRP bridge 127.0.0.1:8788 (loopback only)
  └── Codex-owned INFINITY authority (loopback or private interface)
```

**Incremental hosting cost:** $0/month if the existing reseller plan already
includes the domain and hosting. Cloudflare's free plan and Tailscale's free
plan cover the tunnel. The only new recurring cost is model inference, capped
at $3 for the first 168-hour experiment. Electricity and the existing MacBook
are not new hosting charges.

**Requirements and limitations:**

- MacBook must be plugged in and kept awake; a closed lid normally sleeps.
- VM: Ubuntu 24.04, 4 vCPU, 8–12 GiB RAM, 60–100 GiB disk.
- The tunnel is outbound only; no router port-forward or public IP.
- Cloudflare Tunnel requires Cloudflare-managed DNS. Tailscale Funnel uses a
  `*.ts.net` URL and is beta.
- The static portal remains readable offline but cannot show live data.
- The local VM is not a 24/7 SLA host. A measured 168-hour run requires an
  always-on machine.

**What is built and tested now:**

- `deploy/local/install-local.sh` and the `--local` installer profile.
- Loopback public-edge Caddyfile with a public-route allowlist.
- Cloudflare Tunnel and Tailscale Funnel setup/validation scripts.
- Local health check that fails if 8787, 8788, or 8790 are publicly bound or
  if `/operator` or `/api/srp/*` is reachable through the edge.
- 20i static build, `.htaccess`, manifest, checksum, and pre-upload verifier.
- Migration export/verify/import with event-chain and identity checks.

**What is not tested:** an actual MacBook VM, an actual 20i upload, and a live
tunnel. Those require the operator's machine and account.

### B — Low-cost persistent 20i VPS

```text
20i unmanaged VPS (Ubuntu 24.04)
  ├── Caddy public TLS + static site
  ├── Continuum runtime + SRP bridge
  ├── INFINITY authority
  └── systemd, cgroup v2, namespaces, bubblewrap
```

**Incremental cost:** $19.99/month for 2 GB, $32.99/month for 4 GB, or
$65.99/month for 8 GB at list price, before any reseller discount. The reseller
discount is not public and must be checked in My20i. Add optional off-site
backup storage (about $0.70/month per 100 GB at Backblaze B2 list price) and
the $3 first-week inference ceiling.

**Decision:** do not buy the 2 GB plan. The repository's full preflight needs
8 GiB; 4 GB is the likely measured floor, and 8 GB is the safer target for two
inhabitants. No purchase is authorized by this document.

**Requirements to verify in the order flow or after provisioning:**

- Ubuntu 24.04 image availability.
- Kernel 6.1 or newer.
- cgroup v2 with `cpu`, `memory`, and `pids` controllers.
- `unshare -n`, veth, iptables, and bubblewrap.
- systemd as PID 1.
- 60 GiB free disk for the full profile.
- One dedicated IPv4 and DNS control.

### C — Hybrid, provider-independent

```text
20i static frontend + DNS + public assets
        │
        ▼
Interchangeable compute worker (Mac VM, 20i VPS, or other)
  ├── durable /var/lib/portzero state root
  ├── Continuum + SRP bridge + INFINITY
  └── outbound public edge / tunnel
```

The frontend never contains the authoritative state. The worker can move. The
migration bundle carries identities, messages, projects, habitats, artifacts,
memories, budgets, experiment state, provider weights, and the event chain.
Secrets in `/etc/portzero` are intentionally excluded and must be
reprovisioned on the new host.

**Limitation:** this is stop-and-move, not live replication. Do not run two
workers against the same root at once. A future live-replication design would
need a lease/epoch protocol and conflict resolution; it is not claimed here.

## Exact incremental cost summary

| Configuration | Hosting | Tunnel | Inference | Other |
| --- | --- | --- | --- | --- |
| A — local Mac VM + 20i static | $0 incremental if the reseller plan already covers the domain | $0 (Cloudflare free or Tailscale free) | $3 hard cap for the first 168 hours | Electricity; MacBook wear; no 24/7 SLA |
| B — 20i 2 GB VPS | $19.99/month list; reseller discount unknown | Not required | $3 first week | 2 GB is unverified and below the current preflight floor |
| B — 20i 4 GB VPS | $32.99/month list | Not required | $3 first week | Likely floor; needs measurement |
| B — 20i 8 GB VPS | $65.99/month list | Not required | $3 first week | Safer target; meets current 8 GiB gate |
| C — 20i static + interchangeable worker | $0 when the Mac is the worker; VPS price only when a cloud worker is active | $0 | $3 first week | Manual stop-and-move; no live replication |

All prices are 20i US list prices before tax, promotions, and reseller
discounts. They are not quotes.

## Local package validation (2026-12-14)

Configuration A's software path was exercised in a Manus Ubuntu 24.04 aarch64
sandbox, not on the user's MacBook. The full installer completed with
`--continuum-only --skip-preflight`; it installed Node 22.23.4, pnpm 11.25.0,
Playwright Chromium, Caddy 2.6.2, 19 built routes, and the systemd units. The
continuum, bridge, and Caddy units were started manually and all became active.
`deploy/local/healthcheck-local.sh --json` returned `ok:true`,
`privateRoutesBlocked:true`, and `loopbackOnly:true`; the services were then
stopped and no listener remained on 8787, 8788, or 8790.

The activation preflight correctly refused to enable autonomous execution on
that host: it passed 34 checks, skipped 2, and failed only the 60 GiB free-disk
floor with 34 GiB available. The gate was not bypassed. The smoke test also
found two installer defects that are now fixed and covered by tests: the bridge
user could not traverse the mode-700 state root, and it had no writable pnpm
config directory.

This validates the installer, units, local edge filter, bridge, backup/restore,
migration, and healthcheck mechanics in a Linux VM-like environment. It does
not validate a real MacBook, a 20i VPS image, a live tunnel, or INFINITY.

## Remaining deployment requirements

1. **20i access:** confirm the reseller plan, the domain/package that will
   host the portal, the document root, SSH/SFTP host and port, and whether the
   plan's reseller discount applies to VPS or managed Node products.
2. **Domain/DNS decision:** keep 20i DNS with Tailscale Funnel, or move the
   zone to Cloudflare for a custom Cloudflare Tunnel hostname.
3. **MacBook VM:** create the Ubuntu 24.04 VM, allocate 4 vCPU / 8–12 GiB /
   60–100 GiB, keep it awake, and run the local installer.
4. **Codex-owned INFINITY:** provide a reachable endpoint and the shared SRP
   HMAC secret. The repository does not include or replace INFINITY.
5. **Model provider:** provide an approved OpenAI-compatible endpoint, model
   ID, key, and current per-million-token prices. The $3 cap cannot be enforced
   for an unpriced remote provider.
6. **Operator secrets:** admin token, read-only token, SRP token, bridge HMAC
   secret, and inhabitant tokens. Generate them outside Git.
7. **First-contact session:** a real human enters, sends a message, leaves,
   returns, and finds independently completed work. This has not happened yet.
8. **168-hour measurement:** only after activation gates, two inhabitants,
   SRP conformance, backups, restore drill, and a continuously awake host.

## Claims that are not made

- No 20i VPS or managed Node plan was purchased.
- No 20i upload or live tunnel was performed.
- No MacBook VM was accessed or measured.
- No live INFINITY endpoint was supplied.
- No first contact, 24/7 operation, or 168-hour experiment occurred.
- No claim of consciousness, legal personhood, or real-world authority.
