#!/usr/bin/env bash
set -euo pipefail
SECRET_FILE="${RELAY_SECRET_FILE:-$HOME/.wealth-relay/secret.txt}"
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/sec"
cp "$SECRET_FILE" "$WORK/sec/secret.txt"
w() { cygpath -w "$1" 2>/dev/null || echo "$1"; }
MSYS_NO_PATHCONV=1 docker run --rm \
  -v "$(w "$WORK/sec"):/sec:ro" -v "$(w "$(pwd)/scripts/relay-status-check.mjs"):/check.mjs:ro" \
  node:20-alpine node /check.mjs
