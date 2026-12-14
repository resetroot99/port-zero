#!/usr/bin/env bash
# Read-only host healthcheck. It writes a small JSON record for the operator and
# logs a failure, but never restarts a service or mutates civilization state.
set -uo pipefail

CONTROL_URL="${PORTZERO_CONTROL_URL:-http://127.0.0.1:8787}"
BRIDGE_URL="${PORTZERO_BRIDGE_URL:-http://127.0.0.1:8788}"
INFINITY_URL="${PORTZERO_INFINITY_BASE_URL:-}"
STATE_ROOT="${PORTZERO_STATE_ROOT:-/var/lib/portzero}"
OUT="${PORTZERO_HEALTH_FILE:-/var/lib/portzero/health/latest.json}"
BACKUP_DIR="${PORTZERO_BACKUP_DIR:-/var/lib/portzero/backups}"
STRICT="${PORTZERO_HEALTH_STRICT:-0}"
CHECKS=()
FAILS=0
WARNS=0
SEP=""

add() {
  local id="$1" status="$2" detail="$3"
  case "${status}" in fail) FAILS=$((FAILS + 1)) ;; warn) WARNS=$((WARNS + 1)) ;; esac
  CHECKS+=("{\"id\":\"${id}\",\"status\":\"${status}\",\"detail\":\"$(printf '%s' "${detail}" | sed 's/\\/\\\\/g; s/"/\\"/g' | tr '\n' ' ')\"}")
}

json_get() {
  local json="$1" path="$2"
  if command -v python3 >/dev/null 2>&1; then
    printf '%s' "${json}" | python3 -c 'import json,sys
try:
 d=json.load(sys.stdin)
 for k in sys.argv[1].split("."):
  d=d[k]
 print(d)
except Exception:
 print("")' "${path}" 2>/dev/null
  else
    printf ''
  fi
}

unit_state() {
  systemctl is-active "$1" 2>/dev/null || true
}

# Continuum process and public health.
continuum_unit="$(unit_state portzero-continuum)"
if [[ "${continuum_unit}" == "active" ]]; then
  add continuum pass "portzero-continuum.service is active."
else
  add continuum fail "portzero-continuum.service is ${continuum_unit:-unknown}."
fi
control="$(curl -fsS --max-time 10 "${CONTROL_URL}/api/public/health" 2>/dev/null || true)"
if [[ -n "${control}" ]]; then
  chain="$(json_get "${control}" "eventChain.ok")"
  if [[ "${chain}" == "True" || "${chain}" == "true" ]]; then
    add event-chain pass "Continuum event chain verifies."
  else
    add event-chain fail "Continuum event chain is missing or broken."
  fi
  supervisor="$(json_get "${control}" "supervisor.running")"
  if [[ "${supervisor}" == "True" || "${supervisor}" == "true" ]]; then
    add supervisor pass "Supervisor is running."
  else
    add supervisor warn "Supervisor is not running; the API is observation-only."
  fi
else
  add control-api fail "Continuum public health endpoint did not respond."
fi

# Bridge process and upstream.
bridge_unit="$(unit_state portzero-bridge)"
if [[ "${bridge_unit}" == "active" ]]; then
  add bridge pass "portzero-bridge.service is active."
else
  add bridge fail "portzero-bridge.service is ${bridge_unit:-unknown}."
fi
bridge_health="$(curl -fsS --max-time 10 "${BRIDGE_URL}/healthz" 2>/dev/null || true)"
if [[ -n "${bridge_health}" ]]; then
  bridge_ok="$(json_get "${bridge_health}" "ok")"
  if [[ "${bridge_ok}" == "True" || "${bridge_ok}" == "true" ]]; then
    add bridge-upstream pass "Bridge can reach the Continuum SRP control plane."
  else
    add bridge-upstream fail "Bridge cannot reach the Continuum SRP control plane."
  fi
else
  add bridge-health fail "Bridge health endpoint did not respond."
fi

# INFINITY is an independent service. Its absence is a warning for a
# continuum-only installation, but a failure when it is configured.
if [[ -n "${INFINITY_URL}" ]]; then
  infinity="$(curl -fsS --max-time 10 "${INFINITY_URL%/}/health" 2>/dev/null || true)"
  if [[ -z "${infinity}" ]]; then
    infinity="$(curl -fsS --max-time 10 "${INFINITY_URL%/}/healthz" 2>/dev/null || true)"
  fi
  if [[ -n "${infinity}" ]]; then
    add infinity pass "INFINITY health endpoint responded."
  else
    add infinity fail "INFINITY health endpoint did not respond."
  fi
else
  add infinity warn "PORTZERO_INFINITY_BASE_URL is not configured; first contact is not available."
fi

# Disk headroom.
disk_use="$(df -P "${STATE_ROOT}" 2>/dev/null | awk 'NR==2 {gsub(/%/,"",$5); print $5}')"
if [[ -n "${disk_use}" && "${disk_use}" -lt 85 ]]; then
  add disk pass "State filesystem is ${disk_use}% full."
elif [[ -n "${disk_use}" && "${disk_use}" -lt 95 ]]; then
  add disk warn "State filesystem is ${disk_use}% full."
else
  add disk fail "State filesystem is ${disk_use:-unknown}% full."
fi

# Budget ledger from the public world.
world="$(curl -fsS --max-time 10 "${CONTROL_URL}/api/public/world" 2>/dev/null || true)"
if [[ -n "${world}" ]]; then
  usd_used="$(json_get "${world}" "budgets.global.usdUsed")"
  usd_limit="$(json_get "${world}" "budgets.global.usdLimit")"
  tokens_used="$(json_get "${world}" "budgets.global.tokensUsed")"
  tokens_limit="$(json_get "${world}" "budgets.global.tokenLimit")"
  if [[ -n "${usd_used}" && -n "${usd_limit}" ]]; then
    if python3 -c 'import sys; u=float(sys.argv[1]); l=float(sys.argv[2]); exit(0 if l>0 and u/l < 0.8 else (1 if u/l < 1 else 2))' "${usd_used}" "${usd_limit}" 2>/dev/null; then
      add budget pass "Global USD spend is ${usd_used} of ${usd_limit}."
    else
      rc=$?
      if [[ "${rc}" -eq 1 ]]; then
        add budget warn "Global USD spend is above 80%: ${usd_used} of ${usd_limit}."
      else
        add budget fail "Global USD spend is at or above the configured limit: ${usd_used} of ${usd_limit}."
      fi
    fi
  else
    add budget warn "Global budget ledger could not be read."
  fi
  if [[ -n "${tokens_used}" && -n "${tokens_limit}" ]]; then
    add tokens pass "Global token use is ${tokens_used} of ${tokens_limit}."
  fi
else
  add world fail "Public world endpoint did not respond."
fi

# Backup freshness. A provider snapshot is not an off-site backup, so this
# checks the local archive created by the package's backup timer.
latest="$(find "${BACKUP_DIR}" -maxdepth 1 -type f -name 'portzero-*.tar.gz' -printf '%T@ %p\n' 2>/dev/null | sort -nr | head -n 1 | awk '{print $2}')"
if [[ -n "${latest}" ]]; then
  age_h=$(( ($(date +%s) - $(stat -c %Y "${latest}")) / 3600 ))
  if [[ "${age_h}" -le 36 ]]; then
    add backup pass "Latest local backup is ${age_h} hours old."
  else
    add backup warn "Latest local backup is ${age_h} hours old."
  fi
else
  add backup fail "No local Port Zero archive found in ${BACKUP_DIR}."
fi

# Off-site hook presence. This is a warning because the operator may use a
# provider-side replication tool that is not named restic or rclone.
if [[ -n "${PORTZERO_OFFSITE_SCRIPT:-}" ]]; then
  if [[ -x "${PORTZERO_OFFSITE_SCRIPT}" ]]; then
    add offsite pass "Off-site backup hook is executable."
  else
    add offsite fail "PORTZERO_OFFSITE_SCRIPT is set but not executable."
  fi
else
  add offsite warn "No off-site backup hook configured."
fi

# Clock skew matters for SRP HMAC timestamps.
if command -v timedatectl >/dev/null 2>&1; then
  synced="$(timedatectl show -p NTPSynchronized --value 2>/dev/null || true)"
  if [[ "${synced}" == "yes" ]]; then
    add clock pass "NTP is synchronized."
  else
    add clock warn "NTP is not synchronized."
  fi
fi

if [[ "${STRICT}" == "1" && "${WARNS}" -gt 0 ]]; then
  FAILS=$((FAILS + WARNS))
fi

ok=false
[[ "${FAILS}" -eq 0 ]] && ok=true
mkdir -p "$(dirname "${OUT}")" 2>/dev/null || true
REPORT="{\"format\":\"portzero.health/1\",\"generatedAt\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\",\"host\":\"$(hostname 2>/dev/null || echo unknown)\",\"ok\":${ok},\"failures\":${FAILS},\"warnings\":${WARNS},\"checks\":[$(IFS=,; echo "${CHECKS[*]}" | sed "s/}{/},{/g")]}"
printf '%s\n' "${REPORT}" > "${OUT}" 2>/dev/null || true
if [[ "${FAILS}" -gt 0 ]]; then
  logger -t portzero-health "healthcheck failed: ${FAILS} failure(s), ${WARNS} warning(s); see ${OUT}" 2>/dev/null || true
  exit 1
fi
logger -t portzero-health "healthcheck passed: ${WARNS} warning(s)" 2>/dev/null || true
exit 0
