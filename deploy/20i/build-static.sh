#!/usr/bin/env bash
# Build the public Astro portal for 20i reseller shared hosting.
#
# This does not deploy or upload anything. It produces a checksummed directory
# and tarball that can be inspected before it is copied into public_html.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
OUT_ROOT="${PORTZERO_20I_OUT:-${ROOT_DIR}/deploy/20i/out}"
SITE_URL="${PUBLIC_SITE_URL:-}"
API_URL="${PUBLIC_CONTINUUM_API_URL:-}"

usage() {
  cat <<'EOF'
Usage: PUBLIC_SITE_URL=https://example.com \
       PUBLIC_CONTINUUM_API_URL=https://public-tunnel.example \
       deploy/20i/build-static.sh

PUBLIC_CONTINUUM_API_URL is the tunnel origin, without /api or a trailing
slash. The site appends /api/public/world and /api/public/health itself.
EOF
}

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then usage; exit 0; fi
if [[ -z "${SITE_URL}" || -z "${API_URL}" ]]; then
  usage >&2
  exit 2
fi
for url in "${SITE_URL}" "${API_URL}"; do
  if ! [[ "${url}" =~ ^https?://[^/[:space:]]+$ ]]; then
    echo "URL must be an origin with http(s) and no path: ${url}" >&2
    exit 1
  fi
done

cd "${ROOT_DIR}"
echo "Building the static portal for ${SITE_URL}"
PUBLIC_SITE_URL="${SITE_URL}" PUBLIC_CONTINUUM_API_URL="${API_URL}" pnpm build

rm -rf "${OUT_ROOT}"
install -d -m 755 "${OUT_ROOT}/dist"
cp -a "${ROOT_DIR}/dist/." "${OUT_ROOT}/dist/"
install -m 644 "${ROOT_DIR}/deploy/20i/.htaccess" "${OUT_ROOT}/dist/.htaccess"

# Fail closed if a real-looking credential reaches the public build.
if grep -R -I -E 'pz_[0-9a-f]{48}|PORTZERO_ADMIN_TOKEN=[0-9a-f]{32,}|sk-[A-Za-z0-9]{20,}' "${OUT_ROOT}/dist" >/dev/null 2>&1; then
  echo "Refusing to package the site: a credential-like string was found in dist." >&2
  exit 1
fi

COMMIT="$(git rev-parse HEAD 2>/dev/null || echo unknown)"
BUILT_AT="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
export COMMIT BUILT_AT SITE_URL API_URL OUT_ROOT
python3 - <<'PY'
import hashlib, json, os
from pathlib import Path
root = Path(os.environ["OUT_ROOT"]) / "dist"
files = []
for path in sorted(root.rglob("*")):
    if path.is_file():
        rel = path.relative_to(root).as_posix()
        data = path.read_bytes()
        files.append({"path": rel, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()})
manifest = {
    "format": "portzero.20i-static/1",
    "version": "0.1.0",
    "builtAt": os.environ["BUILT_AT"],
    "commit": os.environ["COMMIT"],
    "siteUrl": os.environ["SITE_URL"],
    "publicContinuumApiUrl": os.environ["API_URL"],
    "files": files,
    "note": "Static public portal only. The runtime, operator console, and SRP bridge are not in this package.",
}
(root / "deployment.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
print(f"Wrote {root / 'deployment.json'} with {len(files)} files")
PY

tar --create --gzip --file "${OUT_ROOT}/portzero-20i-static.tar.gz" \
  --directory "${OUT_ROOT}/dist" .
sha256sum "${OUT_ROOT}/portzero-20i-static.tar.gz" > "${OUT_ROOT}/portzero-20i-static.tar.gz.sha256"

echo
echo "Static package ready:"
echo "  directory: ${OUT_ROOT}/dist"
echo "  archive:   ${OUT_ROOT}/portzero-20i-static.tar.gz"
echo "  checksum:  ${OUT_ROOT}/portzero-20i-static.tar.gz.sha256"
echo
echo "Upload the CONTENTS of ${OUT_ROOT}/dist into the 20i public_html directory."
echo "Read deploy/20i/README.md before publishing. No upload was performed."
