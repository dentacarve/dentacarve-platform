#!/usr/bin/env node
// From the earlier app: point the OTA client at the right manifest host +
// channel BEFORE archiving. Hosts are placeholders until DentaCarve has its
// update server (Phase 2) — change TARGETS, everything else stays.
//
//   node scripts/configure-ota-target.js development   # TestFlight / internal
//   node scripts/configure-ota-target.js production    # App Store / Play
//
// Edits app.json, ios/DentaForge/Supporting/Expo.plist and the Android
// manifest in place. Idempotent.
const fs = require('fs');
const path = require('path');

const TARGETS = {
  development: {
    url: 'https://staging-api.dentaforge.example/v1/updates/manifest',
    channel: 'development',
  },
  production: { url: 'https://api.dentaforge.example/v1/updates/manifest', channel: 'production' },
};

const target = process.argv[2];
const cfg = TARGETS[target];
if (!cfg) {
  console.error('usage: configure-ota-target.js <development|production>');
  process.exit(1);
}

const root = path.resolve(__dirname, '..');
const URL_RE = /https:\/\/(?:staging-api|api)\.dentaforge\.example\/v1\/updates\/manifest/g;
const edit = (rel, fn) => {
  const p = path.join(root, rel);
  fs.writeFileSync(p, fn(fs.readFileSync(p, 'utf8')));
};

const appJsonPath = path.join(root, 'app.json');
const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
appJson.expo.updates.url = cfg.url;
appJson.expo.updates.requestHeaders['expo-channel-name'] = cfg.channel;
fs.writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2) + '\n');

edit('ios/DentaForge/Supporting/Expo.plist', (s) =>
  s
    .replace(URL_RE, cfg.url)
    .replace(
      /(<key>expo-channel-name<\/key>\s*<string>)(?:development|production)(<\/string>)/,
      `$1${cfg.channel}$2`,
    ),
);

edit('android/app/src/main/AndroidManifest.xml', (s) =>
  s
    .replace(URL_RE, cfg.url)
    .replace(
      /(&quot;expo-channel-name&quot;:&quot;)(?:development|production)(&quot;)/,
      `$1${cfg.channel}$2`,
    ),
);

console.log(`OTA target → ${target}: ${cfg.url} (channel "${cfg.channel}")`);
