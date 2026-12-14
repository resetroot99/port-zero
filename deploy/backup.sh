#!/usr/bin/env bash
set -euo pipefail

# Back up the whole durable state root, not only the JSON store. It contains
# the continuum store, every habitat workspace, and the internal service data
# mounted under /var/lib/portzero/services.
STATE_ROOT="${PORTZERO_STATE_ROOT:-/var/lib/portzero}"
DEST="${1:-/var/backups/portzero}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="${DEST}/portzero-${STAMP}.tar.gz"

install -d -m 700 "${DEST}"
install -d -m 700 "${STATE_ROOT}"

# The store writes each JSON file through a temporary sibling and fsyncs before
# rename. Copying while the service runs therefore yields a point-in-time set
# of complete files, but not a transactional snapshot across all inhabitants
# and service databases. Stop the runtime and the Forgejo/Verdaccio containers
# first for a fully consistent archive.
#
# Unix sockets are runtime plumbing, not durable state. Excluding them keeps a
# running backup from failing while preserving every regular file.
tar --create --gzip --file "${OUT}" \
  --exclude='*.sock' \
  --directory "${STATE_ROOT}" .
sha256sum "${OUT}" > "${OUT}.sha256"
echo "Wrote ${OUT}"
echo "Wrote ${OUT}.sha256"
echo "Included ${STATE_ROOT} (continuum store, habitat workspaces, and service data)."

# Off-site replication is an operator-owned hook, not a hard-coded provider.
# The hook receives the archive and its checksum as two arguments. It must be
# an executable path; this avoids passing an operator string to a shell.
if [[ -n "${PORTZERO_OFFSITE_SCRIPT:-}" ]]; then
  if [[ ! -x "${PORTZERO_OFFSITE_SCRIPT}" ]]; then
    echo "PORTZERO_OFFSITE_SCRIPT is not executable: ${PORTZERO_OFFSITE_SCRIPT}" >&2
    exit 1
  fi
  "${PORTZERO_OFFSITE_SCRIPT}" "${OUT}" "${OUT}.sha256"
  echo "Off-site hook completed for ${OUT}."
fi
