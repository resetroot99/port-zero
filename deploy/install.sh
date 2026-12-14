#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this installer as root: sudo deploy/install.sh" >&2
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTIER_ROOT="/var/lib/portzero/frontier"
ENV_FILE="/etc/portzero/frontier.env"
UNIT_PATH="/etc/systemd/system/portzero-frontier@.service"

for command in node pnpm bwrap ip iptables socat setpriv prlimit chromium; do
  if ! command -v "${command}" >/dev/null 2>&1; then
    echo "Missing required command: ${command}" >&2
    exit 1
  fi
done

if [[ ! -x /opt/portzero-runtime/node/bin/node ]]; then
  echo "Missing host-independent Node runtime at /opt/portzero-runtime/node/bin/node" >&2
  echo "Install it there, or adapt HabitatManager.nodeRuntime in a local wrapper." >&2
  exit 1
fi

install -d -m 700 /var/lib/portzero
install -d -m 700 "${FRONTIER_ROOT}"
install -d -m 700 /etc/portzero
install -m 644 "${ROOT_DIR}/deploy/portzero-frontier@.service" "${UNIT_PATH}"
if [[ ! -f "${ENV_FILE}" ]]; then
  install -m 600 "${ROOT_DIR}/deploy/frontier.env.example" "${ENV_FILE}"
  echo "Created ${ENV_FILE}; edit it before starting the service."
fi

cd "${ROOT_DIR}"
pnpm install --frozen-lockfile
systemctl daemon-reload

cat <<EOF
Installed Port Zero Open Frontier runtime.

Next:
  1. Edit ${ENV_FILE} with the approved model endpoint, key, and model ID.
  2. Create a habitat:
       pnpm frontier habitat create --root ${FRONTIER_ROOT} --id i-001 --inhabitant I-001
  3. Create a durable project:
       pnpm frontier project create --root ${FRONTIER_ROOT} --id frontier-001 --habitat i-001 --inhabitant I-001
  4. Start the supervisor:
       systemctl enable --now portzero-frontier@frontier-001
  5. Follow the journal:
       journalctl -u portzero-frontier@frontier-001 -f

This host is now the availability boundary. The Manus sandbox is not a 24/7 host.
EOF
