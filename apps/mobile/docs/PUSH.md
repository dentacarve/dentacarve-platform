# Push notifications (FCM) — setup

The app uses `@react-native-firebase/app` + `messaging` (`src/lib/push.ts`) with
one Firebase project for iOS and Android (app ID `com.dentacarve.app`). Google
Analytics is off in that project: keep it off, the store privacy answers say so.

Without the config files below, push switches itself off and the app still builds:

- **iOS:** `AppDelegate.swift` calls `FirebaseApp.configure()` only if `GoogleService-Info.plist` is bundled.
- **Android:** `android/app/build.gradle` applies the `com.google.gms.google-services` plugin only if `android/app/google-services.json` exists.
- **JS:** `isPushConfigured()` checks that a Firebase app exists. Every push call returns early when that's false, and in demo mode.

## Setup on a new computer

1. Put the config files here. Both paths are gitignored; do not commit them:
   - `apps/mobile/ios/DentaCarve/GoogleService-Info.plist` (a build step copies it into the app; nothing to add in Xcode)
   - `apps/mobile/android/app/google-services.json`
2. Server: `FIREBASE_SERVICE_ACCOUNT_JSON` = the service-account key as one line. Blank = alerts are only logged.
3. iOS only: upload an APNs auth key (.p8) in Firebase → Project settings → Cloud Messaging.
   The push permission (`aps-environment`) is in `ios/DentaCarve/DentaCarve.entitlements`.
4. Rebuild the native app. Push cannot be added by an over-the-air update.

If the Android release build stops with `Metaspace`, add
`"-Dorg.gradle.jvmargs=-Xmx4g -XX:MaxMetaspaceSize=1536m"`.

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
