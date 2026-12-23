#!/usr/bin/env node
// Point the API's version gate at a freshly uploaded native build
// (post-native-release.yml). Keeps minSupportedBuild and sets latestIsLive=false:
// forcing an update / marking the build live stays a deliberate admin action.
// Env: DD_API_URL, DD_ADMIN_TOKEN, PLATFORM, CHANNEL, BUILD, VERSION_NAME, STORE_URL (optional).
const { DD_API_URL, DD_ADMIN_TOKEN, PLATFORM, CHANNEL, BUILD, VERSION_NAME, STORE_URL } =
  process.env;
const base = DD_API_URL.replace(/\/+$/, '');
const headers = { authorization: `Bearer ${DD_ADMIN_TOKEN}`, 'content-type': 'application/json' };

const list = await fetch(`${base}/v1/admin/app-versions`, { headers });
if (!list.ok) throw new Error(`GET app-versions -> ${list.status}`);
const gates = await list.json();
const cur =
  (Array.isArray(gates) ? gates : []).find(
    (g) => g.platform === PLATFORM && g.channel === CHANNEL,
  ) ?? {};
const build = Number(BUILD);
const body = {
  channel: CHANNEL,
  latestBuild: build,
  latestVersionName: VERSION_NAME,
  latestIsLive: false,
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
