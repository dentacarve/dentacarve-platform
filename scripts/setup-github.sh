#!/usr/bin/env bash
# One-time setup of the release pipeline's GitHub settings. Safe to run again: each
# value is simply replaced, and anything you skip keeps what it had.
#
#   gh auth login                        (once, as the account that owns the repo)
#   bash scripts/setup-github.sh          everything
#   bash scripts/setup-github.sh apple    only the Apple keys   (also: deploy, android)
#
# Values come from the git-ignored .secrets/deploy folder or are typed here; they go
# straight to GitHub's encrypted secrets and are never printed.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
PART="${1:-all}"
REPO=$(git remote get-url origin | sed -E 's#^(git@github.com:|https://github.com/)##; s#\.git$##')
OWNER=${REPO%%/*}
DIR=.secrets/deploy

command -v gh >/dev/null || { echo "Install the GitHub CLI first: brew install gh"; exit 1; }
if ! GH_TOKEN=$(gh auth token --user "$OWNER" 2>/dev/null); then
  echo "Sign in to GitHub as '$OWNER' first, then run this again:"
  echo "  gh auth login --hostname github.com --git-protocol ssh --skip-ssh-key --web"
  exit 1
fi
export GH_TOKEN
[ "$(gh api "repos/$REPO" --jq .permissions.admin)" = true ] || { echo "'$OWNER' cannot administer $REPO."; exit 1; }

want() { [ "$PART" = all ] || [ "$PART" = "$1" ]; }
# secret <NAME> [environment]   value on stdin, without a trailing newline
secret() {
  local value
  value=$(cat)
  [ -n "$value" ] || { echo "  ✗ $1 is empty"; return 1; }
  if [ -n "${2:-}" ]; then
    printf %s "$value" | gh secret set "$1" --repo "$REPO" --env "$2" >/dev/null
  else
    printf %s "$value" | gh secret set "$1" --repo "$REPO" >/dev/null
  fi
  echo "  ✓ $1${2:+ ($2)}"
}
from_env() { sed -nE "s/^(export )?$2=//p" "$1" | tail -1 | sed -E "s/^(['\"])(.*)\1\$/\2/"; }
ask_file() { # ask_file <question> → path on stdout, empty = skip
  local f
  read -r -p "  $1 (drag the file here, or Enter to skip): " f
  f=$(printf %s "$f" | sed -E "s/^ *['\"]?//; s/['\"]? *\$//; s/\\\\ / /g")
  if [ -n "$f" ] && [ ! -f "$f" ]; then echo "  ✗ not found: $f" >&2; return 1; fi
  printf %s "$f"
}

if want deploy; then
  echo "Environments and deploy keys"
  read -r -s -p "  Vercel token (vercel.com/account/tokens; hidden as you paste): " VERCEL || true; echo # piped text has no line ending
  [ -n "$VERCEL" ] || { echo "  A Vercel token is needed to deploy."; exit 1; }
  for pair in development:staging:development production:production:main; do
    IFS=: read -r ENVIRONMENT NAME BRANCH <<<"$pair"
    # Only that branch may use the environment, so nothing else can read its secrets.
    gh api -X PUT "repos/$REPO/environments/$ENVIRONMENT" --input - >/dev/null \
      <<<'{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}'
    if ! gh api "repos/$REPO/environments/$ENVIRONMENT/deployment-branch-policies" --jq '.branch_policies[].name' | grep -qx "$BRANCH"; then
      gh api -X POST "repos/$REPO/environments/$ENVIRONMENT/deployment-branch-policies" -f name="$BRANCH" >/dev/null
    fi
    printf %s "$VERCEL" | secret VERCEL_TOKEN "$ENVIRONMENT"
    secret DATABASE_URL_DIRECT "$ENVIRONMENT" <"$DIR/$NAME.neon.url"
    from_env "$DIR/$NAME.api.env" RELEASE_TOKEN | secret DD_RELEASE_TOKEN "$ENVIRONMENT"
    for v in VERCEL_ORG_ID VERCEL_PROJECT_API VERCEL_PROJECT_WEB VERCEL_PROJECT_WORKER; do
      value=$(from_env "$DIR/$NAME.vercel.env" "$v")
      [ -n "$value" ] || { echo "  ✗ $v is missing from $DIR/$NAME.vercel.env"; exit 1; }
      gh variable set "$v" --repo "$REPO" --env "$ENVIRONMENT" --body "$value" >/dev/null
    done
    echo "  ✓ Vercel projects ($ENVIRONMENT)"
  done
  gh variable set RELEASES_ENABLED --repo "$REPO" --body true >/dev/null
  echo "  ✓ Deploys are switched on"
fi

if want android; then
  echo "Android"
  SIGNING="$HOME/.dentacarve-signing/signing.env"
  if [ -f "$SIGNING" ]; then
    base64 <"$(from_env "$SIGNING" DF_UPLOAD_STORE_FILE | sed "s#^\$HOME#$HOME#; s#^~#$HOME#")" | secret ANDROID_KEYSTORE_BASE64
    from_env "$SIGNING" DF_UPLOAD_STORE_PASSWORD | secret ANDROID_KEYSTORE_PASSWORD
    from_env "$SIGNING" DF_UPLOAD_KEY_ALIAS | secret ANDROID_KEY_ALIAS
    from_env "$SIGNING" DF_UPLOAD_KEY_PASSWORD | secret ANDROID_KEY_PASSWORD
  else
    echo "  - no $SIGNING on this computer, skipped"
  fi
  F=$(ask_file "Google Play service-account key, .json")
  if [ -n "$F" ]; then secret GOOGLE_PLAY_JSON_KEY <"$F"; fi
fi

if want apple; then
  echo "Apple"
  F=$(ask_file "App Store Connect API key, AuthKey_….p8")
  if [ -n "$F" ]; then
    base64 <"$F" | secret ASC_API_KEY_P8_BASE64
    KEY=$(basename "$F" .p8)
    read -r -p "  Key ID [${KEY#AuthKey_}]: " ID
    printf %s "${ID:-${KEY#AuthKey_}}" | secret ASC_KEY_ID
    read -r -p "  Issuer ID (shown above the list of keys): " ID
    printf %s "$ID" | secret ASC_ISSUER_ID
    read -r -p "  Apple team ID (10 characters): " ID
    printf %s "$ID" | secret FASTLANE_TEAM_ID
  fi
  F=$(ask_file "Apple Distribution certificate, .p12")
  if [ -n "$F" ]; then
    base64 <"$F" | secret IOS_DIST_CERT_BASE64
    read -r -s -p "  Password of that .p12 (hidden): " PW; echo
    printf %s "$PW" | secret IOS_DIST_CERT_PASSWORD
  fi
fi
echo "Done. Secrets now on GitHub:"
gh secret list --repo "$REPO" | cut -f1 | sed 's/^/  /'
