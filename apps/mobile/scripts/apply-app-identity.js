#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * Sync app.identity.json (bundle id / application id / display name) and
 * version.json (marketing version) into the native projects so there is ONE
 * place to change them:
 *
 *   node scripts/apply-app-identity.js          # write
 *   node scripts/apply-app-identity.js --check  # exit 1 if anything drifted (CI / jest)
 *
 * Touches: ios/DentaForge.xcodeproj/project.pbxproj (PRODUCT_BUNDLE_IDENTIFIER,
 * MARKETING_VERSION), ios/DentaForge/Info.plist (CFBundleDisplayName),
 * android/app/src/main/res/values/strings.xml (app_name), app.json.
 * android/app/build.gradle reads both JSON files directly at build time, and
 * fastlane reads them in the Appfile/Fastfile, so they need no sync.
 * The build number is never stored: it is unix-epoch-minutes at archive time
 * (scripts/next-build-number.js), as in the earlier app.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const id = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.identity.json'), 'utf8'));
const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'version.json'), 'utf8')).version;
const check = process.argv.includes('--check');

const edits = [
  {
    file: 'ios/DentaForge.xcodeproj/project.pbxproj',
    apply: (s) =>
      s
        .replace(
          /PRODUCT_BUNDLE_IDENTIFIER = [^;]+;/g,
          `PRODUCT_BUNDLE_IDENTIFIER = ${id.iosBundleId};`,
        )
        .replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`),
  },
  {
    file: 'ios/DentaForge/Info.plist',
    apply: (s) =>
      s.replace(
        /(<key>CFBundleDisplayName<\/key>\s*<string>)[^<]*(<\/string>)/,
        `$1${id.displayName}$2`,
      ),
  },
  {
    file: 'android/app/src/main/res/values/strings.xml',
    apply: (s) => s.replace(/(<string name="app_name">)[^<]*(<\/string>)/, `$1${id.displayName}$2`),
  },
  {
    file: 'app.json',
    apply: (s) => {
      const j = JSON.parse(s);
      // j.name is the RN module name (AppRegistry ↔ AppDelegate withModuleName / MainActivity
      // getMainComponentName) — an internal id that must not follow the display name.
      j.expo.name = id.displayName;
      j.expo.ios = { ...j.expo.ios, bundleIdentifier: id.iosBundleId };
      j.expo.android = { ...j.expo.android, package: id.androidApplicationId };
      return JSON.stringify(j, null, 2) + '\n';
    },
  },
];

let drift = 0;
for (const e of edits) {
  const p = path.join(ROOT, e.file);
  const before = fs.readFileSync(p, 'utf8');
  const after = e.apply(before);
  if (before === after) continue;
  drift++;
  if (check) console.error(`[identity] out of sync: ${e.file}`);
  else {
    fs.writeFileSync(p, after);
    console.log(`[identity] updated ${e.file}`);
  }
}
if (check && drift) {
  console.error('Run: node scripts/apply-app-identity.js');
  process.exit(1);
}
if (!drift)
  console.log(`[identity] in sync (${id.iosBundleId} / ${id.androidApplicationId} · ${version})`);
