#!/usr/bin/env bash
# Read-only local health check. It never mutates the civilization.
set -euo pipefail

HOST_ENV="${PORTZERO_HOST_ENV:-/etc/portzero/genesis-vi.env}"
EDGE="${PORTZERO_PUBLIC_EDGE_URL:-http://127.0.0.1:8790}"
CONTROL="${PORTZERO_CONTROL_URL:-http://127.0.0.1:8787}"
BRIDGE="${PORTZERO_BRIDGE_URL:-http://127.0.0.1:8788}"
JSON=0

if [[ "${1:-}" == "--json" ]]; then JSON=1; fi
if [[ -r "${HOST_ENV}" ]]; then
  # shellcheck disable=SC1090
  . "${HOST_ENV}"
  EDGE="${PORTZERO_PUBLIC_EDGE_URL:-${EDGE}}"
  CONTROL="${PORTZERO_CONTROL_URL:-${CONTROL}}"
  BRIDGE="${PORTZERO_BRIDGE_URL:-${BRIDGE}}"
fi

edge_ok=false
world_ok=false
bridge_ok=false
private_blocked=false
if curl -fsS --max-time 5 "${EDGE%/}/healthz" >/dev/null 2>&1; then edge_ok=true; fi
if curl -fsS --max-time 5 "${EDGE%/}/api/public/health" >/dev/null 2>&1; then world_ok=true; fi
if curl -fsS --max-time 5 "${BRIDGE%/}/healthz" >/dev/null 2>&1; then bridge_ok=true; fi
# The public edge must not proxy the operator console or the bridge.
operator_status="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "${EDGE%/}/operator" 2>/dev/null || true)"
srp_status="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "${EDGE%/}/api/srp/v1/health" 2>/dev/null || true)"
if [[ "${operator_status}" == "404" && "${srp_status}" == "404" ]]; then private_blocked=true; fi

listeners="$(ss -ltnH 2>/dev/null || true)"
public_listeners=""
for port in 8787 8788 8790; do
  if printf '%s\n' "${listeners}" | awk '{print $4}' | grep -Eq "(^|:)${port}$"; then
    if printf '%s\n' "${listeners}" | awk '{print $4}' | grep -Eq "0\\.0\\.0\\.0:${port}$|\\[::\\]:${port}$"; then
      public_listeners="${public_listeners} ${port}"
    fi
  fi
done
loopback_only=false
if [[ -z "${public_listeners}" ]]; then loopback_only=true; fi

ok=false
if [[ "${edge_ok}" == "true" && "${world_ok}" == "true" && "${bridge_ok}" == "true" && "${private_blocked}" == "true" && "${loopback_only}" == "true" ]]; then ok=true; fi

if [[ "${JSON}" -eq 1 ]]; then
  printf '{"format":"portzero.local-health/1","ok":%s,"edge":%s,"publicApi":%s,"bridge":%s,"privateRoutesBlocked":%s,"loopbackOnly":%s,"publicListeners":"%s","checkedAt":"%s"}\n' \
    "${ok}" "${edge_ok}" "${world_ok}" "${bridge_ok}" "${private_blocked}" "${loopback_only}" "${public_listeners# }" "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
else
  printf 'Port Zero local health\n'
  printf '  public edge:            %s\n' "${edge_ok}"
  printf '  public world API:       %s\n' "${world_ok}"
  printf '  SRP bridge (loopback):  %s\n' "${bridge_ok}"
  printf '  private routes blocked: %s\n' "${private_blocked}"
  printf '  loopback-only listeners: %s%s\n' "${loopback_only}" "${public_listeners:+ (public:${public_listeners})}"
fi
[[ "${ok}" == "true" ]]
