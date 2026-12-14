#!/usr/bin/env bash
# Operator wrapper for the host-owned 168-hour experiment ledger.
# Requires curl and jq. Never prints the admin token.
set -euo pipefail

CONTROL_URL="${PORTZERO_CONTROL_URL:-http://127.0.0.1:8787}"
ADMIN_TOKEN="${PORTZERO_ADMIN_TOKEN:-}"
ACTION="${1:-status}"
OUT="${2:-}"
DURATION_HOURS="${PORTZERO_EXPERIMENT_HOURS:-168}"
USD_LIMIT="${PORTZERO_EXPERIMENT_USD_LIMIT:-3}"

usage() {
  cat <<'EOF'
Usage: sudo -E deploy/genesis-vi/experiment.sh <status|start|stop|report> [output-file]

Environment:
  PORTZERO_CONTROL_URL       default http://127.0.0.1:8787
  PORTZERO_ADMIN_TOKEN       required for all actions
  PORTZERO_EXPERIMENT_HOURS  default 168
  PORTZERO_EXPERIMENT_USD_LIMIT default 3

Examples:
  sudo -E deploy/genesis-vi/experiment.sh start
  sudo -E deploy/genesis-vi/experiment.sh status
  sudo -E deploy/genesis-vi/experiment.sh report /var/lib/portzero/health/experiment-report.json
EOF
}

if [[ -z "${ADMIN_TOKEN}" ]]; then
  echo "PORTZERO_ADMIN_TOKEN is required. Export it from /etc/portzero/continuum.env, do not pass it on the command line." >&2
  exit 1
fi
if ! command -v jq >/dev/null 2>&1; then
  echo "jq is required." >&2
  exit 1
fi

api() {
  local method="$1" path="$2" body="${3:-}"
  if [[ -n "${body}" ]]; then
    curl -fsS -X "${method}" "${CONTROL_URL}${path}" \
      -H "authorization: Bearer ${ADMIN_TOKEN}" \
      -H 'content-type: application/json' \
      --data "${body}"
  else
    curl -fsS -X "${method}" "${CONTROL_URL}${path}" \
      -H "authorization: Bearer ${ADMIN_TOKEN}"
  fi
}

case "${ACTION}" in
  status)
    api GET /api/admin/experiment | jq .
    ;;
  start)
    api POST /api/admin/experiment/start \
      "$(jq -nc --argjson hours "${DURATION_HOURS}" --argjson usd "${USD_LIMIT}" '{durationHours:$hours,hardUsdLimit:$usd}')" | jq .
    ;;
  stop)
    api POST /api/admin/experiment/stop \
      '{"reason":"operator stopped the bounded experiment"}' | jq .
    ;;
  report)
    report="$(mktemp)"
    {
      printf '{\n  "format": "portzero.experiment-evidence/1",\n  "generatedAt": %s,\n' "$(jq -n --arg at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" '$at')"
      printf '  "experiment": '
      api GET /api/admin/experiment | jq '.experiment'
      printf ',\n  "status": '
      api GET /api/admin/status | jq '{supervisor:.supervisor,eventChain:.eventChain,budgets:.budgets,state:.state}'
      printf ',\n  "health": '
      curl -fsS "${CONTROL_URL}/api/public/health" | jq .
      printf ',\n  "backups": '
      if [[ -d /var/lib/portzero/backups ]]; then
        find /var/lib/portzero/backups -maxdepth 1 -type f -printf '%f %s bytes\n' 2>/dev/null | sort | jq -R -s 'split("\n") | map(select(length > 0))'
      else
        printf '[]'
      fi
      printf ',\n  "services": '
      systemctl is-active portzero-continuum portzero-bridge caddy 2>/dev/null | jq -R -s 'split("\n") | map(select(length > 0))'
      printf '\n}\n'
    } > "${report}"
    if [[ -n "${OUT}" ]]; then
      install -m 600 "${report}" "${OUT}"
      echo "Wrote ${OUT}"
    else
      cat "${report}"
    fi
    rm -f "${report}"
    ;;
  --help|-h|help)
    usage
    ;;
  *)
    echo "Unknown action: ${ACTION}" >&2
    usage >&2
    exit 2
    ;;
esac
