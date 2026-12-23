#!/usr/bin/env bash
# Deploy one Vercel project from the clean copy in $RUNNER_TEMP/site.
#   .github/scripts/vercel-deploy.sh <label>
# Env: VERCEL_TOKEN, VERCEL_ORG_ID, VERCEL_PROJECT_ID. Staging and production are
# separate Vercel projects, so both use --prod.
set -euo pipefail
label="${1:?usage: vercel-deploy.sh <label>}"
for v in VERCEL_TOKEN VERCEL_ORG_ID VERCEL_PROJECT_ID; do
  if [ -z "${!v:-}" ]; then
    echo "::error::$v is not set for this environment (run scripts/setup-github.sh)."
    exit 1
  fi
done
cd "$RUNNER_TEMP/site"
url=$(npx --yes vercel@69.8.0 deploy --prod --yes --token="$VERCEL_TOKEN")
echo "- $label: $url" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
echo "Deployed $label: $url"
