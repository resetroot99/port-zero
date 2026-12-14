#!/usr/bin/env bash
# Verify the static 20i package before upload. Read-only.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DIST="${1:-${ROOT_DIR}/deploy/20i/out/dist}"
PUBLIC_URL="${2:-}"
fail=0

require_file() {
  if [[ ! -f "${DIST}/$1" ]]; then
    echo "FAIL: missing ${DIST}/$1" >&2
    fail=1
  fi
}

for file in \
  index.html \
  404.html \
  llms.txt \
  llms-full.txt \
  protocol.json \
  protocol/srp-bridge.md \
  continuum/index.html \
  runtime/continuum.json \
  .htaccess \
  deployment.json; do
  require_file "${file}"
done

if [[ -f "${DIST}/deployment.json" ]]; then
  if ! python3 - "${DIST}" <<'PY'
import hashlib, json, sys
from pathlib import Path
root = Path(sys.argv[1])
data = json.loads((root / "deployment.json").read_text(encoding="utf-8"))
if data.get("format") != "portzero.20i-static/1":
    raise SystemExit(f"bad manifest format: {data.get('format')}")
if not str(data.get("siteUrl", "")).startswith("http"):
    raise SystemExit("siteUrl is not an http(s) URL")
if not str(data.get("publicContinuumApiUrl", "")).startswith("http"):
    raise SystemExit("publicContinuumApiUrl is not an http(s) URL")
entries = data.get("files", [])
if len(entries) <= 10:
    raise SystemExit(f"manifest has too few files: {len(entries)}")
seen = set()
for entry in entries:
    rel = entry.get("path", "")
    path = Path(rel)
    if not rel or path.is_absolute() or ".." in path.parts:
        raise SystemExit(f"unsafe manifest path: {rel!r}")
    if rel in seen:
        raise SystemExit(f"duplicate manifest path: {rel}")
    seen.add(rel)
    target = root / path
    if not target.is_file():
        raise SystemExit(f"manifest file is missing: {rel}")
    payload = target.read_bytes()
    if len(payload) != entry.get("bytes"):
        raise SystemExit(f"size mismatch: {rel}")
    if hashlib.sha256(payload).hexdigest() != entry.get("sha256"):
        raise SystemExit(f"sha256 mismatch: {rel}")
print(f"Manifest OK: {len(entries)} files verified, built {data['builtAt']} at {data['commit'][:12]}")
PY
  then
    fail=1
  fi
else
  fail=1
fi

if grep -R -I -E 'pz_[0-9a-f]{48}|PORTZERO_ADMIN_TOKEN=[0-9a-f]{32,}|sk-[A-Za-z0-9]{20,}' "${DIST}" >/dev/null 2>&1; then
  echo "FAIL: credential-like string found in the static build." >&2
  fail=1
fi

if [[ -n "${PUBLIC_URL}" ]]; then
  for path in / /llms.txt /protocol/srp-bridge.md /api/public/health; do
    if ! curl -fsS --max-time 10 "${PUBLIC_URL%/}${path}" >/dev/null 2>&1; then
      echo "FAIL: ${PUBLIC_URL%/}${path} did not respond." >&2
      fail=1
    fi
  done
fi

if [[ "${fail}" -ne 0 ]]; then exit 1; fi
echo "OK: static package contains the public portal, AI manifests, SRP contract, and no credentials."
