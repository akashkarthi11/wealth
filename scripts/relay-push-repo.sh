#!/usr/bin/env bash
# Like relay-push.sh, but for a repo cloned via relay-clone.sh (no 'origin' remote configured) living in its own
# directory. Run from inside that repo's root. Diffs against refs/relay/<branch> if set, else the repo's very
# first commit (the one relay-clone.sh made, which recorded the GitHub sha it cloned from in its message).
#
# Usage, from the target repo's root (e.g. wealth-bss-dev):
#   REPO=owner/name /path/to/wealth/scripts/relay-push-repo.sh <branch> "<commit message>" [dry]
set -euo pipefail
REPO="${REPO:?set REPO=owner/name}"
BRANCH="${1:?usage: REPO=owner/name relay-push-repo.sh <branch> \"<message>\" [dry]}"
MESSAGE="${2:?give a commit message}"
DRY="${3:-}"
SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SECRET_FILE="${RELAY_SECRET_FILE:-$HOME/.wealth-relay/secret.txt}"
[ -f "$SECRET_FILE" ] || { echo "Relay secret file not found: $SECRET_FILE" >&2; exit 1; }
HEAD_SHA="$(git rev-parse HEAD)"
BASE="$(git rev-parse -q --verify "refs/relay/$BRANCH" || git rev-list --max-parents=0 HEAD | tail -1)"
[ "$BASE" = "$HEAD_SHA" ] && { echo "Nothing new since the last relay push ($BASE)."; exit 0; }
WORK="$(mktemp -d)"; trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/repo" "$WORK/sec" "$WORK/job"
git -c core.autocrlf=false -c core.eol=lf archive "$HEAD_SHA" | tar -x -C "$WORK/repo"
git diff --no-renames --name-status "$BASE" "$HEAD_SHA" > "$WORK/job/changes.txt"
printf '%s' "$MESSAGE" > "$WORK/job/message.txt"
cp "$SECRET_FILE" "$WORK/sec/secret.txt"
echo "Sending $(wc -l < "$WORK/job/changes.txt") changed files ($BASE..$HEAD_SHA) to $REPO@$BRANCH"
w() { cygpath -w "$1" 2>/dev/null || echo "$1"; }
EXPECT="$(cat "$(git rev-parse --git-common-dir)/relay-remote/$BRANCH" 2>/dev/null || true)"
MSYS_NO_PATHCONV=1 docker run --rm -e REPO="$REPO" -e BRANCH="$BRANCH" -e EXPECT="$EXPECT" \
  -v "$(w "$WORK/repo"):/repo:ro" -v "$(w "$WORK/sec"):/sec:ro" -v "$(w "$WORK/job"):/work:ro" \
  -v "$(w "$SCRIPTS_DIR/relay-push.mjs"):/relay-push.mjs:ro" node:20-alpine node /relay-push.mjs $DRY | tee "$WORK/out.txt"
if [ "$DRY" != "dry" ]; then
  git update-ref "refs/relay/$BRANCH" "$HEAD_SHA"
  GH_SHA="$(grep -o 'COMMIT [0-9a-f]\{40\}' "$WORK/out.txt" | cut -d' ' -f2 || true)"
  if [ -n "$GH_SHA" ]; then mkdir -p "$(git rev-parse --git-common-dir)/relay-remote"; printf "%s" "$GH_SHA" > "$(git rev-parse --git-common-dir)/relay-remote/$BRANCH"; fi
fi
