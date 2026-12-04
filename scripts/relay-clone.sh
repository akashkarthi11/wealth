#!/usr/bin/env bash
# A full, read-only first pull of a repository the karthi-github-relay can also reach (via GITHUB_RELAY_REPOS), for a
# repo that is not a branch of wealth - e.g. wealth-bff or wealth-bss. Writes the whole tree into a NEW sibling
# directory (not inside wealth), then `git init`s it there so later changes show as an ordinary diff.
#
# Usage, from the wealth repo root:
#   scripts/relay-clone.sh akashkarthi11/wealth-bff main ../wealth-bff
#
# The target directory must not already exist. This is a one-time clone, not an incremental pull: re-run it (to a new
# or emptied directory) to refresh, since these repos are not tracked with a base/compare marker the way wealth's own
# branches are.
set -euo pipefail
REPO="${1:?usage: scripts/relay-clone.sh <owner/repo> <branch> <target-dir>}"
BRANCH="${2:?usage: scripts/relay-clone.sh <owner/repo> <branch> <target-dir>}"
TARGET="${3:?usage: scripts/relay-clone.sh <owner/repo> <branch> <target-dir>}"
[ -e "$TARGET" ] && { echo "Target already exists: $TARGET (remove it first, or clone to a different path)" >&2; exit 1; }
SECRET_FILE="${RELAY_SECRET_FILE:-$HOME/.wealth-relay/secret.txt}"
[ -f "$SECRET_FILE" ] || { echo "Relay secret file not found: $SECRET_FILE" >&2; exit 1; }
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/sec" "$WORK/out"
cp "$SECRET_FILE" "$WORK/sec/secret.txt"
w() { cygpath -w "$1" 2>/dev/null || echo "$1"; }
MSYS_NO_PATHCONV=1 docker run --rm -e REPO="$REPO" -e BRANCH="$BRANCH" \
  -v "$(w "$WORK/sec"):/sec:ro" -v "$(w "$WORK/out"):/out" -v "$(w "$(pwd)/scripts/relay-clone.mjs"):/relay-clone.mjs:ro" node:20-alpine node /relay-clone.mjs
[ -f "$WORK/out/meta.json" ] || { echo "Nothing was cloned." >&2; exit 1; }
mkdir -p "$TARGET"
cp -R "$WORK/out/files/." "$TARGET/"
SHA="$(grep -o '"sha":"[0-9a-f]\{40\}"' "$WORK/out/meta.json" | cut -d'"' -f4)"
git -C "$TARGET" init -q
git -C "$TARGET" add -A
git -C "$TARGET" -c user.name="relay" -c user.email="relay@localhost" commit -q -m "Clone $REPO@$BRANCH at ${SHA:0:7} through the relay"
echo "Cloned $REPO@$BRANCH into $TARGET (local git history started at ${SHA:0:7})."
