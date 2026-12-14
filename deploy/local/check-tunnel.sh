#!/usr/bin/env bash
# Validate the local public edge and a tunnel configuration before exposure.
set -euo pipefail

CONFIG="${PORTZERO_CLOUDFLARED_CONFIG:-/etc/portzero/cloudflared.yml}"
EDGE="${PORTZERO_PUBLIC_EDGE_URL:-http://127.0.0.1:8790}"
PUBLIC_URL="${PORTZERO_PUBLIC_API_URL:-}"
EDGE_PORT="${PORTZERO_PUBLIC_EDGE_PORT:-8790}"

fail=0
if ! curl -fsS --max-time 5 "${EDGE%/}/healthz" >/dev/null 2>&1; then
  echo "FAIL: public edge ${EDGE} is not responding." >&2
  fail=1
fi
if ! curl -fsS --max-time 5 "${EDGE%/}/api/public/health" >/dev/null 2>&1; then
  echo "FAIL: public API is not reachable through the edge." >&2
  fail=1
fi
for path in /operator /api/admin/status /api/srp/v1/health /srp/v1/health; do
  status="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "${EDGE%/}${path}" 2>/dev/null || true)"
  if [[ "${status}" != "404" ]]; then
    echo "FAIL: ${path} returned ${status}; the public edge must return 404." >&2
    fail=1
  fi
done

if [[ -f "${CONFIG}" ]]; then
  if grep -Eq '127\.0\.0\.1:(8787|8788)|localhost:(8787|8788)' "${CONFIG}"; then
    echo "FAIL: tunnel config points at the operator API or SRP bridge." >&2
    fail=1
  fi
  if ! grep -q "127.0.0.1:${EDGE_PORT}" "${CONFIG}"; then
    echo "FAIL: tunnel config does not point at the public edge port ${EDGE_PORT}." >&2
    fail=1
  fi
  if command -v cloudflared >/dev/null 2>&1; then
    if ! cloudflared tunnel --config "${CONFIG}" ingress validate; then
      echo "FAIL: cloudflared rejected the ingress configuration." >&2
      fail=1
    fi
  fi
else
  echo "WARN: no tunnel config at ${CONFIG}; local edge checks only."
fi

if [[ -n "${PUBLIC_URL}" ]]; then
  for path in /healthz /api/public/health; do
    if ! curl -fsS --max-time 10 "${PUBLIC_URL%/}${path}" >/dev/null 2>&1; then
      echo "FAIL: ${PUBLIC_URL%/}${path} is not reachable." >&2
      fail=1
    fi
  done
  for path in /operator /api/admin/status /api/srp/v1/health; do
    status="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 10 "${PUBLIC_URL%/}${path}" 2>/dev/null || true)"
    if [[ "${status}" != "404" ]]; then
      echo "FAIL: public ${path} returned ${status}; expected 404." >&2
      fail=1
    fi
  done
fi

if [[ "${fail}" -ne 0 ]]; then exit 1; fi
echo "OK: public edge is narrow, loopback-only, and ready for an outbound tunnel."
