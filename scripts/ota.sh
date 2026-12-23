#!/usr/bin/env bash
# Send an over-the-air app update from this computer (GitHub's "App update (OTA)"
# workflow does the same once its deploy secrets are set).
#
#   bash scripts/ota.sh publish  development|production <rollout %> "What changed" [ios|android]
#   bash scripts/ota.sh baseline development|production [ios|android]
#
# publish   sends JavaScript, text and picture changes to phones that have the app.
#           It stops when native code changed since the last store build: those
#           phones could not run the update, a new store build is needed.
# baseline  run once right after building a store / TestFlight build: remembers its
#           native code (apps/mobile/fingerprints/local/).
#
# Rollout 0 = draft. Raise, pause or roll back in Admin → App releases.
set -euo pipefail
cd "$(dirname "$0")/.."
CMD="${1:-}"; CHANNEL="${2:-}"
case "$CHANNEL" in
  development) BRANCH=development; ENVFILE=staging; API=https://api-staging.dentacarve.com ;;
  production) BRANCH=main; ENVFILE=production; API=https://api.dentacarve.com ;;
  *) sed -n '2,17p' "$0"; exit 1 ;;
esac
FP=apps/mobile/fingerprints/local
fingerprint() { bash .github/scripts/mobile-fingerprint.sh "$1"; }

if [ "$CMD" = baseline ]; then
  mkdir -p "$FP"
  for P in ${3:-ios android}; do
    fingerprint "$P" > "$FP/$CHANNEL.$P.fingerprint"
    echo "Saved the $P baseline for $CHANNEL"
  done
  exit 0
fi
[ "$CMD" = publish ] || { sed -n '2,17p' "$0"; exit 1; }

ROLLOUT="${3:-}"; NOTE="${4:-}"; PLATFORMS="${5:-ios android}"
[[ "$ROLLOUT" =~ ^[0-9]+$ ]] && [ "$ROLLOUT" -le 100 ] || { echo "Rollout must be 0-100"; exit 1; }
[ -n "$NOTE" ] || { echo "Say what changed, for example: \"Faster uploads\""; exit 1; }

# Phones only get code that is on the branch everyone sees.
git fetch -q origin "$BRANCH"
if [ -n "$(git status --porcelain -- apps/mobile packages)" ] ||
  [ "$(git rev-parse 'HEAD^{tree}')" != "$(git rev-parse "origin/$BRANCH^{tree}")" ]; then
  echo "The app code here is not the same as '$BRANCH' on GitHub. Save and push first."
  exit 1
fi

RUNTIME=$(node -p "require('./apps/mobile/app.json').expo.runtimeVersion")
TOKEN=$(sed -nE 's/^RELEASE_TOKEN="?([^"]*)"?$/\1/p' ".secrets/deploy/$ENVFILE.api.env")
[ -n "$TOKEN" ] || { echo "RELEASE_TOKEN is missing in .secrets/deploy/$ENVFILE.api.env"; exit 1; }

for P in $PLATFORMS; do
  [ -f "$FP/$CHANNEL.$P.fingerprint" ] || { echo "No $P build recorded for $CHANNEL (run: baseline)"; exit 1; }
  if [ "$(fingerprint "$P")" != "$(tr -d '[:space:]' < "$FP/$CHANNEL.$P.fingerprint")" ]; then
    echo "Native code changed for $P since the last store build: a new build is needed, not an update."
    exit 1
  fi
done

# The bundle carries the address of the API it talks to.
restore() { (cd apps/mobile && env -u DF_API_URL node scripts/write-build-config.js > /dev/null); }
trap restore EXIT
export DF_API_URL="$API"
pnpm -s --filter @dd/shared build && pnpm -s --filter @dd/api-client build
(cd apps/mobile && node scripts/write-build-config.js > /dev/null)
for P in $PLATFORMS; do
  DIST="$PWD/apps/mobile/dist/$CHANNEL-$P"
  (cd apps/mobile && node_modules/.bin/expo export --clear --platform "$P" --output-dir "$DIST")
  if ! grep -rqa "${API#https://}" "$DIST/_expo"; then
    echo "The $P bundle does not point at $API. Nothing was sent."
    exit 1
  fi
  ARGS=(--channel "$CHANNEL" --platform "$P" --runtime "$RUNTIME" --dist "$DIST" --message "$NOTE")
  [ "$ROLLOUT" -gt 0 ] && ARGS+=(--publish --rollout "$ROLLOUT")
  DD_API_URL="$API" DD_RELEASE_TOKEN="$TOKEN" pnpm -s --filter @dd/api ota:publish "${ARGS[@]}"
done
