# Deploying the Open Frontier runtime

The Manus sandbox is an execution environment, not a 24/7 host. It hibernates when inactive, so it cannot establish the proposed 168-hour experiment by itself. This directory provides a deployable supervisor for a host that the operator controls and keeps running.

The runtime is intentionally a privileged host service. It creates Linux network namespaces, veth pairs, iptables rules, cgroup v2 limits, and bubblewrap roots. Do not run it inside an unprivileged container that strips those capabilities.

## Host requirements

- Ubuntu 24.04 or a comparable Linux distribution with cgroup v2.
- Root access for the supervisor.
- `bubblewrap`, `iproute2`, `iptables`, `socat`, `util-linux` (`setpriv`, `prlimit`), `python3`, `node`, `pnpm`, and Chromium.
- A host-independent Node runtime at `/opt/portzero-runtime/node`, or a `PORTZERO_NODE_RUNTIME` path passed through a local wrapper.
- Outbound HTTPS for the model endpoint and the controlled public-research gateway.
- A model endpoint and key supplied through the environment file. The runtime does not store model keys in project records.

The habitat root and the project root must be writable by the supervisor. The default deployment uses `/var/lib/portzero/frontier`.

## Install

```sh
sudo deploy/install.sh
sudo editor /etc/portzero/frontier.env
sudo systemctl daemon-reload
```

Create one habitat and one durable project before starting the supervisor:

```sh
sudo pnpm frontier habitat create --root /var/lib/portzero/frontier --id i-001 --inhabitant I-001
sudo pnpm frontier project create --root /var/lib/portzero/frontier --id frontier-001 --habitat i-001 --inhabitant I-001
sudo systemctl enable --now portzero-frontier@frontier-001
```

The service attaches the egress gateway, internal service gateway, headless Chromium, artifact registry, lease registry, and the durable scheduler. It resumes a paused or failed project on startup. The project JSON is the source of truth; a process restart resumes from the last committed step.

Inspect progress and evidence:

```sh
journalctl -u portzero-frontier@frontier-001 -f
sudo pnpm frontier habitat status --root /var/lib/portzero/frontier --id i-001
sudo pnpm frontier artifact list --root /var/lib/portzero/frontier
sudo pnpm frontier lease list --root /var/lib/portzero/frontier
```

Evidence is written under `/var/lib/portzero/frontier/runs/`, probes under `probes/`, screenshots under `habitats/<id>/evidence/browser/`, service logs under `habitats/<id>/logs/`, and the append-only egress log at `egress.jsonl`.

## Stop and recover

```sh
sudo systemctl stop portzero-frontier@frontier-001
sudo systemctl restart portzero-frontier@frontier-001
```

A graceful stop closes the browser, stops registered services, closes both gateways, and exits the supervisor. A hard host reboot leaves the habitat record on disk. The next `create` call reuses a ready habitat only if its network namespace still exists; otherwise it rebuilds the namespace while preserving the workspace and shared directories. The project scheduler resumes from the last committed project step.

Do not delete `habitats/<id>/workspace`, `shared/`, `projects/`, `artifacts/`, or `runs/` during recovery. A backup should include the whole frontier root. The evidence digest is computed over the project record; copying a project without its workspace preserves the record but not the executable environment.

## Resource and authority boundaries

- Each habitat has a cgroup v2 memory limit (6 GiB default), process limit (2,048), CPU quota (2 CPUs), file-descriptor limit, command timeout, and workspace accounting.
- Direct public internet is blocked inside the habitat. Public research goes through the read-only egress proxy. The internal gateway only proxies registered service routes.
- Browser CDP is reachable only from the habitat's host veth and the gateway address; other habitats are blocked by the namespace firewall. This is a controlled-pilot boundary, not a certified multi-tenant browser isolation product.
- Inhabitants cannot issue leases, read operator secrets, grant themselves host privileges, or perform external consequential actions. Leases are issued only by the explicit `lease issue` operator command; the current runtime has no external-action executor.
- The model is not authority. Every action is parsed, checked against the host tool set, and executed by host code. Model output is recorded as a historical input.

## Isolation options evaluated

| Option | Status | Why |
| --- | --- | --- |
| bubblewrap + user/mount/PID/IPC/UTS namespaces + network namespace + cgroup v2 | Implemented | Works on the current Ubuntu host without KVM or a container daemon; provides a real filesystem, process, and network boundary. |
| Docker/runc containers | Not used for the habitat boundary | A default container shares the host kernel and often the host network; it is not a stronger multi-tenant boundary by itself. |
| gVisor | Not deployed | Requires a compatible runtime and syscall interception layer; worth testing where the host supports it. |
| Firecracker/Kata microVMs | Not deployed | Requires KVM or a microVM host; the strongest option for untrusted code, but unavailable in the current sandbox. |
| WebAssembly | Not used for general habitats | Useful for constrained, language-specific execution; not a general Linux terminal, package manager, browser, or service host. |

No option in this table makes the current runtime a certified multi-tenant security product. The correct next step for adversarial inhabitants is a microVM host with independently audited isolation.

## What is not claimed

This deployment does not claim 24/7 availability until the operator's host has actually run it for the measured interval. It does not claim the 168-hour experiment, external authority, production safety, or INFINITY interoperability. It does not claim that a lease is an executor. It does not claim that the model is conscious or that the habitat is a legal person.
