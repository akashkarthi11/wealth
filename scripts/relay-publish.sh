#!/usr/bin/env bash
# First-time publish of a local directory that has no relay push history yet (a brand-new repo, or one this
# laptop never pushed to before) through the karthi-github-relay Vercel project. Unlike relay-push.sh, this does
# not diff against a prior local commit or a refs/relay/<branch> marker - it sends every file under SRC_DIR as one
# commit. Use it once per target repo; after that, relay-push.sh (from inside that repo, once it is a git repo
# itself) can take over for incremental pushes IF that repo also gets its own scripts/relay-push.mjs with repo
# support, or re-run this script again (safe - prepare() is idempotent, and the commit just adds/overwrites files).
#
# Usage:
#   scripts/relay-publish.sh <owner/repo> <branch> <src-dir> "<commit message>" [dry]
set -euo pipefail
REPO="${1:?usage: scripts/relay-publish.sh <owner/repo> <branch> <src-dir> \"<message>\" [dry]}"
BRANCH="${2:?usage: scripts/relay-publish.sh <owner/repo> <branch> <src-dir> \"<message>\" [dry]}"
SRC="${3:?usage: scripts/relay-publish.sh <owner/repo> <branch> <src-dir> \"<message>\" [dry]}"
MESSAGE="${4:?give a commit message}"
DRY="${5:-}"
[ -d "$SRC" ] || { echo "Source directory not found: $SRC" >&2; exit 1; }
SECRET_FILE="${RELAY_SECRET_FILE:-$HOME/.wealth-relay/secret.txt}"
[ -f "$SECRET_FILE" ] || { echo "Relay secret file not found: $SECRET_FILE" >&2; exit 1; }
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/repo" "$WORK/sec" "$WORK/job"
if [ -d "$SRC/.git" ]; then
  # Only ever sends what git actually tracks (honors .gitignore) - never a raw directory walk.
  git -C "$SRC" -c core.autocrlf=false -c core.eol=lf archive HEAD | tar -x -C "$WORK/repo"
else
  cp -r "$SRC"/. "$WORK/repo"/
fi
printf '%s' "$MESSAGE" > "$WORK/job/message.txt"
cp "$SECRET_FILE" "$WORK/sec/secret.txt"
echo "Publishing $SRC to $REPO@$BRANCH"
w() { cygpath -w "$1" 2>/dev/null || echo "$1"; }
MSYS_NO_PATHCONV=1 docker run --rm -e REPO="$REPO" -e BRANCH="$BRANCH" \
  -v "$(w "$WORK/repo"):/repo:ro" -v "$(w "$WORK/sec"):/sec:ro" -v "$(w "$WORK/job"):/work:ro" \
  -v "$(w "$(pwd)/scripts/relay-publish.mjs"):/relay-publish.mjs:ro" node:20-alpine node /relay-publish.mjs $DRY
