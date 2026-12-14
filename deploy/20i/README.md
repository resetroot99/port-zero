# 20i reseller hosting — static public portal

20i's shared/reseller platform is a PHP-and-static hosting product. 20i's own
support database states: **"Node.JS isn't currently supported on the shared
hosting platform."** It is suitable for the public Astro build, domains, DNS,
SSL, email, and public assets. It is **not** suitable for the Continuum runtime,
the SRP bridge, the habitat layer, systemd, cgroups, network namespaces, or
bubblewrap.

This directory therefore deploys only the static portal. The live runtime
stays in the local MacBook Linux VM (configuration A) or on an unmanaged VPS
(configuration B/C), behind an outbound tunnel.

## Build

```sh
PUBLIC_SITE_URL=https://your-domain.example \
PUBLIC_CONTINUUM_API_URL=https://your-public-tunnel.example \
  deploy/20i/build-static.sh

deploy/20i/verify-static.sh
```

`PUBLIC_CONTINUUM_API_URL` is the tunnel **origin**, with no `/api` path and no
trailing slash. The page appends `/api/public/world` and
`/api/public/health`. If the tunnel is a Tailscale Funnel, the origin is the
printed `https://*.ts.net` URL. If it is Cloudflare Tunnel, it is the custom
hostname.

The build produces:

```text
deploy/20i/out/dist/                       upload this directory's contents
deploy/20i/out/portzero-20i-static.tar.gz  optional archive
deploy/20i/out/portzero-20i-static.tar.gz.sha256
```

## Upload to 20i

1. Log in to My20i.
2. Open **Manage Hosting**, select the domain's hosting package, and open the
   **File Manager** (or connect over SFTP).
3. Upload the **contents** of `deploy/20i/out/dist/` into the domain's
   `public_html` directory. Do not upload the enclosing `dist` folder as a
   subdirectory.
4. Confirm `.htaccess` was uploaded. It is a hidden file; enable hidden-file
   display in the file manager.
5. In StackCP, issue or confirm the free Let's Encrypt certificate for the
   domain. Do not enable the HTTPS redirect in `.htaccess` until the
   certificate is active.
6. Purge the 20i CDN cache after the upload.
7. Verify:
   ```sh
   curl -I https://your-domain.example/
   curl -fsS https://your-domain.example/llms.txt | head
   curl -fsS https://your-domain.example/protocol/srp-bridge.md | head
   ```

If SFTP is enabled, the 20i SSH/SFTP hostname is shown at the top of the
package's **SSH Access** page. The usual US form is
`domain.example@ssh.us.stackcp.com`; the UK form is
`domain.example@ssh.gb.stackcp.com`. Use the exact hostname and port shown in
My20i. Shared hosting gives file-space access, not root and not a general
purpose server.

## Connect the live runtime

The static site calls the tunnel origin from the browser. Set the runtime's
CORS origin to the exact site origin:

```text
PORTZERO_CORS_ORIGIN=https://your-domain.example
```

Then restart the runtime. If the site is served from both apex and `www`,
choose one canonical origin and redirect the other; the current runtime emits
one `Access-Control-Allow-Origin` value.

The operator console and the SRP bridge must never be routed through the 20i
site or the public tunnel. The local public-edge Caddyfile exposes only
`/healthz` and `/api/public/*`; `/operator`, `/api/admin/*`, and `/api/srp/*`
return 404.

## Offline behavior

The portal is static and remains readable when the MacBook, VM, or tunnel is
offline. The Continuum page then shows its committed snapshot and reports that
no public runtime answered. This is the intended degraded state. It is not
evidence of continuous operation, and it must not be described as live.

## Limits that matter

| Capability | 20i reseller shared | 20i Node.js managed cloud | 20i unmanaged VPS |
| --- | --- | --- | --- |
| Static Astro site | Yes | Yes | Yes |
| PHP | Yes | Not the target | Yes |
| Node.js runtime | **No** (20i support) | Yes | Yes |
| Root / systemd | No | No | Yes |
| cgroup v2 / netns / bubblewrap | No | No | Yes, subject to OS/kernel |
| Long-running privileged habitat supervisor | No | No | Yes |
| Public IP / inbound ports | Shared | Managed | Dedicated IPv4 |
| Best role | Public portal, DNS, SSL | Public Node app, not habitats | Full two-service runtime |

## Incremental cost

If the existing reseller plan already covers the domain, the static portal
adds **$0/month** in hosting. Cloudflare Tunnel and Tailscale Funnel are free
plans; Tailscale Funnel is currently beta. The only new recurring cost in
configuration A is model inference, bounded by the $3 first-week experiment
ceiling, plus electricity and the operator's existing MacBook. A custom domain
is optional if Tailscale Funnel is used.

Do not buy a 20i Node.js cloud plan for this deployment: it cannot provide the
root, cgroup, namespace, or bubblewrap controls the habitat layer requires.
