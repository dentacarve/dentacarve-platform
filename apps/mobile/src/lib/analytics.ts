import { AppState, type AppStateStatus, Platform } from 'react-native';
import { getApps } from '@react-native-firebase/app';
import {
  type AnalyticsEventName,
  type AnalyticsEventProps,
  CONSENT_RECORD_KINDS,
  CONSENT_VERSION,
  type KeyValueStore,
  type StoredConsent,
} from '@dd/shared';
import { api } from './api';
import { appVersionHeader } from './appInfo';
import { devSettings } from './devSettings';
import { mmkv, tokenStorage } from './storage';
import {
  type ConsentChoice,
  createAnalytics,
  type FirebaseAnalyticsLike,
  loadFirebaseAnalytics,
  transportStatusOf,
  withTimeout,
} from './analyticsCore';

/**
 * App analytics — first-party events (POST /v1/events) + optional GA4 through
 * Firebase Analytics. Logic lives in ./analyticsCore (unit-tested); this file
 * wires it to MMKV, the API client, AppState and Firebase.
 *
 * Consent: OFF by default (DPDP / GDPR). Nothing is queued, sent or logged to
 * Firebase until the user opts in — once via the prompt after sign-in
 * (components/AnalyticsConsentPrompt) or any time in Account → Privacy & data.
 * The choice lives on the device (MMKV, versioned by CONSENT_VERSION) and is
 * recorded append-only via POST /v1/me/consents (kind ANALYTICS) when signed in.
 *
 * Lifecycle (the earlier app apps/mobile/src/lib/analytics.ts):
 *  - MMKV-backed queue: survives app kills and offline stretches (cap 500);
 *  - flush on background, flush on foreground (an idle > 30 min session ends
 *    first, so the next batch opens a new server session), every 30 s while
 *    in the foreground, and when 20 events are queued;
 *  - flush after sign-in; flush then rotate the ids on sign-out.
 *
 * ── Enabling Firebase Analytics later ──────────────────────────────────────
 * The adapter is dormant today: @react-native-firebase/analytics is NOT
 * installed and there is no Firebase config. Until then events only go to
 * /v1/events (and are console-logged in __DEV__). To turn GA4 on:
 *  1. Put GoogleService-Info.plist / google-services.json in place (docs/PUSH.md).
 *  2. `pnpm --filter @dd/mobile add @react-native-firebase/analytics@<same major as /app>`.
 *  3. ios/Podfile: add `$RNFirebaseAnalyticsWithoutAdIdSupport = true` above the
 *     target (no IDFA → no App Tracking Transparency prompt), then `pnpm mobile:pods`.
 *  4. firebase.json already sets analytics_auto_collection_enabled=false, so
 *     Firebase collects nothing until setAnalyticsCollectionEnabled(true) runs
 *     after consent (applyFirebaseCollection below).
 *  5. Ship a new native build. Older binaries keep working (lazy require).
 * GA fires only from release builds (`!__DEV__`, the earlier app gate); dev builds log.
 * Update docs/STORE-SUBMISSION.md if Google becomes a data processor.
 */

const FLUSH_INTERVAL_MS = 30_000;

const mmkvStore: KeyValueStore = {
  get: (k) => mmkv.getString(k) ?? null,
  set: (k, v) => mmkv.set(k, v),
  remove: (k) => mmkv.delete(k),
};

function firebaseConfigured(): boolean {
  try {
    return getApps().length > 0;
  } catch {
    return false;
  }
}

let fbResolved = false;
let fb: FirebaseAnalyticsLike | null = null;
function firebase(): FirebaseAnalyticsLike | null {
  if (fbResolved) return fb;
  fbResolved = true;
  fb = firebaseConfigured() ? loadFirebaseAnalytics() : null;
  return fb;
}

function locale(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale.slice(0, 20);
  } catch {
    return undefined;
  }
}

const core = createAnalytics({
  store: mmkvStore,
  platform: Platform.OS === 'ios' ? 'ios' : 'android',
  async send(body) {
    // Demo mode has no ingest endpoint: accept and forget.
    if (devSettings.isMock()) return { status: 202, sessionId: null };
    try {
      const r = await api().events.ingest(body);
      return { status: 202, sessionId: r.sessionId };
    } catch (e) {
      return transportStatusOf(e);
    }
  },
  sessionMeta: () => ({
    appVersion: appVersionHeader(),
    ua: { os: Platform.OS === 'ios' ? 'iOS' : 'Android', device: 'mobile' },
    locale: locale(),
  }),
  firebase,
  firebaseAllowed: () => !__DEV__,
  log: __DEV__ ? (m, d) => console.info(m, d ?? '') : undefined,
  async recordConsent(c: StoredConsent) {
    await api().me.consents({
      consents: [
        { kind: CONSENT_RECORD_KINDS.analytics, version: CONSENT_VERSION, granted: c.analytics },
      ],
      source: Platform.OS === 'ios' ? 'ios' : 'android',
    });
  },
  isSignedIn: () => !!tokenStorage.peek() && !devSettings.isMock(),
});

let started = false;
let timer: ReturnType<typeof setInterval> | null = null;

function startTimer() {
  if (timer) clearInterval(timer);
  timer = setInterval(() => void core.flush(), FLUSH_INTERVAL_MS);
}
function stopTimer() {
  if (timer) clearInterval(timer);
  timer = null;
}

/** Call once at app start (App.tsx). Idempotent. */
export function initAnalytics(): void {
  if (started) return;
  started = true;
  core.applyFirebaseCollection();
  AppState.addEventListener('change', (next: AppStateStatus) => {
    if (next === 'active') {
      startTimer();
      void core.onForeground();
    } else if (next === 'background') {
      stopTimer();
      void core.onBackground();
    }
  });
  startTimer();
  void core.onForeground();
}

/** Typed first-party event (catalogue names only; ids / codes / numbers as props). */
export function track<N extends AnalyticsEventName>(name: N, props?: AnalyticsEventProps<N>): void {
  try {
    core.track(name, props);
  } catch {
    /* analytics must never break a flow */
  }
}

/** payment_started from a created payment (id, provider code, amount — nothing else). */
export function trackPaymentStarted(
  p: { id: string; provider: string; amountMinor: number; currency: string },
  purpose: 'CASES' | 'SUBSCRIPTION' | 'CREDITS_TOPUP',
): void {
  track('payment_started', {
    payment_id: p.id,
    provider: p.provider,
    purpose,
    value_minor: p.amountMinor,
    currency: p.currency,
  });
}

/** Screen view: route name only (never params — they carry case ids). */
export function trackScreen(routeName: string | undefined): void {
  try {
    core.trackScreen(routeName);
  } catch {
    /* ignore */
  }
}

/** Server-only conversion mirrored to Firebase/GA4 only (no-op until Firebase exists). */
export function trackConversion<N extends AnalyticsEventName>(
  name: N,
  props?: AnalyticsEventProps<N>,
): void {
  try {
    core.trackConversion(name, props);
  } catch {
    /* ignore */
  }
}

/** For POST /v1/auth/otp/verify `analytics` (sign-up attribution). Undefined without consent. */
export function analyticsIds(): { anonymousId: string; sessionId?: string } | undefined {
  try {
    return core.ids();
  } catch {
    return undefined;
  }
}

/** Send the queue now; with `waitMs`, stop waiting after that long (the send carries on). */
export function flushAnalytics(waitMs?: number): Promise<void> {
  const p = core.flush();
  return waitMs ? withTimeout(p, waitMs) : p;
}

/** After sign-in: deliver queued events and any consent record made while offline. */
export function analyticsAfterSignIn(): void {
  void core.flush();
  void core.syncConsentRecord();
}

/** Sign-out: flush for the outgoing user, then rotate session + visitor id. */
export function rotateAnalytics(): Promise<void> {
  return core.rotate().catch(() => undefined);
}

export function getAnalyticsConsent(): StoredConsent | null {
  return core.getConsent();
}
export function hasAnalyticsChoice(): boolean {
  return core.hasChoice();
}
export function setAnalyticsConsent(choice: ConsentChoice): StoredConsent {
  return core.setConsent(choice);
}
export function subscribeAnalyticsConsent(fn: (c: StoredConsent | null) => void): () => void {
  return core.subscribeConsent(fn);
}
