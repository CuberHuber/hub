#!/usr/bin/env bash
# Refresh gbrain's read-index from the hub markdown (variant B: no per-write mirroring).
set -euo pipefail
HUB="${HUB_ROOT:-$HOME/Developer/hub}"
echo "Importing $HUB into gbrain…"
gbrain import "$HUB" || {
  echo "gbrain CLI failed (known PGLite-WASM issue on macOS 26.3). Querying still works via MCP." >&2
  exit 1
}
echo "Done."
