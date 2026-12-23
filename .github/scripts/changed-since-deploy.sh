#!/usr/bin/env bash
# What has to ship to $ENVIRONMENT? Compares HEAD with the last successful deploy
# (refs/deployed/$ENVIRONMENT, and refs/deployed/$ENVIRONMENT-app for the phone app).
# No such ref yet, or EVERYTHING=true: everything counts as changed.
# Writes environment, base, database, api, web, worker, app to $GITHUB_OUTPUT.
set -euo pipefail
: "${ENVIRONMENT:?}"

# The commit in a deployed ref, or nothing (never deployed, or no longer in history).
last() {
  local sha
  sha=$(git ls-remote origin "refs/deployed/$1" | cut -f1)
  [ -n "$sha" ] || return 0
  git cat-file -e "$sha^{commit}" 2>/dev/null || git fetch -q origin "refs/deployed/$1" || return 0
  if git merge-base --is-ancestor "$sha" HEAD; then echo "$sha"; fi
}

BASE=$(last "$ENVIRONMENT")
APP_BASE=$(last "$ENVIRONMENT-app")

# changed <base> <pathspec…> → true|false
changed() {
  local base="$1"
  shift
  if [ "${EVERYTHING:-false}" = "true" ] || [ -z "$base" ]; then
    echo true
  elif git diff --quiet "$base" HEAD -- "$@"; then
    echo false
  else
    echo true
  fi
}

SHARED=(packages package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json .npmrc .nvmrc .vercelignore apps/mobile/app.identity.json)

RESULT=$(
  echo "environment=$ENVIRONMENT"
  echo "base=$BASE"
  echo "database=$(changed "$BASE" apps/api/prisma packages/shared/src/seed packages/shared/src/settings-registry.ts)"
  echo "api=$(changed "$BASE" apps/api "${SHARED[@]}" ':(exclude)apps/api/test')"
  echo "web=$(changed "$BASE" apps/web "${SHARED[@]}" ':(exclude)apps/web/e2e')"
  echo "worker=$(changed "$BASE" workers/python ':(exclude)workers/python/tests')"
  # version.json and fingerprints are written by a store build, not shipped in the bundle.
  echo "app=$(changed "$APP_BASE" apps/mobile packages pnpm-lock.yaml \
    ':(exclude)apps/mobile/version.json' ':(exclude)apps/mobile/fingerprints' \
    ':(exclude)apps/mobile/fastlane' ':(exclude)apps/mobile/docs' ':(exclude)apps/mobile/Gemfile*')"
)

echo "$RESULT"
if [ -n "${GITHUB_OUTPUT:-}" ]; then echo "$RESULT" >>"$GITHUB_OUTPUT"; fi
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  {
    echo "### Since the last deploy (${BASE:0:7})"
    echo ""
    echo "$RESULT" | sed 's/^/- /'
  } >>"$GITHUB_STEP_SUMMARY"
fi
