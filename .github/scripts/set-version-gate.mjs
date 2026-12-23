#!/usr/bin/env node
// Point the API's version gate at a freshly uploaded native build
// (post-native-release.yml). Keeps minSupportedBuild: forcing an update stays a
// deliberate admin action. Uploaded is not downloadable: a store build waits for
// review, so it is recorded as not live (an admin marks it live once approved).
// TestFlight / Play internal builds reach testers in minutes: live at once.
// Never goes back to an older build.
// Env: DD_API_URL, DD_RELEASE_TOKEN, PLATFORM, CHANNEL, BUILD, VERSION_NAME, STORE_URL (optional).
const { DD_API_URL, DD_RELEASE_TOKEN, PLATFORM, CHANNEL, BUILD, VERSION_NAME, STORE_URL } =
  process.env;
const base = DD_API_URL.replace(/\/+$/, '');
const headers = { authorization: `Bearer ${DD_RELEASE_TOKEN}`, 'content-type': 'application/json' };

const list = await fetch(`${base}/v1/admin/app-versions`, { headers });
if (!list.ok) throw new Error(`GET app-versions -> ${list.status}`);
const gates = await list.json();
const cur =
  (Array.isArray(gates) ? gates : []).find(
    (g) => g.platform === PLATFORM && g.channel === CHANNEL,
  ) ?? {};
const build = Number(BUILD);
if (!Number.isInteger(build) || build <= 0)
  throw new Error(`BUILD must be a number, got '${BUILD}'`);
if ((cur.latestBuild ?? 0) >= build) {
  console.info(`version gate ${CHANNEL}/${PLATFORM}: already at ${cur.latestBuild}, left as is`);
  process.exit(0);
}
const body = {
  channel: CHANNEL,
  latestBuild: build,
  latestVersionName: VERSION_NAME,
  latestIsLive: CHANNEL === 'development',
  minSupportedBuild: Math.min(cur.minSupportedBuild ?? 0, build),
  storeUrl: STORE_URL || cur.storeUrl || null,
  message: cur.message ?? null,
  reason: `CI native release ${CHANNEL}/${PLATFORM} build ${build}`,
};
const res = await fetch(`${base}/v1/admin/app-versions/${PLATFORM}`, {
  method: 'PUT',
  headers,
  body: JSON.stringify(body),
});
const text = await res.text();
if (!res.ok)
  throw new Error(`PUT app-versions/${PLATFORM} -> ${res.status}: ${text.slice(0, 300)}`);
console.info(
  `version gate ${CHANNEL}/${PLATFORM}: latest ${build} (${VERSION_NAME}), min ${body.minSupportedBuild}`,
);
