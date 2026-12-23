# DentaCarve (working name) — monorepo

Remote dental CAD design platform: iOS + Android app first, NestJS API alongside, web portal after.
Product docs live in `docs/` (BRD, phases, tech stack); design boards in `design/`; research in
`reports/` and `research_notes/`. Code lives alongside them in this repo.

```
apps/
  api/                 NestJS 10 API (/v1), Prisma + Postgres, job queue, storage/OTP/payment seams
  mobile/              (Phase 1 — bare React Native, added next)
  web/                 (Phase 1/3 — Next.js, added next)
packages/
  config/              shared tsconfig bases (base, library, node, react-native, nextjs) + ESLint flat config
  design-tokens/       @dd/design-tokens — one source → TS, RN theme, CSS vars, Tailwind preset/theme, JSON
  shared/              @dd/shared — Zod schemas, money, phone/email, pricing engine, workflow, FDI teeth, seeds
  api-client/          @dd/api-client — typed fetch client used by mobile + web (never raw fetch)
  gateway-routes/      neutral gateway routes + Cloudflare Worker (KrakenD later)
workers/
  python/              dd_workers — preview / fitting-surface / watermark / DICOM stubs + Vercel handler
docs/ design/ reports/ research_notes/ tools/   (product material, untouched)
```

## Prerequisites

- Node 22 (`.nvmrc`), pnpm 9. If `pnpm` is missing: `corepack enable pnpm` (may need `sudo`) or
  `npm i -g pnpm@9`. Turbo and package scripts call `pnpm`, so it must be on `PATH`.
- PostgreSQL 17 locally (Homebrew). No Docker needed.
- Python 3.9+ (only for `workers/python`).

## First-time setup

```bash
pnpm install                                   # also runs `prisma generate` for apps/api
createdb dentaforge_dev
createdb dentaforge_test                        # for integration + e2e tests (setup migrates + seeds it)
cp apps/api/.env.example apps/api/.env          # then set YOUR_MAC_USER in DATABASE_URL / TEST_DATABASE_URL
pnpm db:migrate                                 # prisma migrate dev (applies migrations; never db push)
pnpm db:seed                                    # catalogue, USD + INR price books, plans, roles, modules, admin, demo clinic…
```

Local DB URL used in development: `postgresql://<your-mac-user>@localhost:5432/dentaforge_dev`
(Homebrew Postgres, trust auth, no password).

## Everyday commands

| Command                                             | What it does                                                                       |
| --------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `pnpm dev`                                          | All `dev` tasks via Turbo (packages in watch mode + API with `nest start --watch`) |
| `pnpm dev:api`                                      | API and the packages it depends on                                                 |
| `pnpm build`                                        | Build everything (packages via tsup, API via tsc)                                  |
| `pnpm typecheck` / `pnpm -r typecheck`              | Strict TypeScript across the workspace (+ `py_compile` for the worker)             |
| `pnpm lint`                                         | ESLint (flat config from `@dd/config`)                                             |
| `pnpm test` / `pnpm -r test`                        | Vitest in every package + Python smoke tests                                       |
| `pnpm format` / `pnpm format:check`                 | Prettier                                                                           |
| `pnpm db:migrate`                                   | `prisma migrate dev` in `apps/api` (create/apply migrations)                       |
| `pnpm db:seed`                                      | Idempotent seed (safe to re-run)                                                   |
| `pnpm db:studio`                                    | Prisma Studio                                                                      |
| `pnpm --filter @dd/api build`                       | Builds the API's workspace deps, then `tsc` → `apps/api/dist`                      |
| `pnpm --filter @dd/api start`                       | Run the built API (`node dist/main.js`, reads `apps/api/.env` in dev)              |
| `pnpm --filter @dd/api db:deploy`                   | `prisma migrate deploy` (CI / Neon)                                                |
| `pnpm --filter @dd/gateway-routes krakend <origin>` | Print a KrakenD config from the neutral routes                                     |
| `pnpm --filter @dd/workers-python test`             | Python smoke tests                                                                 |

## Running the API locally (port 4000)

```bash
pnpm dev:api                    # nest start --watch on http://localhost:4000 (PORT in apps/api/.env)
# or: pnpm --filter @dd/api build && pnpm --filter @dd/api start
```

- Health: `http://localhost:4000/v1/health` (DB check), `/v1/health/live` (no DB).
- OpenAPI / Swagger: `http://localhost:4000/docs` (non-production only) — every route with its
  request/response schema (generated from the `@dd/shared` zod schemas).
- **No external keys needed locally.** Blank provider keys select local stand-ins; real providers
  are switched on by env only:

| Concern  | Local (keys blank)                                                                                                                                          | Real (set in env)                               |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| OTP      | Dev channel: code printed in the API log, and returned as `devCode` in the `/v1/auth/otp/send` response when `NODE_ENV=development` + `ENABLE_DEV_OTP=true` | `MSG91_*` (India SMS), `RESEND_API_KEY` (email) |
| Storage  | Local filesystem under `apps/api/.data/uploads` (gitignored); presigned-style signed URLs served by the API (`/v1/storage/local/...`)                       | `R2_*` (or `STORAGE_DRIVER=r2`)                 |
| Push     | Log-only                                                                                                                                                    | `FIREBASE_SERVICE_ACCOUNT_JSON`                 |
| Email    | Log-only                                                                                                                                                    | `RESEND_API_KEY`                                |
| Payments | "Test payment" provider: `POST /v1/payments/:id/confirm` marks it paid                                                                                      | `RAZORPAY_*` (or `PAYMENT_PROVIDER`)            |

### Demo logins (seeded, development only)

| Who                                                                                                | Sign in with                                                 | Notes                                                                                                                                                                                                                          |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Demo dentist (owner of "Demo Dental Clinic", India / INR)                                          | `+919876543210` (SMS) or `dr.demo@dentaforge.local` (email)  | One demo case per workflow status (`DEMO-DRAFT`, `DEMO-PREVIEW-READY`, `DEMO-AWAITING-PAYMENT`, …)                                                                                                                             |
| Pay-per-case dentist (owner of "Pay-per-case Dental Studio", India / INR, **no plan, no credits**) | `+919876500001` (SMS) or `dr.paygo@dentaforge.local` (email) | `PAYGO-PREVIEW-READY` (approve → pay by card/UPI; the Test provider locally), `PAYGO-AWAITING-PAYMENT` (card/UPI), `PAYGO-AWAITING-PAYMENT-BANK` (bank transfer + UTR), `PAYGO-PAYMENT-VERIFICATION` (transfer being verified) |
| Demo designer (platform)                                                                           | `designer@dentaforge.local`                                  | Assigned to the demo cases                                                                                                                                                                                                     |
| Super admin                                                                                        | `SEED_ADMIN_EMAIL` (default `admin@dentaforge.local`)        | Config centre, audit log                                                                                                                                                                                                       |

Get the code: `POST /v1/auth/otp/send {"identifier":"+919876543210","purpose":"LOGIN"}` → the response
contains `devCode` (and the API log prints it). Then `POST /v1/auth/otp/verify {challengeId, code}`.
On a physical phone set `PUBLIC_API_URL=http://<your-mac-LAN-IP>:4000` so upload/download links work.

**Reset the demo data** once the demo cases have been approved / paid:

```bash
pnpm --filter @dd/api db:seed:demo-reset      # = SEED_DEMO_RESET=true pnpm db:seed
```

This deletes both demo clinics' cases, orders, payments, invoices, credit ledger, subscriptions and
notifications (plus their local files under `.data/uploads/org/<orgId>/case`), then re-seeds them: one
`DEMO-*` case per workflow status (a fresh `DEMO-PREVIEW-READY` and `DEMO-AWAITING-PAYMENT`), the Clinic
Starter subscription + credits, the pending bank transfer, the sample invoice and the inbox, and the
`PAYGO-*` cases. Users, organisations, memberships, staff, catalogue, audit logs and PHI-access logs (append-only by DB trigger) are kept. Any other
cases created in those two clinics (e.g. by the smoke test) are deleted too. Refuses to run with
`NODE_ENV=production`.

INR prices are a **placeholder** (USD card × 85, rounded to ₹10) until the founder sets real ones.

## Mobile app (`apps/mobile`)

Bare React Native 0.85 + Expo SDK 56 modules (no Expo-managed workflow, no EAS), modelled on the earlier app.
Needs Xcode 26 + CocoaPods for iOS, and JDK 17 + the Android SDK for Android.

| Command                                                | What it does                                                                                                                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm mobile:ios`                                      | Build, install and launch on the iOS simulator (`IOS_SIMULATOR="iPhone 17 Pro"` by default) and start Metro                                                               |
| `pnpm mobile:android`                                  | Same for Android (emulator or device). Sets `JAVA_HOME` to Homebrew JDK 17 and `ANDROID_HOME` to `~/Library/Android/sdk` unless you've set `JAVA17_HOME` / `ANDROID_HOME` |
| `pnpm mobile:start`                                    | Metro only (port 8081), for an app that's already installed                                                                                                               |
| `pnpm --filter @dd/mobile start:mock`                  | Metro with demo mode on by default (no API needed)                                                                                                                        |
| `pnpm --filter @dd/mobile pods`                        | `pod install` (needed after adding a native dependency)                                                                                                                   |
| `pnpm --filter @dd/mobile android:apk`                 | `./gradlew assembleDebug` → `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk`                                                                               |
| `pnpm --filter @dd/mobile test` / `typecheck` / `lint` | Jest unit tests, `tsc`, ESLint                                                                                                                                            |

- **API base URL:** `http://localhost:4000` on iOS and `http://10.0.2.2:4000` on the Android emulator in dev builds (the `/v1` is added by `@dd/api-client`). Override at bundle time with `EXPO_PUBLIC_API_URL=…` (or `DF_API_URL`), or at runtime in **Account → Demo mode** off + the API URL.
- **Demo mode** (no API): `EXPO_PUBLIC_MOCK=1` / `DF_MOCK=1`, or toggle it in **Account**. Any phone or email works; the code is auto-filled in dev (`246810`). Sample cases include one ready to approve (DF-24817), and new orders move to "preview ready" after about 40 seconds.
- **Push:** a no-op until Firebase config files exist — see `apps/mobile/docs/PUSH.md`.
- **Screenshots** (iOS simulator, real API): `apps/mobile/docs/screens/` (login, OTP, cases, case detail, 3D preview, alerts, account, new order).
- **Real API demo login:** `+91 98765 43210` or `dr.demo@dentaforge.local`; in dev the API returns the code and the app fills it in. `DEMO-PREVIEW-READY` opens a real STL in the 3D viewer.
- **Slow CocoaPods downloads:** if `pod install` stalls on Maven Central, reuse cached tarballs: `RCT_USE_LOCAL_RN_DEP=<reactnative-dependencies-*.tar.gz> HERMES_ENGINE_TARBALL_PATH=<hermes-ios-*.tar.gz> RCT_USE_PREBUILT_RNCORE=0 pod install` (React Native core is then built from source).
- **Releases:** fastlane lanes in `apps/mobile/fastlane/Fastfile` (`ios beta|release`, `android beta|release`). Credentials come from environment variables and are never stored in the repo.

## How the packages are consumed (read before adding apps/mobile or apps/web)

Every `@dd/*` library publishes **built** output (`dist`, CJS + ESM + `.d.ts`) and also exposes its
**TypeScript source** under two export conditions:

- `@dd/source` — used by `tsc` typechecking (`customConditions` in the shared tsconfig bases), Vitest,
  `tsx` (seed: `tsx --conditions=@dd/source`) and Next.js. Typecheck never needs a prior build.
- `react-native` — Metro picks the source directly (fast refresh across packages).

Adding **apps/mobile** (bare RN + Expo modules):

- `tsconfig.json`: `{ "extends": "@dd/config/tsconfig/react-native.json" }`.
- `metro.config.js`: `watchFolders: [workspaceRoot]`, `resolver.nodeModulesPaths: [app/node_modules, root/node_modules]`,
  `resolver.unstable_enablePackageExports = true`, `resolver.unstable_conditionNames = ['react-native', 'require', 'default']`.
  RN usually needs hoisting: add `node-linker=hoisted` (or targeted `public-hoist-pattern`) to `.npmrc`.
- Theme: `import { nativeTheme } from '@dd/design-tokens/native'` (fonts: Space Grotesk + Inter, names in `nativeTheme.font`).
- API: `createApiClient({ baseUrl, getAccessToken, refresh, onUnauthorized })` from `@dd/api-client`.

Adding **apps/web** (Next.js + Tailwind):

- `tsconfig.json`: `{ "extends": "@dd/config/tsconfig/nextjs.json" }`.
- `next.config`: `transpilePackages: ['@dd/shared', '@dd/api-client', '@dd/design-tokens']`.
- Tailwind v4: `@import '@dd/design-tokens/theme.css';` in global CSS. Tailwind v3: `presets: [require('@dd/design-tokens/tailwind')]`.
- Plain CSS variables: `@dd/design-tokens/tokens.css` (`--df-color-primary`, …). Reports/PDF/email: `@dd/design-tokens/tokens.json`.

Each new package: add `eslint.config.mjs` (`export { default } from '@dd/config/eslint'`) and
`build`, `typecheck`, `lint`, `test` scripts so Turbo picks it up.

## Rules that the code enforces

- **Money** = integer minor units + ISO currency (`@dd/shared` `money`, `formatMoney`, `parseMajor`).
  Credits = integer centi-credits (2.5 credits = 250). Percentages = basis points.
- **Configurable things are data**, not enums: case types, statuses (workflow JSON), tiers, plans,
  roles/permissions, reason codes, org types. Code holds defaults (`@dd/shared` seed + settings
  registry); the DB holds overrides.
- **Migrations only** (`prisma migrate dev` / `deploy`), never `db push` — the verified-identifier
  partial unique indexes live in a hand-written SQL migration and `db push` would drop them.
- **Sessions only after the server verifies an OTP itself**.
- **Neon cost**: no always-on pollers. The job queue is drained by the hourly cron (:30), exact-time
  triggers (QStash) or in-request `runOnce`. Uptime monitors should hit `/v1/health/live`.

## Accounts / keys needed from the founder (not required for local dev)

MSG91 (auth key + DLT OTP template), Resend (API key + verified sending domain), Cloudflare (R2
bucket + access keys, Worker + DNS for `api.<domain>`), Razorpay (key id/secret + webhook secret,
international payments activation), Neon (production DATABASE_URL), Vercel (Pro for commercial use).
Put them in `apps/api/.env` locally or the host's secret store — never in git.
