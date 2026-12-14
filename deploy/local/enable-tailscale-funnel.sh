#!/usr/bin/env bash
# Publish only the loopback public edge through Tailscale Funnel.
#
# Funnel is a public relay: anyone with the ts.net URL can reach the service.
# The Caddy public-edge filter still blocks /operator, /api/admin, and SRP.
set -euo pipefail

EDGE_PORT="${PORTZERO_PUBLIC_EDGE_PORT:-8790}"
HTTPS_PORT="${PORTZERO_FUNNEL_PORT:-443}"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run as root: sudo $0" >&2
  exit 1
fi
if ! command -v tailscale >/dev/null 2>&1; then
  echo "tailscale is not installed. Install it from tailscale.com/download/linux." >&2
  exit 1
fi
if ! tailscale status >/dev/null 2>&1; then
  echo "Tailscale is not connected. Run: sudo tailscale up" >&2
  exit 1
fi
if [[ "${HTTPS_PORT}" != "443" && "${HTTPS_PORT}" != "8443" && "${HTTPS_PORT}" != "10000" ]]; then
  echo "Funnel only supports HTTPS ports 443, 8443, or 10000." >&2
  exit 1
fi
if ! curl -fsS --max-time 5 "http://127.0.0.1:${EDGE_PORT}/healthz" >/dev/null 2>&1; then
  echo "The public edge is not responding on 127.0.0.1:${EDGE_PORT}. Start Caddy first." >&2
  exit 1
fi

# --bg keeps the funnel alive after the command exits. Tailscale creates the
# HTTPS certificate and prints the public ts.net URL.
tailscale funnel --bg --https="${HTTPS_PORT}" "http://127.0.0.1:${EDGE_PORT}"
echo
tailscale funnel status
cat <<EOF

Use the https://*.ts.net URL above as PUBLIC_CONTINUUM_API_URL when building
the static 20i site. This is a public URL, not a private tailnet address.
Verify that /operator and /api/srp/v1/health return 404 before publishing.
EOF
