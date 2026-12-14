#!/usr/bin/env bash
# Explicit activation gate. The installer prepares the host but does not start
# autonomous execution. This script re-runs the fail-closed preflight and only
# then enables the runtime, bridge, reverse proxy, backup, and health timers.
set -euo pipefail

INSTALL_ROOT="${PORTZERO_INSTALL_ROOT:-/opt/portzero}"
CONTINUUM_ONLY=0
SKIP_PREFLIGHT=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --continuum-only) CONTINUUM_ONLY=1 ;;
    --skip-preflight) SKIP_PREFLIGHT=1 ;;
    --help|-h)
      cat <<'EOF'
Usage: sudo /opt/portzero/deploy/genesis-vi/activate.sh [options]
  --continuum-only   Permit activation without a live INFINITY endpoint.
                     First contact is not deployable in this mode.
  --skip-preflight   Not recommended; skips the activation gate.
EOF
      exit 0
      ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
  shift
done

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run as root: sudo ${INSTALL_ROOT}/deploy/genesis-vi/activate.sh" >&2
  exit 1
fi
for required in \
  /etc/portzero/continuum.env \
  /etc/portzero/bridge.env \
  /etc/portzero/genesis-vi.env \
  "${INSTALL_ROOT}/deploy/genesis-vi/preflight.sh"; do
  if [[ ! -f "${required}" ]]; then
    echo "Missing ${required}. Run install.sh first." >&2
    exit 1
  fi
done

if [[ "${SKIP_PREFLIGHT}" -eq 0 ]]; then
  flags=(--json --report /var/lib/portzero/health/preflight-activation.json)
  if [[ "${CONTINUUM_ONLY}" -eq 1 ]]; then
    flags+=(--continuum-only)
  fi
  echo "Running activation preflight. Autonomous execution will not start if it fails."
  "${INSTALL_ROOT}/deploy/genesis-vi/preflight.sh" "${flags[@]}"
fi

systemctl daemon-reload
systemctl enable --now portzero-continuum.service
systemctl enable --now portzero-bridge.service
systemctl enable --now caddy.service
systemctl enable --now portzero-backup.timer
systemctl enable --now portzero-healthcheck.timer

echo
echo "Services enabled. Verify before starting the experiment:"
echo "  systemctl status portzero-continuum portzero-bridge caddy --no-pager"
echo "  curl -fsS http://127.0.0.1:8787/api/public/health | jq ."
echo "  curl -fsS http://127.0.0.1:8788/healthz | jq ."
if grep -q '^PORTZERO_DEPLOYMENT_PROFILE=local' /etc/portzero/genesis-vi.env 2>/dev/null; then
  echo "  /opt/portzero/deploy/local/healthcheck-local.sh --json"
  echo "  /opt/portzero/deploy/local/check-tunnel.sh"
fi
echo "  sudo -E ${INSTALL_ROOT}/deploy/genesis-vi/experiment.sh status"
echo
echo "The 168-hour experiment has NOT been started by this script. Start it only"
echo "after two inhabitants, the INFINITY endpoint, and the SRP secret are verified."
echo "With PORTZERO_REQUIRE_EXPERIMENT=1, no model calls are admitted until then."
