#!/usr/bin/env bash
# Staging → live: merge `development` into `main` and push.   pnpm promote "what is in it"
#
# Works in a temporary checkout, so your own files and branch are not touched.
# Refuses when development's own checks and staging deploy have not passed, or when
# live would end up different from what was tested on staging. The push to main
# starts the production deploy.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
WHAT="${1:?usage: pnpm promote \"<short description>\"}"
REPO=$(git remote get-url origin | sed -E 's#^(git@github.com:|https://github.com/)##; s#\.git$##')

git fetch -q origin main development
# The newest commit a person made (the release robot's own commits skip the checks).
DEV=$(git log -1 --first-parent --invert-grep --grep='\[skip ci\]' --format=%H origin/development)
if [ -z "$(git rev-list -n1 origin/main..origin/development)" ]; then
  echo "Nothing to promote: main already has everything from development."
  exit 0
fi

RESULT=$(curl -fsS "https://api.github.com/repos/$REPO/actions/workflows/deploy.yml/runs?branch=development&head_sha=$DEV&per_page=1" |
  node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>{const r=JSON.parse(s).workflow_runs[0];console.log(r?(r.conclusion||r.status):'not found')})")
if [ "$RESULT" != success ]; then
  echo "✗ The staging run for ${DEV:0:7} is '$RESULT', not 'success'. Wait for it, or fix it first:" >&2
  echo "  https://github.com/$REPO/actions/workflows/deploy.yml" >&2
  exit 1
fi

DIR=$(mktemp -d)
trap 'git worktree remove --force "$DIR/main" 2>/dev/null; rmdir "$DIR" 2>/dev/null || true' EXIT
git worktree add -q --detach "$DIR/main" origin/main
cd "$DIR/main"
git merge -q --no-ff origin/development -m "Merge development into main: $WHAT"

# Files the release robot commits on each branch may differ; nothing else may.
DIFF=$(git diff --stat origin/development HEAD -- . ':(exclude)apps/mobile/fingerprints' ':(exclude)apps/mobile/version.json')
if [ -n "$DIFF" ]; then
  echo "✗ main has changes that were never on staging. Merge main into development and test that first:" >&2
  echo "$DIFF" >&2
  exit 1
fi
git log --oneline --no-merges origin/main..HEAD
git push origin HEAD:main
echo "Going live: https://github.com/$REPO/actions/workflows/deploy.yml"
