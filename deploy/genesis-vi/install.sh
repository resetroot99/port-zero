#!/usr/bin/env bash
# Port Zero Genesis VI — unified Ubuntu 24.04 host installer.
#
# This installer provisions the Port Zero side of the two-service architecture:
# the Continuum runtime, the authenticated SRP bridge, Caddy, backups, and
# monitoring. It does not invent or install the Codex-owned INFINITY backend.
# Supply a live INFINITY base URL, or use --continuum-only and accept that first
# contact is not deployable yet.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
INSTALL_ROOT="/opt/portzero"
STATE_ROOT="/var/lib/portzero"
CONTINUUM_ROOT="${STATE_ROOT}/continuum"
FRONTIER_ROOT="${STATE_ROOT}/frontier"
BRIDGE_ROOT="${STATE_ROOT}/bridge"
BACKUP_ROOT="${STATE_ROOT}/backups"
HEALTH_ROOT="${STATE_ROOT}/health"
ETC_ROOT="/etc/portzero"
WEB_ROOT="/srv/portzero"
CONTINUUM_ENV="${ETC_ROOT}/continuum.env"
BRIDGE_ENV="${ETC_ROOT}/bridge.env"
GENESIS_ENV="${ETC_ROOT}/genesis-vi.env"
CADDY_ENV="/etc/caddy/portzero.env"
NODE_ROOT="/opt/portzero-runtime"
NODE_VERSION="${PORTZERO_NODE_VERSION:-22.23.4}"
BROWSER_ROOT="/opt/portzero-browser"
PNPM_VERSION="${PORTZERO_PNPM_VERSION:-11.25.0}"
DOMAIN="${PORTZERO_DOMAIN:-}"
EMAIL="${PORTZERO_ACME_EMAIL:-}"
INFINITY_URL="${PORTZERO_INFINITY_BASE_URL:-}"
CONTINUUM_ONLY=0
SKIP_APT=0
SKIP_PREFLIGHT=0
WITH_DOCKER=0
LOCAL=0
PUBLIC_EDGE_PORT="${PORTZERO_PUBLIC_EDGE_PORT:-8790}"

usage() {
  cat <<'EOF'
Usage: sudo deploy/genesis-vi/install.sh [options]

Options:
  --domain NAME          Public DNS name (or set PORTZERO_DOMAIN).
  --email ADDRESS        ACME email (default admin@DOMAIN).
  --continuum-only       Install the Port Zero side without an INFINITY backend.
                         First contact is not deployable in this mode.
  --local                Local-VM profile: loopback public edge only, no public
                         ACME certificate, and no public Caddy site. Use an
                         outbound tunnel for the public API.
  --skip-apt             Do not install apt packages.
  --skip-preflight       Do not run the post-install preflight (not recommended).
  --with-docker          Install Docker Engine and Compose for Forgejo/Verdaccio.
  --help                 Show this help.

Required for a full first-contact install:
  PORTZERO_DOMAIN, PORTZERO_INFINITY_BASE_URL, and a live INFINITY /health
  endpoint. The bridge HMAC secret must also be provisioned in INFINITY.

Optional:
  PORTZERO_OPERATOR_PASSWORD   Basic-auth password for /operator. If omitted,
                               the installer generates one and writes it to
                               /etc/portzero/operator-password (mode 0600).
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --domain) DOMAIN="${2:-}"; shift ;;
    --email) EMAIL="${2:-}"; shift ;;
    --continuum-only) CONTINUUM_ONLY=1 ;;
    --local) LOCAL=1 ;;
    --skip-apt) SKIP_APT=1 ;;
    --skip-preflight) SKIP_PREFLIGHT=1 ;;
    --with-docker) WITH_DOCKER=1 ;;
    --help|-h) usage; exit 0 ;;
    *) echo "Unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

if [[ "${LOCAL}" -eq 1 ]]; then
  DOMAIN="${DOMAIN:-localhost}"
  EMAIL="${EMAIL:-local@localhost}"
fi

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this installer as root: sudo deploy/genesis-vi/install.sh --domain ..." >&2
  exit 1
fi
if [[ "$(realpath "${ROOT_DIR}")" == "$(realpath "${INSTALL_ROOT}")" ]]; then
  echo "Run the installer from a source checkout, not from ${INSTALL_ROOT}. Use the installed package's preflight and systemd units for upgrades." >&2
  exit 1
fi
if [[ -z "${DOMAIN}" ]]; then
  echo "PORTZERO_DOMAIN or --domain is required." >&2
  exit 1
fi
if ! [[ "${DOMAIN}" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ ]]; then
  echo "PORTZERO_DOMAIN must be a DNS hostname without a scheme, path, or whitespace." >&2
  exit 1
fi
if [[ -n "${INFINITY_URL}" ]] && ! [[ "${INFINITY_URL}" =~ ^https?://[^[:space:]]+$ ]]; then
  echo "PORTZERO_INFINITY_BASE_URL must start with http:// or https:// and contain no whitespace." >&2
  exit 1
fi
if [[ "${CONTINUUM_ONLY}" -eq 0 && -z "${INFINITY_URL}" ]]; then
  echo "PORTZERO_INFINITY_BASE_URL is required for first contact. Use --continuum-only to install only the Port Zero side." >&2
  exit 1
fi
EMAIL="${EMAIL:-admin@${DOMAIN}}"
export DEBIAN_FRONTEND=noninteractive
export PATH="${NODE_ROOT}/node/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

log() { printf '\n== %s ==\n' "$*"; }

if [[ "${SKIP_APT}" -eq 0 ]]; then
  log "Installing host packages"
  apt-get update
  apt-get install -y --no-install-recommends \
    bubblewrap iproute2 iptables socat util-linux curl openssl ca-certificates \
    tar gzip xz-utils rsync git python3 jq restic caddy
  if [[ "${WITH_DOCKER}" -eq 1 ]]; then
    apt-get install -y --no-install-recommends docker.io docker-compose-v2
  fi
else
  log "Skipping apt packages"
fi

log "Installing pinned Node ${NODE_VERSION}"
if [[ ! -x "${NODE_ROOT}/node/bin/node" ]]; then
  case "$(uname -m)" in
    x86_64) NODE_ARCH="x64" ;;
    aarch64) NODE_ARCH="arm64" ;;
    *) echo "Unsupported architecture $(uname -m)" >&2; exit 1 ;;
  esac
  TMP_NODE="$(mktemp -d /tmp/portzero-node-XXXXXX)"
  trap 'rm -rf "${TMP_NODE}"' EXIT
  NODE_TARBALL="node-v${NODE_VERSION}-linux-${NODE_ARCH}.tar.xz"
  curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/${NODE_TARBALL}" -o "${TMP_NODE}/${NODE_TARBALL}"
  curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/SHASUMS256.txt" -o "${TMP_NODE}/SHASUMS256.txt"
  (cd "${TMP_NODE}" && grep " ${NODE_TARBALL}$" SHASUMS256.txt | sha256sum -c -)
  tar -xJf "${TMP_NODE}/${NODE_TARBALL}" -C "${TMP_NODE}"
  install -d -m 755 "${NODE_ROOT}"
  rm -rf "${NODE_ROOT}/node"
  mv "${TMP_NODE}/node-v${NODE_VERSION}-linux-${NODE_ARCH}" "${NODE_ROOT}/node"
  rm -rf "${TMP_NODE}"
  trap - EXIT
fi
"${NODE_ROOT}/node/bin/node" --version
"${NODE_ROOT}/node/bin/npm" install -g "pnpm@${PNPM_VERSION}"
PNPM_BIN="${NODE_ROOT}/node/bin/pnpm"
"${PNPM_BIN}" --version

log "Copying the package to ${INSTALL_ROOT}"
install -d -m 755 "${INSTALL_ROOT}"
rsync -a --delete \
  --exclude='.git' \
  --exclude='node_modules' \
  --exclude='.astro' \
  --exclude='dist' \
  --exclude='.portzero*' \
  "${ROOT_DIR}/" "${INSTALL_ROOT}/"
cd "${INSTALL_ROOT}"
"${PNPM_BIN}" install --frozen-lockfile
"${PNPM_BIN}" protocol:sync
"${PNPM_BIN}" build

log "Installing Playwright Chromium for the habitat browser"
PLAYWRIGHT_BROWSERS_PATH="${BROWSER_ROOT}" "${PNPM_BIN}" exec playwright-core install --with-deps chromium
CHROMIUM_PATH="$(find "${BROWSER_ROOT}" -type f -name chrome -path '*/chrome-linux*/*' | head -n 1)"
if [[ -z "${CHROMIUM_PATH}" ]]; then
  echo "Could not locate the Playwright Chromium binary under ${BROWSER_ROOT}." >&2
  exit 1
fi
chmod 755 "${CHROMIUM_PATH}"

log "Creating users and durable directories"
if ! id portzero-bridge >/dev/null 2>&1; then
  useradd --system --home-dir "${BRIDGE_ROOT}" --shell /usr/sbin/nologin portzero-bridge
fi
install -d -m 711 -o root -g root "${STATE_ROOT}"
install -d -m 700 -o root -g root "${CONTINUUM_ROOT}" "${FRONTIER_ROOT}" "${BACKUP_ROOT}" "${HEALTH_ROOT}" "${STATE_ROOT}/services"
install -d -m 700 -o portzero-bridge -g portzero-bridge "${BRIDGE_ROOT}"
install -d -m 700 -o portzero-bridge -g portzero-bridge \
  "${BRIDGE_ROOT}/.config" "${BRIDGE_ROOT}/.config/pnpm" "${BRIDGE_ROOT}/.cache"
install -d -m 700 -o root -g root "${ETC_ROOT}"
install -d -m 755 "${WEB_ROOT}"
rm -rf "${WEB_ROOT}/dist"
cp -a "${INSTALL_ROOT}/dist" "${WEB_ROOT}/dist"

log "Writing host configuration"
if [[ ! -f "${CONTINUUM_ENV}" ]]; then
  install -m 600 -o root -g root "${INSTALL_ROOT}/deploy/continuum.env.example" "${CONTINUUM_ENV}"
  ADMIN_TOKEN="$(openssl rand -hex 32)"
  READ_TOKEN="$(openssl rand -hex 32)"
  SRP_TOKEN="$(openssl rand -hex 32)"
  sed -i "s|^PORTZERO_ADMIN_TOKEN=.*|PORTZERO_ADMIN_TOKEN=${ADMIN_TOKEN}|" "${CONTINUUM_ENV}"
  sed -i "s|^PORTZERO_OPERATOR_READ_TOKEN=.*|PORTZERO_OPERATOR_READ_TOKEN=${READ_TOKEN}|" "${CONTINUUM_ENV}"
  sed -i "s|^PORTZERO_SRP_TOKEN=.*|PORTZERO_SRP_TOKEN=${SRP_TOKEN}|" "${CONTINUUM_ENV}"
  sed -i "s|https://continuum.example.org|https://${DOMAIN}|" "${CONTINUUM_ENV}"
else
  chmod 600 "${CONTINUUM_ENV}"
  if ! grep -q '^PORTZERO_OPERATOR_READ_TOKEN=' "${CONTINUUM_ENV}"; then
    printf '\n# Generated by the Genesis VI installer for read-only monitoring.\nPORTZERO_OPERATOR_READ_TOKEN=%s\n' "$(openssl rand -hex 32)" >> "${CONTINUUM_ENV}"
  fi
fi
SRP_TOKEN="$(awk -F= '/^PORTZERO_SRP_TOKEN=/{print $2; exit}' "${CONTINUUM_ENV}")"
if [[ -z "${SRP_TOKEN}" || "${SRP_TOKEN}" == replace-* ]]; then
  echo "PORTZERO_SRP_TOKEN is missing from ${CONTINUUM_ENV}." >&2
  exit 1
fi

if [[ ! -f "${BRIDGE_ENV}" ]]; then
  install -m 600 -o root -g root "${INSTALL_ROOT}/deploy/genesis-vi/bridge.env.example" "${BRIDGE_ENV}"
  BRIDGE_SECRET="$(openssl rand -hex 48)"
  sed -i "s|replace-with-the-continuum-srp-token|${SRP_TOKEN}|" "${BRIDGE_ENV}"
  sed -i "s|replace-with-a-48-byte-random-secret|${BRIDGE_SECRET}|" "${BRIDGE_ENV}"
else
  chmod 600 "${BRIDGE_ENV}"
fi

if [[ ! -f "${GENESIS_ENV}" ]]; then
  install -m 600 -o root -g root "${INSTALL_ROOT}/deploy/genesis-vi/genesis-vi.env.example" "${GENESIS_ENV}"
  sed -i "s|continuum.example.org|${DOMAIN}|g" "${GENESIS_ENV}"
  sed -i "s|operator@example.org|${EMAIL}|g" "${GENESIS_ENV}"
  if [[ -n "${INFINITY_URL}" ]]; then
    sed -i "s|https://infinity.example.org|${INFINITY_URL%/}|" "${GENESIS_ENV}"
  fi
else
  chmod 600 "${GENESIS_ENV}"
fi

if [[ "${LOCAL}" -eq 1 ]]; then
  PROFILE_VALUE="local"
  EDGE_VALUE="http://127.0.0.1:${PUBLIC_EDGE_PORT}"
else
  PROFILE_VALUE="public"
  EDGE_VALUE="https://${DOMAIN}"
fi
for entry in "PORTZERO_DEPLOYMENT_PROFILE=${PROFILE_VALUE}" "PORTZERO_PUBLIC_EDGE_PORT=${PUBLIC_EDGE_PORT}" "PORTZERO_PUBLIC_EDGE_URL=${EDGE_VALUE}" "PORTZERO_TUNNEL_PROVIDER=${PORTZERO_TUNNEL_PROVIDER:-none}"; do
  key="${entry%%=*}"
  if grep -q "^${key}=" "${GENESIS_ENV}"; then
    sed -i "s|^${key}=.*|${entry}|" "${GENESIS_ENV}"
  else
    printf '%s\n' "${entry}" >> "${GENESIS_ENV}"
  fi
done

# A fresh Playwright binary path is host-specific; record it in the Continuum
# environment without overwriting an operator's explicit override.
if ! grep -q '^PORTZERO_CHROMIUM_PATH=' "${CONTINUUM_ENV}"; then
  printf '\n# Managed by the Genesis VI installer.\nPORTZERO_CHROMIUM_PATH=%s\n' "${CHROMIUM_PATH}" >> "${CONTINUUM_ENV}"
fi

# The local profile has no public site and no ACME certificate. Caddy is only
# the loopback public-edge filter that an outbound tunnel may reach. The
# operator console remains on 127.0.0.1:8787 and is never proxied by Caddy.
install -d -m 755 /etc/caddy
install -d -m 750 /var/log/caddy
if id caddy >/dev/null 2>&1; then
  chown caddy:caddy /var/log/caddy
fi
if [[ "${LOCAL}" -eq 1 ]]; then
  {
    printf 'PORTZERO_PUBLIC_EDGE_PORT=%s\n' "${PUBLIC_EDGE_PORT}"
  } > "${CADDY_ENV}"
else
  # Generate or preserve the operator basic-auth password.
  if [[ ! -f "${ETC_ROOT}/operator-password" ]]; then
    if [[ -n "${PORTZERO_OPERATOR_PASSWORD:-}" ]]; then
      printf '%s\n' "${PORTZERO_OPERATOR_PASSWORD}" > "${ETC_ROOT}/operator-password"
    else
      openssl rand -base64 24 > "${ETC_ROOT}/operator-password"
    fi
    chmod 600 "${ETC_ROOT}/operator-password"
  fi
  OPERATOR_PASSWORD="$(cat "${ETC_ROOT}/operator-password")"
  OPERATOR_HASH="$(caddy hash-password --plaintext "${OPERATOR_PASSWORD}")"
  {
    printf 'PORTZERO_DOMAIN=%s\n' "${DOMAIN}"
    printf 'PORTZERO_ACME_EMAIL=%s\n' "${EMAIL}"
    printf 'PORTZERO_OPERATOR_HASH=%s\n' "${OPERATOR_HASH}"
  } > "${CADDY_ENV}"
fi
chmod 600 "${CADDY_ENV}"

log "Installing systemd units and Caddy configuration"
install -m 644 "${INSTALL_ROOT}/deploy/portzero-continuum.service" /etc/systemd/system/portzero-continuum.service
install -m 644 "${INSTALL_ROOT}/deploy/genesis-vi/portzero-bridge.service" /etc/systemd/system/portzero-bridge.service
install -m 644 "${INSTALL_ROOT}/deploy/genesis-vi/portzero-backup.service" /etc/systemd/system/portzero-backup.service
install -m 644 "${INSTALL_ROOT}/deploy/genesis-vi/portzero-backup.timer" /etc/systemd/system/portzero-backup.timer
install -m 644 "${INSTALL_ROOT}/deploy/genesis-vi/portzero-healthcheck.service" /etc/systemd/system/portzero-healthcheck.service
install -m 644 "${INSTALL_ROOT}/deploy/genesis-vi/portzero-healthcheck.timer" /etc/systemd/system/portzero-healthcheck.timer
if [[ "${LOCAL}" -eq 1 ]]; then
  install -m 644 "${INSTALL_ROOT}/deploy/local/Caddyfile.public-edge" /etc/caddy/Caddyfile
else
  install -m 644 "${INSTALL_ROOT}/deploy/Caddyfile" /etc/caddy/Caddyfile
fi
install -d -m 755 /etc/systemd/system/caddy.service.d
cat > /etc/systemd/system/caddy.service.d/portzero.conf <<'EOF'
[Service]
EnvironmentFile=/etc/caddy/portzero.env
EOF
chmod 755 \
  "${INSTALL_ROOT}/deploy/backup.sh" \
  "${INSTALL_ROOT}/deploy/restore.sh" \
  "${INSTALL_ROOT}/deploy/genesis-vi/preflight.sh" \
  "${INSTALL_ROOT}/deploy/genesis-vi/healthcheck.sh" \
  "${INSTALL_ROOT}/deploy/genesis-vi/activate.sh" \
  "${INSTALL_ROOT}/deploy/genesis-vi/experiment.sh" \
  "${INSTALL_ROOT}/deploy/genesis-vi/temp-hostname.sh" \
  "${INSTALL_ROOT}/deploy/local/healthcheck-local.sh" \
  "${INSTALL_ROOT}/deploy/local/check-tunnel.sh" \
  "${INSTALL_ROOT}/deploy/local/setup-cloudflare-tunnel.sh" \
  "${INSTALL_ROOT}/deploy/local/enable-tailscale-funnel.sh"
systemctl daemon-reload

if [[ "${LOCAL}" -eq 1 ]]; then
  PORTZERO_PUBLIC_EDGE_PORT="${PUBLIC_EDGE_PORT}" \
    caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
else
  # Validate Caddy syntax with a throwaway hash. The real hash is supplied by
  # the environment file at service start; it is never printed by this
  # installer.
  TEST_HASH="$(caddy hash-password --plaintext preflight-only)"
  PORTZERO_OPERATOR_HASH="${TEST_HASH}" PORTZERO_DOMAIN="${DOMAIN}" PORTZERO_ACME_EMAIL="${EMAIL}" \
    caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null
fi
if id caddy >/dev/null 2>&1; then
  chown -R caddy:caddy /var/log/caddy
fi
# The Ubuntu package may auto-start Caddy with its default site. Apply the
# validated Port Zero configuration now; the operator still controls startup
# of the Continuum and bridge.
if systemctl is-active --quiet caddy; then
  systemctl reload caddy
fi

if [[ "${SKIP_PREFLIGHT}" -eq 0 ]]; then
  export PORTZERO_DOMAIN="${DOMAIN}"
  export PORTZERO_INFINITY_BASE_URL="${INFINITY_URL}"
  log "Running post-install preflight"
  PREFLIGHT_FLAGS=(--json --report "${HEALTH_ROOT}/preflight.json")
  if [[ "${CONTINUUM_ONLY}" -eq 1 ]]; then
    PREFLIGHT_FLAGS+=(--continuum-only)
  fi
  if [[ "${LOCAL}" -eq 1 ]]; then
    PREFLIGHT_FLAGS+=(--local)
  fi
  if ! "${INSTALL_ROOT}/deploy/genesis-vi/preflight.sh" "${PREFLIGHT_FLAGS[@]}"; then
    echo "Preflight failed. Fix the reported checks before activating inhabitants." >&2
    echo "Report: ${HEALTH_ROOT}/preflight.json" >&2
    exit 1
  fi
fi

log "Installation complete; services are installed but not started"
if [[ "${LOCAL}" -eq 1 ]]; then
  OPERATOR_URL="http://127.0.0.1:8787/operator"
  OPERATOR_FILE_LINE="  (no public operator password in the local profile)"
  OPERATOR_ACTION="  5. Open the private operator console from inside the VM:
       sudo grep PORTZERO_ADMIN_TOKEN ${CONTINUUM_ENV}
       ${OPERATOR_URL}"
else
  OPERATOR_URL="https://${DOMAIN}/operator"
  OPERATOR_FILE_LINE="  ${ETC_ROOT}/operator-password    Private /operator basic-auth password"
  OPERATOR_ACTION="  5. Read the operator password and open:
       sudo cat ${ETC_ROOT}/operator-password
       ${OPERATOR_URL}"
fi
cat <<EOF
Port Zero Genesis VI package installed.

Host files:
  ${CONTINUUM_ENV}                 Continuum runtime and budgets
  ${BRIDGE_ENV}                    SRP bridge and HMAC secret
  ${GENESIS_ENV}                   Domain, INFINITY URL, monitoring
${OPERATOR_FILE_LINE}
  ${HEALTH_ROOT}/preflight.json    Last preflight report

Required operator actions:
  1. Edit ${CONTINUUM_ENV} and set at least one model provider key and price.
  2. Provision the same SRP bridge secret from ${BRIDGE_ENV} in INFINITY.
  3. Create two inhabitants (tokens are shown once):
       cd ${INSTALL_ROOT}
       sudo ${NODE_ROOT}/node/bin/node ${PNPM_BIN} continuum inhabitant create --root ${CONTINUUM_ROOT} --id I-001 --name "Noa Lund" --habitat i-001
       sudo ${NODE_ROOT}/node/bin/node ${PNPM_BIN} continuum inhabitant create --root ${CONTINUUM_ROOT} --id I-002 --name "Maren Brisk" --habitat i-002
  4. Run the explicit activation gate (it re-runs preflight):
       sudo ${INSTALL_ROOT}/deploy/genesis-vi/activate.sh
${OPERATOR_ACTION}
  6. Verify:
       systemctl status portzero-continuum portzero-bridge caddy
       curl -fsS http://127.0.0.1:8787/api/public/health
       curl -fsS http://127.0.0.1:8788/healthz
       cat ${HEALTH_ROOT}/latest.json
  7. After the gates pass, start the bounded experiment from the private
     console or with:
       sudo -E ${INSTALL_ROOT}/deploy/genesis-vi/experiment.sh start

A continuum-only install has no INFINITY backend and cannot satisfy first
contact. A full install still requires Codex to deploy INFINITY and provision
the shared HMAC secret. Do not claim continuous operation until measured.
EOF

if [[ "${LOCAL}" -eq 1 ]]; then
  cat <<EOF

Local profile installed. The public edge is loopback-only:
  http://127.0.0.1:${PUBLIC_EDGE_PORT}/healthz
  http://127.0.0.1:${PUBLIC_EDGE_PORT}/api/public/health
It deliberately returns 404 for /operator, /api/admin/*, and /api/srp/*.
Configure one outbound tunnel before publishing the API URL:
  Cloudflare Tunnel: deploy/local/setup-cloudflare-tunnel.sh
  Tailscale Funnel:  deploy/local/enable-tailscale-funnel.sh
Then verify with deploy/local/check-tunnel.sh.
EOF
fi
