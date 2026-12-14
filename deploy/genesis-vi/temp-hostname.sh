#!/usr/bin/env bash
# Print a temporary public DNS name that resolves to this host's IPv4 address.
# sslip.io is a public wildcard DNS service; it is not a permanent brand domain.
# Replace it with a controlled domain before claiming a permanent deployment.
set -euo pipefail

IP="${1:-}"
if [[ -z "${IP}" ]]; then
  IP="$(curl -4 -fsS --max-time 10 https://api.ipify.org || true)"
fi
if [[ -z "${IP}" ]]; then
  IP="$(curl -4 -fsS --max-time 10 https://ifconfig.me/ip || true)"
fi
if ! [[ "${IP}" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then
  echo "Could not determine a public IPv4 address. Pass it explicitly: $0 203.0.113.10" >&2
  exit 1
fi
for octet in ${IP//./ }; do
  if (( octet < 0 || octet > 255 )); then
    echo "Invalid IPv4 address: ${IP}" >&2
    exit 1
  fi
done
printf '%s.sslip.io\n' "${IP}"
