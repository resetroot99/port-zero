#!/usr/bin/env bash
# Port Zero Genesis VI host preflight.
#
# This script inspects a candidate Ubuntu 24.04 host before any inhabitant is
# activated. It does not install packages, start services, create identities, or
# spend model budget. It exits non-zero if a fatal check fails.
set -uo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
STATE_ROOT="${PORTZERO_STATE_ROOT:-/var/lib/portzero}"
ENV_FILE="${PORTZERO_CONTINUUM_ENV:-/etc/portzero/continuum.env}"
BRIDGE_ENV="${PORTZERO_BRIDGE_ENV:-/etc/portzero/bridge.env}"
HOST_ENV="${PORTZERO_HOST_ENV:-/etc/portzero/genesis-vi.env}"
JSON=0
REPORT=""
ALLOW_NON_UBUNTU=0
SKIP_NETWORK=0
SKIP_BROWSER=0
SKIP_ISOLATION=0
CONTINUUM_ONLY=0
NO_FAIL=0
QUIET=0
LOCAL=0
CHECKS=()
CHECKS_JSON=""
SEPARATOR=""
FAILURES=0
WARNINGS=0
PASSES=0
SKIPS=0

usage() {
  cat <<'EOF'
Usage: sudo deploy/genesis-vi/preflight.sh [options]

Options:
  --json                 Print only the JSON report to stdout.
  --report PATH          Also write the JSON report to PATH.
  --allow-non-ubuntu     Downgrade an unsupported OS from failure to warning.
  --skip-network         Skip outbound network checks (still checks local sockets).
  --skip-browser         Skip the headless Chromium smoke test.
  --skip-isolation       Skip bubblewrap and namespace checks.
  --continuum-only       Do not require an INFINITY backend health endpoint.
  --local                Validate the loopback public-edge profile instead of
                         a public Caddy site and ACME certificate.
  --no-fail              Always exit 0 after writing the report.
  --quiet                Suppress per-check terminal output.
  --help                 Show this help.

Environment:
  PORTZERO_STATE_ROOT    Durable state root (default /var/lib/portzero).
  PORTZERO_INFINITY_BASE_URL
                         INFINITY backend base URL, if installed.
  PORTZERO_DOMAIN        Public DNS name, if configured.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --json) JSON=1 ;;
    --report) REPORT="${2:-}"; shift ;;
    --allow-non-ubuntu) ALLOW_NON_UBUNTU=1 ;;
    --skip-network) SKIP_NETWORK=1 ;;
    --skip-browser) SKIP_BROWSER=1 ;;
    --skip-isolation) SKIP_ISOLATION=1 ;;
    --continuum-only) CONTINUUM_ONLY=1 ;;
    --local) LOCAL=1 ;;
    --no-fail) NO_FAIL=1 ;;
    --quiet) QUIET=1 ;;
    --help|-h) usage; exit 0 ;;
    *) echo "Unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

# Activation runs without an explicit --local flag; infer the profile from the
# installed host configuration so a local VM is not failed for lacking public
# DNS or an ACME certificate.
if [[ "${LOCAL}" -eq 0 && -r "${HOST_ENV}" ]]; then
  profile="$(awk -F= '/^PORTZERO_DEPLOYMENT_PROFILE=/{print $2; exit}' "${HOST_ENV}")"
  if [[ "${profile}" == "local" ]]; then LOCAL=1; fi
fi

log() {
  if [[ "${QUIET}" -eq 0 ]]; then
    printf '%s\n' "$*" >&2
  fi
}

json_escape() {
  printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g; s/\t/\\t/g' | tr '\n' ' '
}

add_check() {
  local id="$1" category="$2" status="$3" detail="$4"
  case "${status}" in
    pass) PASSES=$((PASSES + 1)) ;;
    warn) WARNINGS=$((WARNINGS + 1)) ;;
    fail) FAILURES=$((FAILURES + 1)) ;;
    skip) SKIPS=$((SKIPS + 1)) ;;
  esac
  CHECKS+=("${status}|${id}|${category}|${detail}")
  CHECKS_JSON="${CHECKS_JSON}${SEPARATOR}{\"id\":\"$(json_escape "${id}")\",\"category\":\"$(json_escape "${category}")\",\"status\":\"${status}\",\"detail\":\"$(json_escape "${detail}")\"}"
  SEPARATOR=","
  log "[$(printf '%s' "${status}" | tr '[:lower:]' '[:upper:]')] ${id}: ${detail}"
}

have() { command -v "$1" >/dev/null 2>&1; }

check_os() {
  local id="" version="" arch
  if [[ -r /etc/os-release ]]; then
    # shellcheck disable=SC1091
    . /etc/os-release
    id="${ID:-}"
    version="${VERSION_ID:-}"
  fi
  arch="$(uname -m)"
  if [[ "${id}" == "ubuntu" && "${version}" == "24.04" ]]; then
    add_check os host pass "Ubuntu ${version} on ${arch}."
  elif [[ "${ALLOW_NON_UBUNTU}" -eq 1 ]]; then
    add_check os host warn "Detected ${id:-unknown} ${version:-unknown} on ${arch}; Ubuntu 24.04 is the tested target."
  else
    add_check os host fail "Detected ${id:-unknown} ${version:-unknown} on ${arch}; install Ubuntu 24.04 LTS or pass --allow-non-ubuntu for a diagnostic run."
  fi
  if [[ "${arch}" == "x86_64" || "${arch}" == "aarch64" ]]; then
    add_check architecture host pass "Supported architecture ${arch}."
  else
    add_check architecture host fail "Unsupported architecture ${arch}; use x86_64 or aarch64."
  fi
}

check_privilege() {
  if [[ "${EUID}" -eq 0 ]]; then
    add_check privilege host pass "Running as root; the installer can create namespaces, cgroups, and system units."
  else
    add_check privilege host warn "Not running as root; isolation, storage, and unit checks may be incomplete. The installer itself requires root."
  fi
}

check_kernel() {
  local release
  release="$(uname -r)"
  if printf '%s\n%s\n' "6.1" "${release%%-*}" | sort -V -C; then
    add_check kernel host pass "Kernel ${release} is at least 6.1."
  else
    add_check kernel host fail "Kernel ${release} is older than 6.1; cgroup v2 and namespace behavior are not validated."
  fi
}

check_systemd() {
  if ! have systemctl; then
    add_check systemd host fail "systemctl is missing; this package requires systemd."
    return
  fi
  local state
  state="$(systemctl is-system-running 2>/dev/null || true)"
  case "${state}" in
    running) add_check systemd host pass "systemd is running." ;;
    degraded) add_check systemd host warn "systemd is degraded; inspect failed units before installation." ;;
    *) add_check systemd host fail "systemd is not the active init system (state: ${state:-unknown})." ;;
  esac
}

check_cgroup() {
  if [[ -r /sys/fs/cgroup/cgroup.controllers ]]; then
    local controllers
    controllers="$(cat /sys/fs/cgroup/cgroup.controllers)"
    if [[ "${controllers}" == *cpu* && "${controllers}" == *memory* && "${controllers}" == *pids* ]]; then
      add_check cgroup host pass "cgroup v2 exposes cpu, memory, and pids controllers."
    else
      add_check cgroup host fail "cgroup v2 is present but does not expose cpu, memory, and pids: ${controllers}"
    fi
  else
    add_check cgroup host fail "cgroup v2 is not mounted at /sys/fs/cgroup."
  fi
}

check_resources() {
  local cpus mem_kb mem_gb disk_kb disk_gb
  cpus="$(nproc 2>/dev/null || echo 0)"
  mem_kb="$(awk '/MemTotal/ {print $2}' /proc/meminfo 2>/dev/null || echo 0)"
  mem_gb=$((mem_kb / 1024 / 1024))
  disk_kb="$(df -Pk "${STATE_ROOT}" 2>/dev/null | awk 'NR==2 {print $4}' || true)"
  if [[ -z "${disk_kb}" ]]; then
    disk_kb="$(df -Pk / 2>/dev/null | awk 'NR==2 {print $4}')"
  fi
  disk_gb=$((disk_kb / 1024 / 1024))
  if [[ "${cpus}" -ge 4 && "${mem_gb}" -ge 8 && "${disk_gb}" -ge 60 ]]; then
    add_check resources host pass "${cpus} vCPU, ${mem_gb} GiB RAM, ${disk_gb} GiB free."
  else
    add_check resources host fail "${cpus} vCPU, ${mem_gb} GiB RAM, ${disk_gb} GiB free; minimum is 4 vCPU, 8 GiB, 60 GiB."
  fi
  if [[ "${cpus}" -ge 6 && "${mem_gb}" -ge 12 && "${disk_gb}" -ge 100 ]]; then
    add_check resources-target host pass "Meets the recommended 6 vCPU, 12 GiB, 100 GiB target."
  else
    add_check resources-target host warn "Below the recommended 6 vCPU, 12 GiB, 100 GiB target; two inhabitants may still fit within tighter limits."
  fi
}

check_commands() {
  local missing=() command
  for command in bwrap ip iptables socat setpriv prlimit caddy curl openssl tar sha256sum rsync git python3; do
    if ! have "${command}"; then missing+=("${command}"); fi
  done
  if [[ "${#missing[@]}" -eq 0 ]]; then
    add_check commands host pass "All required host commands are present."
  else
    add_check commands host fail "Missing commands: ${missing[*]}. Run deploy/genesis-vi/install.sh or install them explicitly."
  fi
  if have docker && docker compose version >/dev/null 2>&1; then
    add_check docker host pass "Docker Compose is available for the optional Forgejo/Verdaccio profile."
  else
    add_check docker host warn "Docker Compose is unavailable; internal Git/package services will be skipped unless installed separately."
  fi
}

check_node() {
  local node_bin="/opt/portzero-runtime/node/bin/node"
  if [[ ! -x "${node_bin}" ]]; then
    add_check node host fail "Missing host-independent Node runtime at ${node_bin}; install.sh can provision a pinned Node 22 tarball."
    return
  fi
  local version major
  version="$("${node_bin}" --version 2>/dev/null || true)"
  major="${version#v}"
  major="${major%%.*}"
  if [[ "${major}" =~ ^[0-9]+$ && "${major}" -ge 22 ]]; then
    add_check node host pass "Pinned Node ${version} is available."
  else
    add_check node host fail "Pinned Node version ${version:-unknown} is older than 22."
  fi
  local pnpm_bin="/opt/portzero-runtime/node/bin/pnpm"
  if [[ -x "${node_bin}" && -x "${pnpm_bin}" ]]; then
    add_check pnpm host pass "Pinned pnpm $("${node_bin}" "${pnpm_bin}" --version 2>/dev/null) is available at ${pnpm_bin}."
  elif have pnpm; then
    add_check pnpm host pass "pnpm $(pnpm --version 2>/dev/null) is available."
  else
    add_check pnpm host fail "pnpm is missing; install.sh pins it through Corepack/npm."
  fi
}

check_secrets() {
  if [[ -f "${ENV_FILE}" ]]; then
    local mode
    mode="$(stat -c '%a' "${ENV_FILE}" 2>/dev/null || echo unknown)"
    if [[ "${mode}" =~ ^[0-7]*00$ ]]; then
      add_check secrets host pass "${ENV_FILE} is not group/world readable (mode ${mode})."
    else
      add_check secrets host fail "${ENV_FILE} mode is ${mode}; use chmod 600."
    fi
    local admin srp
    admin="$(awk -F= '/^PORTZERO_ADMIN_TOKEN=/{print $2; exit}' "${ENV_FILE}")"
    if [[ "${#admin}" -ge 32 && "${admin}" != "replace-with-a-32-byte-random-token" ]]; then
      add_check admin-token host pass "Operator token is at least 32 characters."
    else
      add_check admin-token host fail "PORTZERO_ADMIN_TOKEN is missing or too short."
    fi
    srp="$(awk -F= '/^PORTZERO_SRP_TOKEN=/{print $2; exit}' "${ENV_FILE}")"
    if [[ "${#srp}" -ge 32 && "${srp}" != "replace-with-a-32-byte-random-token" && "${srp}" != "${admin}" ]]; then
      add_check srp-token host pass "SRP service token is separate from the operator token."
    else
      add_check srp-token host fail "PORTZERO_SRP_TOKEN must be at least 32 characters and different from PORTZERO_ADMIN_TOKEN."
    fi
    # Model configuration is intentionally left for the operator after install.
    # Do not let a placeholder stop the host preflight; fail closed later, before
    # inhabitants are created, if the runtime still cannot select a provider.
    if grep -q 'replace-with' "${ENV_FILE}"; then
      add_check secrets-placeholders host warn "${ENV_FILE} still contains optional model/provider placeholders; configure them before creating inhabitants."
    else
      add_check secrets-placeholders host pass "No obvious placeholder tokens in ${ENV_FILE}."
    fi
  else
    add_check secrets host warn "${ENV_FILE} does not exist yet; the installer creates it with placeholders."
  fi
  if [[ -f "${BRIDGE_ENV}" ]]; then
    local bridge_mode
    bridge_mode="$(stat -c '%a' "${BRIDGE_ENV}" 2>/dev/null || echo unknown)"
    if [[ "${bridge_mode}" =~ ^[0-7]*00$ ]]; then
      add_check bridge-secrets host pass "${BRIDGE_ENV} is not group/world readable."
    else
      add_check bridge-secrets host fail "${BRIDGE_ENV} mode is ${bridge_mode}; use chmod 600."
    fi
  else
    add_check bridge-secrets host warn "${BRIDGE_ENV} does not exist yet; the installer creates it with placeholders."
  fi
}

check_ports() {
  if ! have ss; then
    add_check ports host warn "ss is unavailable; cannot verify that the control plane and bridge are loopback-only."
    return
  fi
  local listeners
  listeners="$(ss -ltnH 2>/dev/null || true)"
  local port exposed=""
  for port in 8787 8788 8790; do
    if printf '%s\n' "${listeners}" | awk '{print $4}' | grep -Eq "(^|:)${port}$"; then
      if printf '%s\n' "${listeners}" | awk '{print $4}' | grep -Eq "0\\.0\\.0\\.0:${port}$|\\[::\\]:${port}$"; then
        exposed="${exposed} ${port}"
      fi
    fi
  done
  if [[ -n "${exposed}" ]]; then
    add_check ports host fail "Control-plane, bridge, or public-edge port is publicly bound:${exposed}. Bind 127.0.0.1; only a public profile may expose Caddy on 80/443."
  else
    add_check ports host pass "No public listener found on 8787, 8788, or 8790."
  fi
}

check_isolation() {
  if [[ "${SKIP_ISOLATION}" -eq 1 ]]; then
    add_check isolation host skip "Isolation smoke test skipped by request."
    return
  fi
  if ! have bwrap; then
    add_check isolation host fail "bubblewrap is missing; the habitat filesystem boundary cannot be tested."
    return
  fi
  if ! have timeout; then
    add_check isolation host fail "timeout is missing; cannot bound the isolation smoke test."
    return
  fi
  local output
  output="$(timeout 15 bwrap --unshare-net --ro-bind / / --dev /dev --proc /proc --tmpfs /tmp --die-with-parent sh -c 'grep -Eq "^ *eth0:" /proc/net/dev && exit 1 || exit 0' 2>&1)"
  if [[ $? -eq 0 ]]; then
    add_check isolation host pass "bubblewrap created a network namespace without eth0."
  else
    add_check isolation host fail "bubblewrap network-isolation smoke test failed: $(printf '%s' "${output}" | tail -n 1)"
  fi
  if have unshare && unshare -n true >/dev/null 2>&1; then
    add_check namespaces host pass "unshare -n is available for a second network-namespace check."
  else
    add_check namespaces host warn "unshare -n failed; bubblewrap may still work, but verify habitat networking on the host."
  fi
}

check_browser() {
  if [[ "${SKIP_BROWSER}" -eq 1 ]]; then
    add_check browser host skip "Headless Chromium smoke test skipped by request."
    return
  fi
  local browser_bin="${PORTZERO_CHROMIUM_PATH:-}"
  if [[ -z "${browser_bin}" && -f "${ENV_FILE}" ]]; then
    browser_bin="$(awk -F= '/^PORTZERO_CHROMIUM_PATH=/{print $2; exit}' "${ENV_FILE}")"
  fi
  if [[ -z "${browser_bin}" ]] && have chromium; then
    browser_bin="$(command -v chromium)"
  fi
  if [[ -z "${browser_bin}" ]]; then
    browser_bin="$(find /opt/portzero-browser -type f -name chrome -path '*/chrome-linux*/*' 2>/dev/null | head -n 1)"
  fi
  if [[ -z "${browser_bin}" || ! -x "${browser_bin}" ]]; then
    add_check browser host fail "No executable Chromium/Chrome for Testing binary found. Set PORTZERO_CHROMIUM_PATH or run the installer."
    return
  fi
  local dom
  dom="$(timeout 30 "${browser_bin}" --headless=new --no-sandbox --disable-gpu --disable-dev-shm-usage --dump-dom 'data:text/html,<title>portzero-preflight</title><p>ok</p>' 2>/dev/null || true)"
  if printf '%s' "${dom}" | grep -q 'portzero-preflight'; then
    add_check browser host pass "Headless Chromium rendered a data URL."
  else
    add_check browser host fail "Headless Chromium did not render the smoke-test page."
  fi
}

check_network() {
  if [[ "${SKIP_NETWORK}" -eq 1 ]]; then
    add_check network host skip "Outbound network checks skipped by request."
    return
  fi
  if getent hosts nodejs.org >/dev/null 2>&1; then
    add_check dns host pass "DNS resolution for nodejs.org succeeded."
  else
    add_check dns host fail "DNS resolution failed."
  fi
  if have curl && curl -fsS --max-time 15 -o /dev/null https://nodejs.org/ 2>/dev/null; then
    add_check outbound host pass "Outbound HTTPS to nodejs.org succeeded."
  else
    add_check outbound host fail "Outbound HTTPS failed; model and package installation will not work."
  fi
  local domain="${PORTZERO_DOMAIN:-}"
  if [[ -z "${domain}" && -r "${HOST_ENV}" ]]; then
    domain="$(awk -F= '/^PORTZERO_DOMAIN=/{print $2; exit}' "${HOST_ENV}")"
  fi
  if [[ "${LOCAL}" -eq 1 ]]; then
    add_check public-dns host skip "Local profile uses an outbound tunnel; no public A/AAAA record is required on this host."
  elif [[ -n "${domain}" ]]; then
    if getent hosts "${domain}" >/dev/null 2>&1; then
      add_check public-dns host pass "${domain} resolves."
    else
      add_check public-dns host warn "${domain} does not resolve yet; configure the DNS A/AAAA record before Caddy issuance."
    fi
  else
    add_check public-dns host warn "PORTZERO_DOMAIN is not set; Caddy cannot obtain a public certificate."
  fi
}

check_storage() {
  if [[ ! -d "${STATE_ROOT}" ]]; then
    add_check storage host warn "${STATE_ROOT} does not exist yet; install.sh creates it."
    return
  fi
  local mode
  mode="$(stat -c '%a' "${STATE_ROOT}" 2>/dev/null || echo unknown)"
  if [[ "${mode}" =~ ^[0-7]*00$ ]]; then
    add_check storage host pass "${STATE_ROOT} is private (mode ${mode})."
  else
    add_check storage host warn "${STATE_ROOT} mode is ${mode}; the installer tightens it to 700."
  fi
  if [[ "${EUID}" -eq 0 ]]; then
    local probe
    probe="$(mktemp "${STATE_ROOT}/.preflight-XXXXXX" 2>/dev/null || true)"
    if [[ -n "${probe}" ]] && dd if=/dev/zero of="${probe}" bs=1M count=1 conv=fsync status=none 2>/dev/null; then
      add_check storage-write host pass "Wrote and fsynced a 1 MiB probe under ${STATE_ROOT}."
      rm -f "${probe}"
    else
      add_check storage-write host fail "Could not write and fsync a probe under ${STATE_ROOT}."
      [[ -n "${probe}" ]] && rm -f "${probe}"
    fi
  else
    add_check storage-write host skip "Storage write test requires root."
  fi
}

check_recovery() {
  local backup="${ROOT_DIR}/deploy/backup.sh"
  local restore="${ROOT_DIR}/deploy/restore.sh"
  if [[ -x "${backup}" && -x "${restore}" ]]; then
    add_check recovery-scripts host pass "Backup and restore scripts are executable."
  else
    add_check recovery-scripts host fail "Backup or restore script is missing or not executable."
  fi
  if have restic || have rclone; then
    add_check offsite-tool host pass "An off-site backup tool (restic or rclone) is installed."
  else
    add_check offsite-tool host warn "Neither restic nor rclone is installed; provider snapshots alone are not off-site."
  fi
  if [[ -d /var/backups || -d /var/lib/portzero/backups ]]; then
    add_check backup-path host pass "A local backup path exists."
  else
    add_check backup-path host warn "No local backup directory exists; install.sh creates /var/lib/portzero/backups."
  fi
  if [[ "${EUID}" -eq 0 && -x "${backup}" && -x "${restore}" ]]; then
    local probe source target archive
    probe="$(mktemp -d /tmp/portzero-preflight-backup-XXXXXX)"
    source="${probe}/source"
    target="${probe}/target"
    install -d -m 700 "${source}"
    printf 'portzero-preflight-recovery\n' > "${source}/marker.txt"
    if timeout 45 env PORTZERO_STATE_ROOT="${source}" bash "${backup}" "${probe}" >/dev/null 2>&1; then
      archive="$(find "${probe}" -maxdepth 1 -type f -name 'portzero-*.tar.gz' | head -n 1)"
      if [[ -n "${archive}" ]]; then
        add_check backup-drill host pass "Created a local archive with the real backup script."
        if timeout 45 env PORTZERO_STATE_ROOT="${target}" bash "${restore}" "${archive}" >/dev/null 2>&1 \
          && grep -qx 'portzero-preflight-recovery' "${target}/marker.txt"; then
          add_check restore-drill host pass "Restored the archive into an isolated root and verified its marker."
        else
          add_check restore-drill host fail "The real restore script did not reproduce the isolated marker."
        fi
      else
        add_check backup-drill host fail "The real backup script did not produce an archive."
        add_check restore-drill host skip "Restore drill skipped because no archive was produced."
      fi
    else
      add_check backup-drill host fail "The real backup script did not produce an archive."
      add_check restore-drill host skip "Restore drill skipped because no archive was produced."
    fi
    rm -rf "${probe}"
  else
    add_check backup-drill host skip "Backup drill requires root."
    add_check restore-drill host skip "Restore drill requires root."
  fi
}

check_infinity() {
  if [[ "${CONTINUUM_ONLY}" -eq 1 ]]; then
    add_check infinity host skip "INFINITY backend check skipped with --continuum-only; first contact is not deployable in this mode."
    return
  fi
  local base="${PORTZERO_INFINITY_BASE_URL:-}"
  if [[ -z "${base}" && -r "${HOST_ENV}" ]]; then
    base="$(awk -F= '/^PORTZERO_INFINITY_BASE_URL=/{print $2; exit}' "${HOST_ENV}")"
  fi
  if [[ -z "${base}" ]]; then
    add_check infinity host fail "PORTZERO_INFINITY_BASE_URL is not set. Provide the Codex-owned INFINITY backend URL or use --continuum-only."
    return
  fi
  local response health_url
  health_url="${base%/}/health"
  response="$(curl -fsS --max-time 15 "${health_url}" 2>/dev/null || true)"
  if [[ -z "${response}" ]]; then
    health_url="${base%/}/healthz"
    response="$(curl -fsS --max-time 15 "${health_url}" 2>/dev/null || true)"
  fi
  if [[ -z "${response}" ]]; then
    add_check infinity host fail "INFINITY health endpoint (${base%/}/health or /healthz) did not respond."
    return
  fi
  if printf '%s' "${response}" | grep -Eq '"ok"[[:space:]]*:[[:space:]]*true' && printf '%s' "${response}" | grep -Eiq 'infinity|srpVersion|srp'; then
    add_check infinity host pass "INFINITY health endpoint ${health_url} reports a compatible service."
  else
    add_check infinity host fail "INFINITY health response did not contain ok:true and an INFINITY/SRP identifier."
  fi
}

check_units() {
  local unit
  for unit in deploy/portzero-continuum.service deploy/genesis-vi/portzero-bridge.service deploy/genesis-vi/portzero-backup.service deploy/genesis-vi/portzero-backup.timer deploy/genesis-vi/portzero-healthcheck.service deploy/genesis-vi/portzero-healthcheck.timer; do
    if [[ -f "${ROOT_DIR}/${unit}" ]]; then
      add_check "unit-$(basename "${unit}")" deployment pass "${unit} exists."
    else
      add_check "unit-$(basename "${unit}")" deployment fail "${unit} is missing."
    fi
  done
}

check_local_profile() {
  if [[ "${LOCAL}" -eq 0 ]]; then
    add_check local-profile host skip "Public profile; the local public-edge filter is not required."
    return
  fi
  local caddyfile="/etc/caddy/Caddyfile"
  if [[ ! -f "${caddyfile}" ]]; then
    add_check local-profile host fail "Missing ${caddyfile}; run install.sh --local."
    return
  fi
  if ! grep -q 'auto_https off' "${caddyfile}"; then
    add_check local-profile host fail "Local Caddyfile must disable automatic HTTPS; the tunnel terminates TLS."
    return
  fi
  if ! grep -q '127.0.0.1:{$PORTZERO_PUBLIC_EDGE_PORT:8790}' "${caddyfile}"; then
    add_check local-profile host fail "Local Caddyfile is not bound to the loopback public-edge port."
    return
  fi
  if grep -v '^[[:space:]]*#' "${caddyfile}" | grep -Eq 'reverse_proxy 127\.0\.0\.1:8788|/api/srp|/api/admin|@operator'; then
    add_check local-profile host fail "Local public edge proxies a privileged route. It may only expose /api/public/* and /healthz."
    return
  fi
  if ! grep -q '/api/public/' "${caddyfile}"; then
    add_check local-profile host fail "Local public edge does not expose the public observation API."
    return
  fi
  add_check local-profile host pass "Local public edge is loopback-only and exposes only /api/public/* and /healthz."
}

check_clock() {
  if have timedatectl; then
    local synced
    synced="$(timedatectl show -p NTPSynchronized --value 2>/dev/null || true)"
    if [[ "${synced}" == "yes" ]]; then
      add_check clock host pass "NTP is synchronized; HMAC timestamp checks will not drift."
    else
      add_check clock host warn "NTP is not synchronized; SRP requests may fail the 300-second clock-skew check."
    fi
  else
    add_check clock host warn "timedatectl is unavailable; verify clock synchronization manually."
  fi
}

check_os
check_privilege
check_kernel
check_systemd
check_cgroup
check_resources
check_commands
check_node
check_secrets
check_ports
check_isolation
check_browser
check_network
check_storage
check_recovery
check_infinity
check_units
check_local_profile
check_clock

HOSTNAME_VALUE="$(hostname 2>/dev/null || echo unknown)"
GENERATED_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
OK="false"
if [[ "${FAILURES}" -eq 0 ]]; then OK="true"; fi
REPORT_JSON="{\"format\":\"portzero.preflight/1\",\"version\":\"0.1.0\",\"generatedAt\":\"${GENERATED_AT}\",\"host\":\"$(json_escape "${HOSTNAME_VALUE}")\",\"ok\":${OK},\"failures\":${FAILURES},\"warnings\":${WARNINGS},\"passes\":${PASSES},\"skips\":${SKIPS},\"checks\":[${CHECKS_JSON}]}"

if [[ -n "${REPORT}" ]]; then
  mkdir -p "$(dirname "${REPORT}")" 2>/dev/null || true
  printf '%s\n' "${REPORT_JSON}" > "${REPORT}"
fi
if [[ "${JSON}" -eq 1 ]]; then
  printf '%s\n' "${REPORT_JSON}"
else
  log ""
  log "Preflight: ${PASSES} passed, ${WARNINGS} warnings, ${FAILURES} failures, ${SKIPS} skipped."
  log "${REPORT_JSON}"
fi

if [[ "${FAILURES}" -gt 0 && "${NO_FAIL}" -eq 0 ]]; then
  exit 1
fi
exit 0
