#!/usr/bin/env node
// From the earlier app: point the OTA client at the right manifest host +
// channel BEFORE archiving. Development builds ask the staging API for
// updates, store builds ask the live one.
//
//   node scripts/configure-ota-target.js development   # TestFlight / internal
//   node scripts/configure-ota-target.js production    # App Store / Play
//
// Each channel signs its updates with its own key; the app only accepts updates
// signed with the certificate built into it (certs/ota-<channel>.crt, public).
//
// Edits app.json, ios/DentaCarve/Supporting/Expo.plist and the Android
// manifest in place. Idempotent.
const fs = require('fs');
const path = require('path');

const TARGETS = {
  development: {
    url: 'https://api-staging.dentacarve.com/v1/updates/manifest',
    channel: 'development',
  },
  production: { url: 'https://api.dentacarve.com/v1/updates/manifest', channel: 'production' },
};

const target = process.argv[2];
const cfg = TARGETS[target];
if (!cfg) {
  console.error('usage: configure-ota-target.js <development|production>');
  process.exit(1);
}

const root = path.resolve(__dirname, '..');
const URL_RE = /https:\/\/(?:api-staging|api)\.dentacarve\.com\/v1\/updates\/manifest/g;
const edit = (rel, fn) => {
  const p = path.join(root, rel);
  fs.writeFileSync(p, fn(fs.readFileSync(p, 'utf8')));
};

const KEY_ID = 'main';
const certificate =
  fs.readFileSync(path.join(root, `certs/ota-${target}.crt`), 'utf8').trim() + '\n';
const metadata = { keyid: KEY_ID, alg: 'rsa-v1_5-sha256' };

const appJsonPath = path.join(root, 'app.json');
const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
appJson.expo.updates.url = cfg.url;
appJson.expo.updates.requestHeaders['expo-channel-name'] = cfg.channel;
appJson.expo.updates.codeSigningCertificate = `./certs/ota-${target}.crt`;
appJson.expo.updates.codeSigningMetadata = metadata;
fs.writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2) + '\n');

edit('ios/DentaCarve/Supporting/Expo.plist', (s) =>
  s
    .replace(URL_RE, cfg.url)
    .replace(
      /(<key>expo-channel-name<\/key>\s*<string>)(?:development|production)(<\/string>)/,
      `$1${cfg.channel}$2`,
    )
    .replace(
      /\t<key>EXUpdatesCodeSigningCertificate<\/key>[\s\S]*?<\/string>\n\t<key>EXUpdatesCodeSigningMetadata<\/key>[\s\S]*?<\/dict>\n/,
      '',
    )
    .replace(
      /<\/dict>\n<\/plist>/,
      `\t<key>EXUpdatesCodeSigningCertificate</key>
\t<string>${certificate}</string>
\t<key>EXUpdatesCodeSigningMetadata</key>
\t<dict>
\t\t<key>alg</key>
\t\t<string>${metadata.alg}</string>
\t\t<key>keyid</key>
\t\t<string>${metadata.keyid}</string>
\t</dict>
</dict>
</plist>`,
    ),
);

edit('android/app/src/main/AndroidManifest.xml', (s) =>
  s
    .replace(URL_RE, cfg.url)
    .replace(
      /(&quot;expo-channel-name&quot;:&quot;)(?:development|production)(&quot;)/,
      `$1${cfg.channel}$2`,
    )
    .replace(/ *<meta-data android:name="expo\.modules\.updates\.CODE_SIGNING_[^>]*\/>\n/g, '')
    .replace(
      /( *)<activity android:name="\.MainActivity"/,
      `$1<meta-data android:name="expo.modules.updates.CODE_SIGNING_CERTIFICATE" android:value="${certificate.replace(/\n/g, '&#xA;')}"/>\n` +
        `$1<meta-data android:name="expo.modules.updates.CODE_SIGNING_METADATA" android:value="${JSON.stringify(metadata).replace(/"/g, '&quot;')}"/>\n` +
        `$1<activity android:name=".MainActivity"`,
    ),
);

console.log(`OTA target → ${target}: ${cfg.url} (channel "${cfg.channel}")`);
