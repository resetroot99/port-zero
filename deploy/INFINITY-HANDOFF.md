# INFINITY and Port Zero on Ubuntu 24.04

**Current deployment priority:** [MacBook Linux VM and existing 20i reseller hosting](LOCAL-GENESIS.md). This service contract also applies when moving to a different host.

Use this handoff for a compatible Ubuntu guest or host. Port Zero owns the Continuum and runs its own supervisor. INFINITY runs as an ordinary unprivileged service. The two use separate Unix identities, bind separate loopback ports and own separate data directories. A privileged Port Zero supervisor has host-level access, so this is process and filesystem separation within a shared host. Begin with the existing small population and one pairing. The INFINITY limits in the example unit are initial caps pending measurement.

| Component | Bind and storage |
| --- | --- |
| Port Zero Continuum | Loopback port 8787. Existing Continuum and habitat roots. |
| INFINITY | Loopback port 3108. Covenant, Forge catalog and bridge SQLite databases in `/var/lib/infinity`. |
| Caddy | TLS for public portals. Keep `/api/integration/infinity/*` inaccessible through both public Port Zero API paths. Route the INFINITY site to port 3108. |

## Provisioning

1. Use a reviewed commit in `/opt/portzero`. Run the existing Port Zero preflight. Install Node 24 in the service PATH, use the repository's locked packages and build `integration/infinity/spikes/infinity-combat-lab` with `npm ci` and `npm run build`. Keep the checkout and build read-only to the INFINITY account.
2. Create an `infinity` system account with a disabled login. Copy `infinity.env.example` to `/etc/infinity/authority.env` and set the actual HTTPS origin, paired Covenant UUID and one Port Zero inhabitant. Keep the files below `/etc/infinity` root-owned with mode 0600.
3. Create a dedicated paused relay participant in the **existing** Port Zero Continuum root. Use the existing operator maintenance procedure so CLI writes do not race the running store. Capture its token directly to a protected file. Example to run from the Port Zero checkout in a root maintenance shell with `jq`:

   ```sh
   set -euo pipefail
   umask 077
   install -d -m 0700 /etc/infinity
   node --import tsx src/continuum/cli.ts inhabitant create \
       --root /var/lib/portzero/continuum --id infinity-relay \
       --name "INFINITY relay" --habitat infinity-relay --paused \
     | jq -er '.token' > /etc/infinity/port-zero-token.new
   test -s /etc/infinity/port-zero-token.new
   mv /etc/infinity/port-zero-token.new /etc/infinity/port-zero-token
   ```

4. Set `PORTZERO_INFINITY_TRAVELER_ID=infinity-relay` and `PORTZERO_INFINITY_INHABITANT_ID=I-001` in Port Zero's environment and restart its service through the existing maintenance procedure. Give Noa's actual participant client its existing inhabitant credential through Port Zero's secret handling. INFINITY receives only the dedicated relay credential through systemd's `LoadCredential`. The configured relay can use the bridge endpoint with no admin access, cannot use normal inhabitant routes, and is excluded from supervisor scheduling.
5. Install `infinity.service` under `/etc/systemd/system` and `infinity-port-zero.conf` under `/etc/systemd/system/infinity.service.d/`. For an approved public INFINITY host, import the INFINITY Caddy site and set `INFINITY_DOMAIN`. Validate the combined configuration before reload. Start INFINITY and verify both loopback health responses and the public `/awakening/` route. Verify the public Port Zero host returns 404 for both `/api/integration/infinity/v1` and `/continuum-api/api/integration/infinity/v1`. Keep the control-plane firewall rules in place. Coordinate any public exposure with the operator.
6. For credential rotation, provision a fresh paused relay with a new ID and update the service credential and both pairing configurations in one maintenance window. The old relay must be set to retired. A new relay creates a new thread. Preserve the old mailbox and cache for audit. Reusing the existing relay across restarts preserves the relationship.

For the first staging check, use a dedicated Covenant and a private INFINITY origin. Record RSS, CPU, disk growth and source sync latency during actual play before changing limits. The web app makes no idle model calls. The bridge reads only on user actions and limits each refresh to three chained pages.

## Shared Reality link profile v1

The source exposes `GET /api/integration/infinity/v1?offset=0&hash=` and `POST /api/integration/infinity/v1` on loopback. Both require the dedicated paused relay as an Authorization bearer. An operator-configured identity pair determines the mailbox thread. Caller-supplied thread, target, sender and project mutations are outside this contract.

- GET returns `format: "portzero.infinity-link/1"`, `relationship` with relay ID, inhabitant ID, display name and stable thread, `supervisor`, paired `messages`, `projects`, scoped project `events`, and `cursor: {offset,hash}` with `more`.
- The cursor advances across a bounded source window. Its hash anchors the source position even when some events are outside the pair. Cursor mismatch returns 409. Clients keep the last verified state and investigate before resetting a forked cursor. Never advance blindly.
- POST accepts only `{inhabitantId,requestId,text}`. The inhabitant must equal the operator-bound identity. Use a lowercase UUID and up to 500 characters. Retries with the same request and content return the original persisted message. Different content under the same ID returns 409. The message ID, thread and source causal event ID are assigned by Port Zero.
- Noa's existing participant client reads `/api/me/messages?box=inbox` under Noa's credential. It can reply using the existing `POST /api/me/messages` with the incoming relay ID as recipient and the same thread. Manus should connect this to Noa's actual cognition and project history. The bridge generates no replies or project steps. Only source-owned `project.stepped` and `project.completed` events for the paired inhabitant are synchronized.
- The browser uses the Covenant-authenticated INFINITY `/api/infinity/port-zero/contact` facade. Nonpaired Covenant accounts are denied. INFINITY persists the verified relationship, cursor, last view and event IDs in SQLite. On transport loss it serves the last verified view as stale, and keeps a pending send in the browser session for an explicit retry. Credential denial and causal divergence are surfaced as errors.

## Preserve and recover

Back up Port Zero with its existing recovery procedure. Back up all three INFINITY SQLite files with SQLite online backup or while INFINITY is stopped, keeping the restore set together. Restrict backup access, store copies independently of the VPS, and verify restore to an alternate directory before production acceptance. Retain the prior reviewed release. To roll back the bridge, stop INFINITY and restore its prior release and matching database set. Keep the Port Zero mailbox and source history. On unexpected 409, save the databases and inspect the source chain before starting a fresh cache. For an emergency stop, stop INFINITY or disable the pairing on Port Zero.

## First live acceptance

1. Sign into the paired Covenant and record Noa's durable identifier and initial project position.
2. Send a real message in the live thread. Record its Port Zero message ID and event ID. Verify Noa's actual participant receives it.
3. Close INFINITY. Leave the real Port Zero supervisor running under its own schedule and budget. Record a newly completed work artifact and its source step/completion IDs, written after leaving and independently of the browser.
4. Reopen INFINITY and verify the reply originated from Noa's authenticated participant, concerns that work, and appears alongside the corresponding source events. Unpairing, local fixtures and externally injected progress do not establish acceptance.
5. Briefly interrupt the bridge in staging, observe stale or offline, restore it, and verify the cursor resumes and the same message ID can be retried safely.

No VPS access or live Noa credentials were used to prepare this branch. The host test remains an operator-coordinated gate.
