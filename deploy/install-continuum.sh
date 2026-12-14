#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this installer as root: sudo deploy/install-continuum.sh" >&2
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTINUUM_ROOT="/var/lib/portzero/continuum"
FRONTIER_ROOT="/var/lib/portzero/frontier"
ENV_FILE="/etc/portzero/continuum.env"
UNIT_PATH="/etc/systemd/system/portzero-continuum.service"
WEB_ROOT="/srv/portzero"

for command in node pnpm bwrap ip iptables socat setpriv prlimit chromium; do
  if ! command -v "${command}" >/dev/null 2>&1; then
    echo "Missing required command: ${command}" >&2
    exit 1
  fi
done

if [[ ! -x /opt/portzero-runtime/node/bin/node ]]; then
  echo "Missing host-independent Node runtime at /opt/portzero-runtime/node/bin/node" >&2
  echo "Install Node 22 there before running the continuum service." >&2
  exit 1
fi

install -d -m 700 /var/lib/portzero
install -d -m 700 "${CONTINUUM_ROOT}"
install -d -m 700 "${FRONTIER_ROOT}"
install -d -m 700 /etc/portzero
install -d -m 755 "${WEB_ROOT}"
install -m 644 "${ROOT_DIR}/deploy/portzero-continuum.service" "${UNIT_PATH}"
if [[ ! -f "${ENV_FILE}" ]]; then
  install -m 600 "${ROOT_DIR}/deploy/continuum.env.example" "${ENV_FILE}"
  echo "Created ${ENV_FILE}; replace every placeholder before starting the service."
fi

cd "${ROOT_DIR}"
pnpm install --frozen-lockfile
pnpm protocol:sync
pnpm build
rm -rf "${WEB_ROOT}/dist"
cp -a dist "${WEB_ROOT}/dist"

systemctl daemon-reload

cat <<EOF
Installed the Port Zero Continuum runtime package.

Next:
  1. Edit ${ENV_FILE}:
       sudo editor ${ENV_FILE}
     Set PORTZERO_ADMIN_TOKEN, at least one model provider key, and the public CORS origin.
  2. Create identities (the token is printed once):
       cd ${ROOT_DIR}
       sudo pnpm continuum inhabitant create --root ${CONTINUUM_ROOT} --id I-001 --name "Noa Lund" --habitat i-001
       sudo pnpm continuum inhabitant create --root ${CONTINUUM_ROOT} --id I-002 --name "Maren Brisk" --habitat i-002
  3. Start the supervisor:
       sudo systemctl enable --now portzero-continuum
  4. Follow the journal:
       journalctl -u portzero-continuum -f
  5. Configure Caddy and the internal services:
       sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
       sudo editor /etc/caddy/Caddyfile
       sudo systemctl reload caddy
       docker compose -f deploy/compose.yaml --profile infra up -d
  6. Verify:
       curl -fsS http://127.0.0.1:8787/api/public/health
       curl -fsS https://YOUR_DOMAIN/api/public/world

The host is now the availability boundary. The Manus sandbox is not a 24/7 host.
EOF
