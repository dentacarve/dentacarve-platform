# Push notifications (FCM) — setup

The app ships with `@react-native-firebase/app` + `messaging` wired the earlier app way
(`src/lib/push.ts`), but **DentaCarve has no Firebase project yet**, so push is switched off
automatically:

- **iOS:** `AppDelegate.swift` calls `FirebaseApp.configure()` only if `GoogleService-Info.plist` is bundled.
- **Android:** `android/app/build.gradle` applies the `com.google.gms.google-services` plugin only if `android/app/google-services.json` exists.
- **JS:** `isPushConfigured()` checks `firebase.apps.length > 0`. Every push call returns early when that's false, and in demo mode.

## Turning it on

1. Create a Firebase project. Add an iOS app with bundle id `com.dentacarve.app` and an Android app with package `com.dentacarve.app`.
2. Download the config files and put them here. Both paths are gitignored, so ask before committing them:
   - `apps/mobile/ios/DentaForge/GoogleService-Info.plist`. Also add it to the DentaForge target in Xcode, under Copy Bundle Resources.
   - `apps/mobile/android/app/google-services.json`
3. iOS only:
   - Upload an APNs auth key (.p8) in Firebase → Project settings → Cloud Messaging.
   - Enable the *Push Notifications* capability, which adds `aps-environment` in a `DentaCarve.entitlements` file.
   - `UIBackgroundModes → remote-notification` is already in `Info.plist`.
4. Rebuild the native app: run `pnpm mobile:ios` / `pnpm mobile:android`. Pod install and the Gradle sync pick up Firebase automatically.

## How it works

After login, `enablePushAfterLogin()`:

1. asks for permission;
2. gets the FCM token;
3. registers it with `POST /v1/me/push-devices` (`api().me.registerPushDevice`), sending the platform and app version;
4. re-registers whenever the token refreshes.

On sign-out, `disablePushBeforeLogout()` unregisters the device while the session is still valid.

How each message type is handled:

| Message | Handling |
|---|---|
| Notification taps (cold start and background) | Open the case named by `data.caseId` |
| Foreground messages | Shown as an in-app banner |
