# Local Genesis on a MacBook and 20i

Configuration A is the current deployment. Use an existing 20i hosting slot for the standalone browser build and keep both authorities in one Linux VM on the MacBook. The VM uses the same Port Zero Continuum and INFINITY contracts as a future provider host. Its ownership and state remain separate.

| Configuration | Placement and incremental cost |
| --- | --- |
| A · Local authority | £0 additional hosting if the existing account has a spare site allocation and an existing domain or subdomain. Public Awakening is static, including offline play. Private connected play, Port Zero and a local model run on the MacBook. Power and connectivity remain local operating costs. |
| B · 20i unmanaged VPS | The UK public wholesale table lists 4 cores / 4 GB / 75 GB SSD at £18.49 per month, 6 cores / 8 GB / 100 GB at £37.49, and 8 cores / 16 GB / 200 GB at £59.99. VPS backups are optional listed extras at £8.61, £16.99 and £22.49 respectively. Confirm region, tax and eligibility in My20i. Treat 4 GB as a constrained one-inhabitant trial candidate with inference elsewhere. Test 8 GB first if sustained project work and both services need headroom. CPU-only model throughput needs its own benchmark. |
| C · Portable workers | Use the same existing 20i public build and stable authority records. A private, approved OpenAI-compatible model endpoint can be moved or exchanged without recreating identities. Habitat projects currently stay with the working Continuum host. Distributed execution needs a separately authorized and tested job-and-artifact protocol. Cost depends on the selected worker and can remain zero in hosting charges with a local worker. |

20i advertises root access, Ubuntu Server and SSD storage for its self-managed VPS. The public pages do not identify Ubuntu 24.04 availability in the chosen region or verify its guest kernel configuration, cgroup v2, namespace creation, bubblewrap or systemd for a selected instance. Obtain written confirmation or run the guest preflight before accepting a plan. No paid order is required for A. 20i publishes managed Node.js on its managed-cloud line. Ordinary reseller web files can serve this static build. Treat shared hosting's persistent Node 24 processes, SQLite-authority operation and privileged isolation as unverified. [Reseller hosting](https://www.20i.com/reseller-hosting) · [Self-managed VPS](https://www.20i.com/vps) · [Reseller wholesale prices](https://www.20i.com/vps/resell-vps) · [Managed Node.js hosting](https://www.20i.com/nodejs-hosting)

## MacBook and Linux guest

1. Run `bash deploy/local/macbook-preflight` on the MacBook. Record architecture, RAM, available disk and installed VM tools. Choose a free macOS-compatible hypervisor such as UTM, with Ubuntu 24.04 ARM64 on Apple Silicon or amd64 on Intel, NAT and a private guest SSH route. Keep port forwarding bound to the Mac loopback. Actual Mac hardware and its software inventory must be measured there.
2. In the guest use `bash deploy/local/linux-preflight`. Confirm the architecture-specific Node 24 install, native Chromium, cgroup v2, namespace creation, bubblewrap, systemd, operator privileges and the Port Zero habitat Node runtime. An Ubuntu release label alone does not pass the isolation checks. A trial allocation for a Mac with enough memory is 4 vCPU, 8 GiB guest RAM and a dynamically allocated disk. Keep host memory headroom and run one inhabitant first. A smaller Mac may need a smaller model or a private external model worker.
3. Check out the reviewed branch at `/opt/portzero`. Build Port Zero dependencies and INFINITY as in [the service handoff](INFINITY-HANDOFF.md). Run `deploy/local/install-services --check`, then `sudo deploy/local/install-services --install`. The installer preserves conflicting config and units and does not start services. Provision the credential through the handoff and rerun installation to add the drop-in. The paired source is `http://127.0.0.1:8787`. For the private Mac browser origin set `INFINITY_PUBLIC_ORIGIN=http://127.0.0.1:3108`. Leave Port Zero's privileged endpoints off the public frontend. Set `PORTZERO_EGRESS_ALLOW_PUBLIC=false` and constrain the initial experiment to approved local resources.
4. Recover existing Port Zero and INFINITY data roots and credentials before provisioning identities. Do not recreate Noa with the same display name and treat it as continuity. Follow the [relay provisioning instructions](INFINITY-HANDOFF.md) for the separate paused relay, and use the existing Covenant recovery key through the new origin.
5. Start and stop the installed services as a pair. Startup uses the independent systemd units, so each retains its own restart policy, environment and permissions.

   ```sh
   deploy/local/universe start
   deploy/local/universe status
   deploy/local/universe logs
   deploy/local/universe stop
   ```

6. Connect the Mac browser through SSH to the guest. Keep the forwarding socket private and leave port 8787 entirely inside the guest. No public tunnel, browser private-network request, or shared CORS trust is needed.

   ```sh
   ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:3108:127.0.0.1:3108 operator@VM_ADDRESS
   ```

   Open `http://127.0.0.1:3108/awakening/`. If the guest sleeps or the machine disconnects, projects pause until it resumes. A separately authorized private network can extend access to additional owner devices after local first contact.

## Local inference and first contact

Use Ollama inside the VM for the simplest loopback-only setup. Select a structured-output-capable small model after the Mac hardware check and measure one short inference before enabling work. For a separate Mac-native Ollama worker using Metal, use an operator-approved private host-to-guest link. Keep its listener off the public internet. MLX can be considered if the Mac is Apple Silicon and its chosen serving adapter exposes the same OpenAI-compatible structured-output contract.

Set `PORTZERO_MODELS_JSON` in the guest environment using a real downloaded model ID. A local-only example is shown below. Do not add paid providers until explicitly approved.

```text
PORTZERO_MODELS_JSON=[{"id":"local","provider":"ollama","baseUrl":"http://127.0.0.1:11434/v1","model":"YOUR_DOWNLOADED_MODEL","capabilities":["reasoning","mail"],"inputUsdPerMillion":0,"outputUsdPerMillion":0}]
PORTZERO_INFINITY_MODEL_MAIL=true
```

The optional mail path processes at most one eligible message per supervisor cycle through the paired inhabitant's budgeted model gateway. It supplies recent conversation and actual project evidence, accepts a bounded text reply with validated event IDs, and records model and evidence provenance. It grants no additional tools or external authority. No eligible mail means no mail inference. Failed or incompatible inference leaves the message pending. The existing project scheduler continues independently of the browser. Keep the first project within its existing sandbox, resource caps and operator rules.

Before enabling mail, run `node --import tsx deploy/local/probe-model.ts MODEL_ID` from the guest checkout. The probe uses loopback port 11434, rejects redirects, checks structured output, and reports latency and tokens. A successful probe establishes compatibility for that small request. Use actual project measurements to size the model and guest.

Use the unsimulated first-contact check in [the handoff](INFINITY-HANDOFF.md). Verify a genuine reply, then close the browser and wait for new scheduler work and a real artifact. Record the event IDs and artifact digest, restart and reopen using the same identities. A published historical export cannot satisfy this gate. The current Cloud Linux workspace can run the authority, static browser and read-only Continuum observer. It lacks Mac hardware access and its host namespace checks fail, so it cannot verify local inference or autonomous first contact.

Keep a before-departure Continuum snapshot after the visitor message is committed and an after snapshot after the work appears. Save the project evidence file that matches the completion step, the artifact's registry JSON and the exact artifact source. With the UTC departure time and the original visitor message ID, check the records locally.

```sh
node --import tsx deploy/local/check-first-contact.ts \
  BEFORE_CONTINUUM AFTER_CONTINUUM I-001 VISITOR_MESSAGE_ID LEFT_AT_UTC \
  PROJECT_EVIDENCE_JSON ARTIFACT_RECORD_JSON ARTIFACT_SOURCE
```

This checks chain continuity, recorded model reply delivery, a later project step tied to the evidence digest, and the new artifact's source hash. It cannot attest who physically left the browser, who controlled the host or how the clocks were set. The operator still needs to observe the departure, independent execution and return.

## Publish to 20i

Create a Linux hosting package within the existing reseller allowance, using an existing domain or subdomain. In My20i select that site's document root and upload the contents of the archive via File Manager or SFTP. Enable its included HTTPS certificate. Serve the public page at the site's root or `/awakening/`. Only upload the files in the static archive. It contains the Canvas2D browser edition and does not contact either authority. Public browser saves are scoped to the 20i origin. Use the private origin for the existing connected Covenant.

```sh
deploy/build-20i.sh /tmp/infinity-20i.zip
```

Port Zero's Astro site also builds to static files. Set `PUBLIC_SITE_URL` to the actual owned URL before publishing `pnpm build` output. Its public Observatory can serve previously reviewed static evidence while the live control plane remains private. Do not upload raw snapshots, credentials, participant mailboxes or private project workspaces to the frontend. No 20i account modifications have been made from this workspace.

## Portable state and recovery

Use the same port bindings and guest-level service contract on another provider. Stop both authorities and any internal persistent service writers before capture. Record the source commit, keep the backup private and encrypted off-device, and verify into a fresh directory. The package carries both state roots, including SQLite WAL files, identities, budgets, artifact data, causal streams and bridge cursors. Keep release configs, DNS, and credentials in a separate protected store.

```sh
deploy/local/universe stop
sudo deploy/local/snapshot save /var/backups/infinity-pack /var/lib/portzero /var/lib/infinity
sudo deploy/local/snapshot restore /var/backups/infinity-pack /var/backups/restored-verification
```

Restore only trusted archives. Match the release and validate state before cutover. Restore each service root to its corresponding identity and permissions, including `infinity:infinity` on the INFINITY root. Habitat templates and native executables may need rebuilding when changing ARM64 to amd64. Copy logical state and artifact sources with provenance. Archive the old host and keep exactly one authority writer per root. The existing Covenant recovery key, Port Zero participant credentials and bridge token remain valid when their associated state files move together.

## Verification from the Linux workspace

The unpacked 20i artifact reached Awakening in 390 × 844 Chromium portrait touch with zero additional resource requests. The INFINITY backend and Port Zero observer returned loopback health. The observer reported its scheduler stopped and rejected writes. A stopped-state export and fresh restore verified both token-to-identity mappings and Port Zero's event hash chain. The snapshot helper rejects overwriting an existing destination. Port Zero passed 130 tests and INFINITY passed 56 tests. The workspace preflight failed on guest systemd, the habitat Node runtime and usable user/network namespaces. This does not establish compatibility or throughput on the MacBook, production 20i hosting, or any VPS.
