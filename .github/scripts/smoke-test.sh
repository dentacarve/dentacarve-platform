#!/usr/bin/env bash
# Are the public addresses answering after a deploy?
#   ENVIRONMENT=production|development .github/scripts/smoke-test.sh api web
set -euo pipefail
case "${ENVIRONMENT:?}" in
  production) API=https://api.dentacarve.com WEB=https://dentacarve.com ;;
  development) API=https://api-staging.dentacarve.com WEB=https://staging.dentacarve.com ;;
  *) echo "unknown environment '$ENVIRONMENT'" >&2; exit 1 ;;
esac
for target in "$@"; do
  case "$target" in
    api) url="$API/v1/health" ;; # also checks the database connection
    web) url="$WEB/" ;;
    *) echo "unknown target '$target'" >&2; exit 1 ;;
  esac
  ok=''
  for i in 1 2 3 4 5 6; do
    code=$(curl -sS -L -o /dev/null -w '%{http_code}' --max-time 30 "$url" || true)
    echo "$url → $code"
    if [ "$code" = 200 ]; then ok=1; break; fi
    sleep $((i * 3))
  done
  if [ -z "$ok" ]; then
    echo "::error::$url is not answering after the deploy. Roll back: Vercel → the project → Deployments → the previous one → Promote."
    exit 1
  fi
done
