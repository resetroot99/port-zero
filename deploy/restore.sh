#!/usr/bin/env bash
set -euo pipefail

ARCHIVE="${1:?usage: restore.sh /var/backups/portzero/portzero-YYYY...tar.gz}"
STATE_ROOT="${PORTZERO_STATE_ROOT:-/var/lib/portzero}"

if [[ ! -f "${ARCHIVE}" ]]; then
  echo "No such archive: ${ARCHIVE}" >&2
  exit 1
fi
if [[ -f "${ARCHIVE}.sha256" ]]; then
  sha256sum --check "${ARCHIVE}.sha256"
fi

install -d -m 700 "${STATE_ROOT}"
SAFETY="${STATE_ROOT}.before-restore-$(date -u +%Y%m%dT%H%M%SZ)"
if [[ -d "${STATE_ROOT}" && -n "$(ls -A "${STATE_ROOT}" 2>/dev/null || true)" ]]; then
  cp -a "${STATE_ROOT}" "${SAFETY}"
  echo "Preserved current state at ${SAFETY}"
fi

# Refuse path traversal: tar lists entries relative to the archive root.
tar --list --file "${ARCHIVE}" | grep -E '(^/|(^|/)\.\.(/|$))' && {
  echo "Archive contains an unsafe path; refusing to restore." >&2
  exit 1
} || true
tar --extract --gzip --file "${ARCHIVE}" --directory "${STATE_ROOT}"
echo "Restored ${ARCHIVE} into ${STATE_ROOT}"
echo "Restart the runtime; it verifies the event chain and resynchronizes derived state."
