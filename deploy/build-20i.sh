#!/usr/bin/env bash
set -euo pipefail
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
game="$repo/integration/infinity/spikes/infinity-combat-lab"
output="${1:?Usage: deploy/build-20i.sh /path/to/output.zip}"
output="$(realpath -m -- "$output")"
build="$(mktemp -d)"
trap 'rm -rf -- "$build"' EXIT
mkdir -p -- "$build/site/awakening" "$(dirname -- "$output")"
(
  cd "$game"
  npm run build -- --mode standalone --outDir "$build/vite" --emptyOutDir
  node standalone.mjs "$build/vite" "$build/site/awakening/index.html"
)
cp "$build/site/awakening/index.html" "$build/site/index.html"
(cd "$build/site" && zip -q "$build/public.zip" index.html awakening/index.html)
install -m 644 "$build/public.zip" "$output"
unzip -t "$output"
