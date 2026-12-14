#!/usr/bin/env bash
# Install the Port Zero runtime inside the local Linux VM.
#
# Run from a source checkout as root. This is a wrapper around the Genesis VI
# installer; it does not create inhabitants, start the experiment, or open a
# public port. The public edge is loopback-only until a tunnel is configured.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
exec "${ROOT_DIR}/deploy/genesis-vi/install.sh" --local "$@"
