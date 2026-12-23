#!/usr/bin/env bash
# Print the @expo/fingerprint hash of the native runtime for one platform.
#   .github/scripts/mobile-fingerprint.sh ios|android
# Must run on ubuntu-latest from a clean checkout, the same environment the
# baselines in apps/mobile/fingerprints/ are written from (post-native-release),
# or hashes will not match.
set -euo pipefail
platform="${1:?usage: mobile-fingerprint.sh ios|android}"
cd "$(dirname "$0")/../../apps/mobile"
node_modules/.bin/expo-updates fingerprint:generate --platform "$platform" |
  node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>process.stdout.write(JSON.parse(s).hash))"
