# DentaCarve — App Store & Google Play submission checklist

Everything that can be done without the founder's accounts, keys or domain is
already in the repo. This file is the list of what's left and the answers to
paste into App Store Connect and the Play Console.

| What | Where in the repo |
| --- | --- |
| Bundle id / application id / display name / domain | `apps/mobile/app.identity.json` (sync with `node scripts/apply-app-identity.js`) |
| Marketing version | `apps/mobile/version.json` (`node scripts/version.js patch\|minor\|major`) |
| Build number | unix-epoch-minutes at build time (`scripts/next-build-number.js`), never committed |
| Icons + splash | masters in `assets/brand/*.svg`; `node scripts/generate-brand-assets.js` |
| iOS privacy manifest | `ios/DentaCarve/PrivacyInfo.xcprivacy` |
| Android signing | `android/app/build.gradle` (reads `DF_UPLOAD_*` from env or Gradle properties) |
| Store listing copy | `fastlane/metadata/ios/…`, `fastlane/metadata/android/…` |
| Screenshots | `fastlane/screenshots/ios/en-US/`, `fastlane/screenshots/android/en-US/phoneScreenshots/` (1080×1920, 9:16) |
| Upload lanes | `fastlane/Fastfile` |

Placeholders still in use: `com.dentacarve.app` (bundle id + application id),
`dentacarve.example` (domain → Privacy, Terms, support, deletion URLs),
`dentacarve@gmail.com` (support and privacy), review contact names, and the
reviewer phone + code.

---

## 1. Accounts (founder, one-off)

1. **Legal entity + D-U-N-S number.** Apple needs a D-U-N-S number to enrol
   as an *organisation* (shows the company name as seller, required for a
   medical/business app). Look the company up or request one free at
   <https://developer.apple.com/enroll/duns-lookup/> (allow up to 5 working days).
   Google also asks for a D-U-N-S number for organisation accounts.
2. **Apple Developer Program** (organisation, USD 99/year) at
   <https://developer.apple.com/programs/enroll/>. Then in App Store Connect:
   - Users and Access → Integrations → App Store Connect API → generate a key
     with *App Manager* role. Keep the `.p8` **outside the repo**
     (e.g. `~/.appstoreconnect/private_keys/`).
   - Note the Team ID (Membership page) and the issuer id.
3. **Google Play Console** (organisation, USD 25 one-off) at
   <https://play.google.com/console/signup>. Complete identity verification.
   New *personal* accounts must run a 12-tester / 14-day closed test before
   production; organisation accounts are exempt — another reason to enrol as
   an organisation.
   - Setup → API access → create a service account with *Release manager*
     permission, download the JSON key (outside the repo).
4. **Domain + pages.** Buy the domain, then publish (the app already links to them):
   - `https://<domain>/privacy` — Privacy Policy (must name the data in §5,
     the retention periods, the grace period, and the contact email).
   - `https://<domain>/terms` — Terms of Service.
   - `https://<domain>/support` — support page with an email address.
   - `https://<domain>/delete-account` — **Google Play requires a web page**
     where users can request deletion without the app (form or instructions +
     email). Apple requires the in-app path, which exists.
5. **Mailboxes**: `support@` and `privacy@` on the domain.

## 2. Fill in the placeholders

1. `apps/mobile/app.identity.json` → real `domain`, `supportEmail`,
   `privacyEmail`; change `iosBundleId` / `androidApplicationId` only if you
   want a different id **before the first upload** (it can never change after).
   Then run:
   ```sh
   cd apps/mobile
   node scripts/apply-app-identity.js
   pnpm test   # store-readiness tests check the sync
   ```
2. `fastlane/metadata/ios/en-US/{support_url,marketing_url,privacy_url}.txt`
   → real URLs. `fastlane/metadata/ios/copyright.txt` → legal entity name.
3. `fastlane/metadata/ios/review_information/*` → your name, phone, email and
   the reviewer login (see §8). Remove the `[FOUNDER: …]` line from `notes.txt`.
4. API hosts: `src/config/env.ts` (`PROD_API_URL`, `STAGING_API_URL`) and
   `scripts/configure-ota-target.js` (OTA manifest hosts).
5. Push (optional for v1): add `GoogleService-Info.plist` /
   `google-services.json` (see `docs/PUSH.md`) **and** enable the Push
   Notifications capability + `aps-environment` entitlement in Xcode. Without
   them the app works; push is simply off. If push stays off for v1, also
   remove `remote-notification` from `UIBackgroundModes` in `Info.plist`.

## 3. Signing

### iOS
Either:
- **match** (recommended for a team): create a private git repo for certs,
  `bundle exec fastlane match init`, then `MATCH_GIT_URL=… MATCH_PASSWORD=…
  bundle exec fastlane match appstore`. The Fastfile uses match automatically
  when `MATCH_GIT_URL` is set.
- **manual** (the earlier app default): create an *Apple Distribution*
  certificate in Xcode → Settings → Accounts, keep it in the keychain; the lane
  creates/fetches the App Store profile with the API key.

Register the bundle id first (Certificates, IDs & Profiles → Identifiers, or
let `produce` do it: `bundle exec fastlane produce -u <apple id> -a com.dentacarve.app --app_name DentaCarve`).

### Android (Play App Signing)
Google keeps the real app-signing key; you only hold an **upload key**.
Generate it once, store it outside the repo and in your password manager:

```sh
mkdir -p ~/.dentacarve-signing && chmod 700 ~/.dentacarve-signing
keytool -genkeypair -v -storetype PKCS12 \
  -keystore ~/.dentacarve-signing/upload.jks \
  -alias upload -keyalg RSA -keysize 2048 -validity 10000 \
  -dname "CN=DentaCarve, O=<Legal entity>, C=IN"
```

Expose it to Gradle (shell profile, `~/.gradle/gradle.properties`, or CI secrets):

```sh
export DF_UPLOAD_STORE_FILE=$HOME/.dentacarve-signing/upload.jks
export DF_UPLOAD_STORE_PASSWORD=…
export DF_UPLOAD_KEY_ALIAS=upload
export DF_UPLOAD_KEY_PASSWORD=…
```

Release builds sign **only** with this upload key: without it
`bundleRelease` / `assembleRelease` fail with a clear error (Play rejects
debug-signed bundles). For a local smoke test only, opt in to the debug key
with `-PdfAllowDebugSigning=true` (or `DF_ALLOW_DEBUG_SIGNING=true`).

fastlane: `cd apps/mobile && bundle install` (needs network; creates
`Gemfile.lock` — commit it), then `bundle exec fastlane …`. The pipeline was proven with a
throwaway key kept in `~/.dentacarve-signing/upload-throwaway.jks` (outside
the repo) — **do not upload a bundle signed with it**; generate the real one.

## 4. Build + upload

```sh
cd apps/mobile
bundle install                       # fastlane (Ruby ≥ 3.1; system Ruby 2.6 is too old)
export FASTLANE_TEAM_ID=… ASC_KEY_ID=… ASC_ISSUER_ID=… ASC_KEY_PATH=~/.appstoreconnect/private_keys/AuthKey_….p8
export GOOGLE_PLAY_JSON_KEY=~/…/play-service-account.json

bundle exec fastlane ios beta            # TestFlight (development OTA channel)
bundle exec fastlane ios release         # App Store Connect: binary + listing + screenshots (not submitted)
bundle exec fastlane android internal    # Play internal testing
bundle exec fastlane android production  # Play production as a DRAFT
bundle exec fastlane ios metadata        # listing/screenshots only
bundle exec fastlane android metadata
```

Local proof without accounts:
```sh
# Android AAB (needs DF_UPLOAD_* set, see §3)
cd android && ./gradlew bundleRelease -PversionCode=$(node ../scripts/next-build-number.js)
# → android/app/build/outputs/bundle/release/app-release.aab (+ mapping.txt for R8)

# iOS Release build for the simulator
xcodebuild -workspace ios/DentaCarve.xcworkspace -scheme DentaCarve -configuration Release \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath ios/build/release-sim CODE_SIGNING_ALLOWED=NO build
```

**First Play release:** the API refuses uploads until the app exists and the
first production release was created once by hand in the Console (listing,
Data safety, content rating, target audience, app access all completed).
Create the app, upload the first AAB to *Internal testing* manually, then use
the lanes. Upload `mapping.txt` with each release (Play Console → App bundle
explorer) for readable crash stacks.

## 5. App Store Connect → App Privacy (nutrition label)

Answers match `ios/DentaCarve/PrivacyInfo.xcprivacy`. "Data used to track
you": **No** for everything. No third-party advertising, no ad SDKs, no IDFA,
so **no App Tracking Transparency prompt** is needed. Usage analytics is
first-party (`src/lib/analytics.ts` → `POST /v1/events`), **opt-in** (off
until the user allows it in the post-sign-in prompt or Account → Privacy &
data → Usage analytics) and carries ids / codes / counts only — never patient
data, names, phones or emails.

| Data type (Apple) | Collected | Linked to user | Tracking | Purpose |
| --- | --- | --- | --- | --- |
| Contact Info → Name | Yes | Yes | No | App Functionality |
| Contact Info → Email Address | Yes | Yes | No | App Functionality, Developer's Marketing (opt-in) |
| Contact Info → Phone Number | Yes | Yes | No | App Functionality |
| Health & Fitness → Health (dental scans, case notes, tooth chart) | Yes | Yes | No | App Functionality |
| Purchases → Purchase History (cases, plans, credits, invoices) | Yes | Yes | No | App Functionality |
| User Content → Photos or Videos (pictures sent to the designer) | Yes | Yes | No | App Functionality |
| User Content → Audio Data (voice notes) | Yes | Yes | No | App Functionality |
| User Content → Other User Content (chat, change requests, payment proofs) | Yes | Yes | No | App Functionality |
| Identifiers → User ID | Yes | Yes | No | App Functionality, Analytics |
| Identifiers → Device ID (push token when push is on; random analytics install id when analytics is on) | Yes | Yes | No | App Functionality, Analytics |
| Usage Data → Product Interaction (screens opened, order / payment funnel steps; opt-in) | Yes | Yes | No | Analytics |
| Diagnostics → Crash Data (in-house error reporting) | Yes | Yes | No | App Functionality |

Not collected: location, contacts, browsing/search history, financial info
(card/UPI details go to Razorpay, which is the data controller for them —
declare "Financial Info: No" unless the bank-transfer proof upload is treated
as financial info by your privacy counsel), advertising data, other usage data.

Privacy Policy URL: `https://<domain>/privacy`.

## 6. Google Play → Data safety form

- Does your app collect or share any of the required user data types? **Yes**
- Is all user data encrypted in transit? **Yes** (HTTPS only; release builds
  block cleartext — `res/xml/network_security_config.xml`).
- Do you provide a way for users to request that their data be deleted?
  **Yes** — in-app (Account → Privacy & data → Delete account) and
  `https://<domain>/delete-account`.
- Data shared with third parties: **No** (service providers acting for us —
  hosting, Razorpay payments, MSG91 SMS, Resend email — are "service
  providers", not sharing, under Play's definition).

| Category → type | Collected | Optional? | Purposes |
| --- | --- | --- | --- |
| Personal info → Name | Yes | Required | App functionality, Account management |
| Personal info → Email address | Yes | Optional (phone or email) | App functionality, Account management, Developer communications (only if marketing opt-in) |
| Personal info → Phone number | Yes | Optional (phone or email) | App functionality, Account management |
| Health and fitness → Health info (dental scans/notes) | Yes | Required for orders | App functionality |
| Financial info → Purchase history | Yes | Required for orders | App functionality |
| Personal info → User IDs | Yes | Required | App functionality, Analytics, Account management |
| Messages → Other in-app messages | Yes | Optional | App functionality |
| Photos and videos → Photos | Yes | Optional | App functionality |
| Audio files → Voice or sound recordings | Yes | Optional | App functionality |
| Files and docs | Yes | Required for orders | App functionality |
| App activity → Other user-generated content | Yes | Optional | App functionality |
| App info and performance → Crash logs | Yes | Required | Analytics (Google's word for diagnosing faults) |
| Device or other IDs → Device ID (push token; random analytics install id) | Yes | Optional | App functionality, Analytics |
| App activity → App interactions (screens, order / payment funnel steps) | Yes | Optional (opt-in toggle) | Analytics |

Ephemeral processing: No. Data collection is not used for advertising or
shared with third parties. Analytics is optional (off by default, toggle in
Account → Privacy & data) and is not used for tracking across apps.

**When Firebase Analytics (GA4) is added later** (see the header of
`src/lib/analytics.ts`): keep `$RNFirebaseAnalyticsWithoutAdIdSupport = true`
in the Podfile (no IDFA → still no ATT), keep
`analytics_auto_collection_enabled: false` in `firebase.json`, and update both
forms: Google becomes a service provider processing the same product
interaction + device id data (still "not used for tracking", "not shared").

## 7. Questionnaires

**Age rating (Apple)** — all "None"; no unrestricted web access (WebViews only
load our 3D viewer and Razorpay checkout); no gambling or contests.
Messaging and Chat: **Yes** (dentist and designer). Result: **4+**. Tick "Medical/treatment information:
None" — the app shares design files, not medical advice. Set *Made for Kids*:
No.

**Content rating (Play, IARC)** — category *Reference, News or Educational* →
or *Utility/Productivity*; answer No to violence, sexuality, language,
controlled substances, gambling, location sharing. Users can interact:
**Yes** (chat between dentist and designer); digital purchases: Yes. Expect **Everyone /
PEGI 3**.

**Target audience (Play)**: 18+ only (professional users). Not designed for children.

**Export compliance (Apple)**: `ITSAppUsesNonExemptEncryption = false` is in
`Info.plist` (only standard HTTPS/TLS via the OS) → no annual self-classification
report needed; the question will not be asked per build.

**Health apps (Play)**: Play Console → App content → Health apps declaration:
select *Medical* → "clinical/medical workflow tools for professionals". It is
not a medical device and gives no diagnosis; say so in the declaration.

**Payments / guideline 3.1** — clinics pay (Razorpay, bank transfer) for a
human-performed professional design service whose output (CAD files) is used
outside the app for manufacturing. Apple 3.1.3(e) ("goods and services
consumed outside the app") / 3.1.5 cover this; plans/credits are prepaid
service capacity, not unlockable in-app content. Founder to confirm this
position (and that nothing in the app is "digital content consumed in the app")
before the first submission; if Apple disagrees, the usual fix is to hide
plan purchase on iOS and keep it on the web.

**Play: Financial features declaration** → "My app doesn't provide financial features".
**Play: Government apps / News / COVID** → No.
**Play: Ads** → "No, my app does not contain ads".
**Play: App access** → "All or some functionality is restricted" → add the
reviewer login from §8.

## 8. Review / demo account

The API has a store-reviewer login (the earlier app `APPSTORE_TEST_PHONE`
pattern): one sample clinic account, by email or phone, that accepts a fixed
code and never sends an SMS or email.
It is a server setting, editable in the admin portal (Settings → `otp.reviewer`)
or via the API:

```http
PUT /v1/admin/settings/otp.reviewer
{ "value": { "enabled": true, "identifier": "review@dentacarve.com", "phone": "+12025550142", "code": "XXXXXX" },
  "reason": "App Store / Play review" }
```

Steps:
1. Create the "Sample Dental Clinic" with
   `apps/api/prisma/seed-store-review.ts` (cases in each state, plan credits,
   no payments; safe to run again, it resets only that clinic).
2. Enable `otp.reviewer` with a 6-digit code (setting is `sensitive`; needs
   `config.security.edit`). It stays on for our own testing and store reviews, on
   staging and live, and must only ever point at the sample clinic, never at a
   staff account. The phone is a US number reserved for fiction (555-01xx).
3. Type the email and code in App Store Connect → version page → Sign-In
   Information and in Play Console → App content → Sign in details. Never commit the code. The review notes in
   `review_information/notes.txt` walk the reviewer through cases, 3D preview,
   approval, plan & credits, invoices, data export and account deletion.

Verified locally: with `otp.reviewer` enabled for the seeded demo dentist,
`POST /v1/auth/otp/send` returns no SMS/dev code and the fixed code signs in.

## 9. Store-required features (already in the app)

- **Account deletion** (Apple 5.1.1(v), Play User Data policy): Account →
  Privacy & data → Delete account. Explains the grace period (server
  `graceDays`, 30 by default), optional reason, "I understand" + confirm,
  `POST /v1/me/deletion-request`, then signs out. Signing in during the grace
  period shows the date and *Cancel deletion request*. If the user is the last
  owner of a clinic with other members / open cases the API lists `blockers`
  (409 `LAST_OWNER`); the screen explains them and disables the button.
  The API does not require an OTP step-up for deletion today (the user is
  already OTP-authenticated); if that changes, add the step in
  `DeleteAccountScreen`.
- **Data export**: Account → Privacy & data → Download my data. Starts an
  async ZIP export (`POST /v1/me/export`), polls until READY, downloads the
  signed link and opens the share sheet; while QUEUED the row shows
  "Preparing…" and keeps polling `GET /v1/me/export`.
- **Consent**: onboarding requires Terms + Privacy (links open the pages) and
  offers an unticked marketing opt-in → `POST /v1/me/consents` with the
  versions from `GET /v1/me/consents → required` (queued and retried if
  offline). Existing users whose consent is missing or outdated
  (`needsAcceptance`) get a one-time Accept prompt after sign-in. Marketing
  can be toggled in Account → Privacy & data.
- **Usage analytics consent**: off by default. A one-time sheet after sign-in
  asks (Allow / Not now — both are stored, versioned by `CONSENT_VERSION`);
  Account → Privacy & data → Usage analytics changes it. The choice is kept on
  the device and recorded append-only via `POST /v1/me/consents`
  (kind `ANALYTICS`, retried if offline). Off clears the unsent queue.
- **Legal links**: login footer, onboarding, Account → Legal & support.
- Developer switches (Firebase status) are hidden in store builds
  built from `main`.

## 10. Store listing assets

- Name, subtitle, keywords, promo text, description, what's new: `fastlane/metadata/ios/en-US/`.
- Title, short and full description, changelog: `fastlane/metadata/android/en-US/`.
- Icons: App Store 1024 (`fastlane/metadata/app_store_icon.png`, also inside
  the asset catalog), Play 512 (`…/android/en-US/images/icon.png`), Play
  feature graphic 1024×500 (`…/images/featureGraphic.png`).
- Screenshots: iPhone 1206×2622 (App Store Connect scales them to the other
  sizes; the app is iPhone only, so no iPad set) and Android 1080×1920. They are
  framed pictures made from raw captures of the sample clinic (status bar 9:41).
  Re-capture after UI changes.
  Capture recipe (simulator Release build pointed at a local API):
  `DF_API_URL=http://localhost:4000 xcodebuild … -configuration Release -sdk iphonesimulator`
  then `xcrun simctl status_bar <udid> override --time 9:41 --batteryState charged --batteryLevel 100`
  and `xcrun simctl io <udid> screenshot <raw folder>/<screen>.png`.
  Note: a simulator build linked with `CODE_SIGNING_ALLOWED=NO` has no
  entitlements, so the Keychain refuses the session tokens (-34018) and sign-in
  shows "Couldn't verify the code". Build simulator binaries with signing
  allowed (ad-hoc, `CODE_SIGN_IDENTITY=-`); device/TestFlight builds get the
  entitlements from the provisioning profile.
  Android phone recipe (release APK against a local API, emulator):
  `DF_API_URL=http://10.0.2.2:4000 DF_ALLOW_DEBUG_SIGNING=true ./gradlew :app:assembleRelease`
  (JAVA_HOME = Android Studio's `jbr`), `adb install -r …/app-release.apk`, then
  a clean status bar with `adb shell settings put global sysui_demo_allowed 1` and
  `adb shell am broadcast -a com.android.systemui.demo -e command enter` / `clock -e hhmm 0941` /
  `battery -e level 100 -e plugged false` / `network -e mobile hide` / `notifications -e visible false`,
  and `adb exec-out screencap -p > <raw folder>/<screen>.png`.
  Play needs exactly 9:16 for phone pictures to be eligible for promotion.
  Reviewer/demo logins on a release build: `devCode` is never auto-filled
  outside `__DEV__`, so either use the `otp.reviewer` setting (then DELETE it)
  or sign in on a debug build.
  Known Android pitfall (fixed): text fields used to focus and immediately blur.
  Cause: the focus ring in `components/ui/TextField.tsx` adds `shadowColor`, and
  under Fabric a meaningful shadow turns the wrapper View into a stacking
  context; flipping that on focus re-parents the native EditText, Android
  drops focus and the IME closes. The wrapper now has `collapsable={false}`,
  so it is a real view from the first render. Keep that on any View whose
  shadow/elevation/opacity/transform toggles around a TextInput.
- Categories: Apple primary **Medical**, secondary **Business**; Play
  **Medical**. Contact email = support@.

## 11. Before every submission

- [ ] `pnpm --filter @dd/mobile typecheck && pnpm --filter @dd/mobile lint && pnpm --filter @dd/mobile test`
- [ ] `node scripts/version.js patch|minor` (marketing version) — build number is automatic
- [ ] What's new text updated in both metadata folders
- [ ] Release build smoke test on a device: login, new order + upload, 3D preview, approve/pay, download, delete-account flow
- [ ] Reviewer account enabled + data fresh; disable after approval
- [ ] After approval: set the native version gate (`PUT /v1/admin/app-versions/:platform`, `latestIsLive: true` only once the build is live in the store)
