/* Node-side checks (fs/child_process), so plain JS: the app tsconfig has no Node types. */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/** Store-readiness guards: identity/version in sync, privacy manifest + Info.plist keys present, no stray permissions. */
describe('store readiness', () => {
  const identity = JSON.parse(read('app.identity.json'));
  const version = JSON.parse(read('version.json')).version;

  it('native projects match app.identity.json + version.json', () => {
    expect(() =>
      execFileSync('node', [path.join(ROOT, 'scripts/apply-app-identity.js'), '--check'], {
        stdio: 'pipe',
      }),
    ).not.toThrow();
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(identity.iosBundleId).toMatch(/^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+$/i);
    expect(identity.androidApplicationId).toMatch(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/);
  });

  it('Info.plist declares export compliance and only the usage strings we need', () => {
    const plist = read('ios/DentaForge/Info.plist');
    expect(plist).toMatch(/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/);
    const usage = [...plist.matchAll(/<key>(NS\w+UsageDescription)<\/key>/g)].map((m) => m[1]);
    // Microphone: voice notes for the designer (intake + chat). Photo library and
    // camera: the photo picker for chat and change requests (expo-image-picker).
    expect(usage.sort()).toEqual([
      'NSCameraUsageDescription',
      'NSMicrophoneUsageDescription',
      'NSPhotoLibraryAddUsageDescription',
      'NSPhotoLibraryUsageDescription',
    ]);
  });

  it('privacy manifest declares no tracking and the collected data types', () => {
    const x = read('ios/DentaForge/PrivacyInfo.xcprivacy');
    expect(x).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/);
    for (const t of [
      'PhoneNumber',
      'EmailAddress',
      'Name',
      'Health',
      'PurchaseHistory',
      // First-party usage analytics (opt-in, lib/analytics.ts): linked, not tracking.
      'ProductInteraction',
    ]) {
      expect(x).toContain(`NSPrivacyCollectedDataType${t}`);
    }
    expect(x).not.toMatch(/NSPrivacyCollectedDataTypeTracking<\/key>\s*<true\/>/);
  });

  it('Android manifest requests only the expected permissions and blocks cleartext in release', () => {
    const m = read('android/app/src/main/AndroidManifest.xml');
    const perms = [...m.matchAll(/uses-permission android:name="([^"]+)"/g)]
      .map((x) => x[1])
      .sort();
    expect(perms).toEqual([
      'android.permission.INTERNET',
      'android.permission.POST_NOTIFICATIONS',
      'android.permission.RECORD_AUDIO',
      'android.permission.VIBRATE',
    ]);
    expect(m).not.toContain('usesCleartextTraffic="true"');
    expect(read('android/app/src/main/res/xml/network_security_config.xml')).toContain(
      'base-config cleartextTrafficPermitted="false"',
    );
  });

  it('Android targets the current Play API level and shrinks release builds', () => {
    expect(read('android/build.gradle')).toMatch(/targetSdkVersion = 36/);
    expect(read('android/gradle.properties')).toContain('android.enableMinifyInReleaseBuilds=true');
    // Release is never silently debug-signed (Play rejects it): upload key or explicit local opt-in.
    const gradle = read('android/app/build.gradle');
    expect(gradle).not.toMatch(
      /signingConfig hasUploadKey \? signingConfigs\.release : signingConfigs\.debug/,
    );
    expect(gradle).toContain('throw new GradleException("[DentaCarve] No upload key configured.');
  });

  it('no keystore or signing secret is inside the app folder', () => {
    const hits = [];
    const walk = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (['node_modules', 'build', 'Pods', '.gradle', '.cxx'].includes(e.name)) continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (
          /\.(jks|keystore|p8|p12|mobileprovision)$/.test(e.name) &&
          e.name !== 'debug.keystore'
        )
          hits.push(p);
      }
    };
    walk(path.join(ROOT, 'android'));
    walk(path.join(ROOT, 'ios'));
    walk(path.join(ROOT, 'fastlane'));
    expect(hits).toEqual([]);
  });
});
