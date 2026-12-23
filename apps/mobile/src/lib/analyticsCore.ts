import {
  type AnalyticsEventName,
  type AnalyticsEventProps,
  eventDefinition,
  EventQueue,
  type IngestEventsRequest,
  isAnalyticsEventName,
  type KeyValueStore,
  makeConsent,
  readConsent,
  redactPath,
  sanitizeEventProperties,
  type SessionMeta,
  type StoredConsent,
  type TransportResult,
} from '@dd/shared';

/**
 * Platform-free core of the app's analytics (src/lib/analytics.ts wires it to
 * MMKV, the API client, AppState and Firebase). No React Native imports, so
 * __tests__/analytics.test.ts runs it in node with an in-memory store.
 *
 * Reused from the earlier app apps/mobile/src/lib/analytics.ts:
 *  - one dispatcher, two sinks: first-party queue (/v1/events) + GA4 via
 *    Firebase Analytics, same event names as the web;
 *  - OTA-safe lazy `require('@react-native-firebase/analytics')` in try/catch;
 *  - GA4 params sanitised (strings ≤ 100 chars, finite numbers);
 *  - page_view → Firebase logScreenView (apps have screens, not pages).
 * Changed from the earlier app:
 *  - nothing is tracked, queued or sent to Firebase until the user opts in
 *    (DPDP / GDPR). the earlier app tracked everyone and only gated GA on the build;
 *  - properties are whitelisted by the shared catalogue (the earlier app snapshotted name
 *    + phone into every event); screens are route names, never params;
 *  - server-only conversions are never posted to /v1/events (the API emits
 *    them); trackConversion() mirrors them to Firebase only.
 */

/** The slice of @react-native-firebase/analytics this module uses. */
export interface FirebaseAnalyticsLike {
  logEvent(name: string, params?: Record<string, string | number>): Promise<void>;
  logScreenView(p: { screen_name: string; screen_class: string }): Promise<void>;
  setAnalyticsCollectionEnabled(enabled: boolean): Promise<void>;
}

/**
 * Resolve Firebase Analytics lazily. OTA-SAFETY (the earlier app rule): this JS can ship
 * over the air to a binary without the native module — then `require` throws
 * (Metro treats a require inside try as an optional dependency, so the bundle
 * still builds while the package is not installed) and GA stays off. Do NOT
 * turn this into a top-level import.
 */
export function loadFirebaseAnalytics(): FirebaseAnalyticsLike | null {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-firebase/analytics') as Record<string, unknown>;
    // Modular API (RNFB ≥ 22 recommends it): getAnalytics() + free functions.
    if (typeof mod.getAnalytics === 'function') {
      const fns = mod as unknown as {
        getAnalytics: () => unknown;
        logEvent: (a: unknown, n: string, p?: Record<string, unknown>) => Promise<void>;
        logScreenView: (a: unknown, p: Record<string, string>) => Promise<void>;
        setAnalyticsCollectionEnabled: (a: unknown, e: boolean) => Promise<void>;
      };
      const a = fns.getAnalytics();
      return {
        logEvent: (n, p) => fns.logEvent(a, n, p),
        logScreenView: (p) => fns.logScreenView(a, p),
        setAnalyticsCollectionEnabled: (e) => fns.setAnalyticsCollectionEnabled(a, e),
      };
    }
    // Namespaced API (the earlier app): default export is analytics().
    const factory = mod.default as (() => FirebaseAnalyticsLike) | undefined;
    return typeof factory === 'function' ? factory() : null;
  } catch {
    return null;
  }
}

/** GA4 param values: strings ≤ 100 chars or finite numbers (the earlier app sanitizeGaParams). */
export function sanitizeGaParams(
  properties?: Record<string, unknown> | null,
): Record<string, string | number> | undefined {
  if (!properties) return undefined;
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (value === undefined || value === null) continue;
    if (typeof value === 'number') {
      if (Number.isFinite(value)) out[key.slice(0, 40)] = value;
    } else if (typeof value === 'boolean') out[key.slice(0, 40)] = String(value);
    else if (typeof value === 'string') out[key.slice(0, 40)] = value.slice(0, 100);
  }
  return out;
}

/** GA4 event name from the catalogue (GA4 recommended names where they exist). */
export function ga4EventName(name: AnalyticsEventName): string {
  return eventDefinition(name).ga4Name ?? name;
}

/** page_view props for a screen: the route NAME only, never its params. */
export function screenViewProps(routeName: string): { screen: string; path: string } {
  const screen = routeName.replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, 64) || 'unknown';
  return { screen, path: redactPath(`/${screen}`) };
}

/** Map an api-client failure to the queue's transport result (0 = network). */
export function transportStatusOf(err: unknown): TransportResult {
  const status = (err as { status?: unknown } | null)?.status;
  return { status: typeof status === 'number' && status > 0 ? status : 0 };
}

/** Resolve when `p` settles or after `ms`, whichever comes first. Never rejects. */
export function withTimeout(p: Promise<unknown>, ms: number): Promise<void> {
  return new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    p.then(
      () => {
        clearTimeout(t);
        resolve();
      },
      () => {
        clearTimeout(t);
        resolve();
      },
    );
  });
}

export interface AnalyticsDeps {
  store: KeyValueStore;
  platform: 'ios' | 'android';
  send: (body: IngestEventsRequest) => Promise<TransportResult>;
  sessionMeta?: () => SessionMeta | undefined;
  /** Memoised Firebase resolver (null when the module or the native config is missing). */
  firebase: () => FirebaseAnalyticsLike | null;
  /** Build gate for GA (the earlier app: release builds only, so dev traffic never pollutes the property). */
  firebaseAllowed: () => boolean;
  /** Dev logger used instead of Firebase when it is off (pass undefined in release). */
  log?: (message: string, data?: Record<string, unknown>) => void;
  /** Append-only consent record (POST /v1/me/consents). Retried while it fails. */
  recordConsent?: (c: StoredConsent) => Promise<void>;
  isSignedIn?: () => boolean;
  now?: () => number;
  newId?: () => string;
  prefix?: string;
  maxQueue?: number;
  idleMs?: number;
}

export type ConsentChoice = { analytics: boolean; marketing?: boolean };

export function createAnalytics(deps: AnalyticsDeps) {
  const prefix = deps.prefix ?? 'analytics.';
  const CONSENT_KEY = `${prefix}consent`;
  const PENDING_KEY = `${prefix}consent_pending`;
  const listeners = new Set<(c: StoredConsent | null) => void>();
  let lastScreen: string | null = null;
  let currentPath: string | undefined;

  const safeGet = (k: string) => {
    try {
      return deps.store.get(k);
    } catch {
      return null;
    }
  };
  const safeSet = (k: string, v: string) => {
    try {
      deps.store.set(k, v);
    } catch {
      /* storage unavailable */
    }
  };
  const safeRemove = (k: string) => {
    try {
      deps.store.remove(k);
    } catch {
      /* ignore */
    }
  };

  function getConsent(): StoredConsent | null {
    return readConsent(safeGet(CONSENT_KEY));
  }
  const analyticsOn = () => !!getConsent()?.analytics;

  /** Firebase only with consent AND the build gate AND the module + native config present. */
  function ga(): FirebaseAnalyticsLike | null {
    if (!analyticsOn() || !deps.firebaseAllowed()) return null;
    return deps.firebase();
  }

  function mirror(name: AnalyticsEventName, props: Record<string, string | number | boolean>) {
    const fb = ga();
    if (!fb) {
      deps.log?.(`[analytics] ${name}`, props);
      return;
    }
    try {
      if (name === 'page_view') {
        const screen = typeof props.screen === 'string' ? props.screen : 'unknown';
        void fb
          .logScreenView({ screen_name: screen.slice(0, 100), screen_class: screen.slice(0, 100) })
          .catch(() => undefined);
      } else {
        void fb.logEvent(ga4EventName(name), sanitizeGaParams(props)).catch(() => undefined);
      }
    } catch {
      // RNFB validates names synchronously — never let GA take the first-party pipe down.
    }
  }

  const queue = new EventQueue({
    store: deps.store,
    platform: deps.platform,
    send: deps.send,
    consent: () => {
      const c = getConsent();
      return c ? { analytics: c.analytics, marketing: c.marketing } : null;
    },
    sessionMeta: deps.sessionMeta,
    prefix,
    // EventQueue spreads options over its defaults: pass only defined overrides.
    ...(deps.maxQueue !== undefined ? { maxQueue: deps.maxQueue } : {}),
    ...(deps.idleMs !== undefined ? { idleMs: deps.idleMs } : {}),
    ...(deps.now ? { now: deps.now } : {}),
    ...(deps.newId ? { newId: deps.newId } : {}),
    onTrack: mirror,
  });

  /** Keep Firebase's own collection (first_open, session_start…) in line with consent. */
  function applyFirebaseCollection() {
    try {
      const fb = deps.firebase();
      if (fb)
        void fb
          .setAnalyticsCollectionEnabled(analyticsOn() && deps.firebaseAllowed())
          .catch(() => undefined);
    } catch {
      /* ignore */
    }
  }

  async function syncConsentRecord(): Promise<boolean> {
    if (safeGet(PENDING_KEY) !== '1') return true;
    const c = getConsent();
    if (!c || !deps.recordConsent || !(deps.isSignedIn?.() ?? false)) return false;
    try {
      await deps.recordConsent(c);
      safeRemove(PENDING_KEY);
      return true;
    } catch {
      return false;
    }
  }

  return {
    queue,
    getConsent,
    /** Stored device choice; null = never asked (or asked under an older CONSENT_VERSION). */
    hasChoice: () => getConsent() !== null,
    setConsent(choice: ConsentChoice): StoredConsent {
      const prev = getConsent();
      const next = makeConsent(
        {
          analytics: choice.analytics,
          marketing: choice.marketing ?? prev?.marketing ?? false,
        },
        new Date(deps.now?.() ?? Date.now()),
      );
      safeSet(CONSENT_KEY, JSON.stringify(next));
      if (!next.analytics) {
        queue.clear();
        lastScreen = null;
      }
      applyFirebaseCollection();
      if (prev?.analytics !== next.analytics || prev?.marketing !== next.marketing)
        safeSet(PENDING_KEY, '1');
      void syncConsentRecord();
      listeners.forEach((fn) => fn(next));
      return next;
    },
    subscribeConsent(fn: (c: StoredConsent | null) => void): () => void {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    syncConsentRecord,
    applyFirebaseCollection,

    /** First-party event (+ Firebase mirror). False when dropped (no consent / server-only / unknown). */
    track<N extends AnalyticsEventName>(name: N, props?: AnalyticsEventProps<N>): boolean {
      return queue.track(name, props, currentPath);
    },

    /** Screen view from navigation. Deduped: the same route twice in a row counts once. */
    trackScreen(routeName: string | undefined | null): boolean {
      if (!routeName || routeName === lastScreen) return false;
      const p = screenViewProps(routeName);
      if (!queue.track('page_view', p, p.path)) return false;
      lastScreen = routeName;
      currentPath = p.path;
      return true;
    },

    /**
     * Server-only conversion mirrored to Firebase/GA4 (never to /v1/events —
     * the API already recorded it from the real business code path).
     */
    trackConversion<N extends AnalyticsEventName>(
      name: N,
      props?: AnalyticsEventProps<N>,
    ): boolean {
      if (!isAnalyticsEventName(name) || !analyticsOn()) return false;
      mirror(name, sanitizeEventProperties(name, props as Record<string, unknown>).properties);
      return true;
    },

    /** Ids for OTP verify (sign-up attribution). Undefined without analytics consent. */
    ids(): { anonymousId: string; sessionId?: string } | undefined {
      if (!analyticsOn()) return undefined;
      const sessionId = queue.sessionId();
      return { anonymousId: queue.anonymousId(), ...(sessionId ? { sessionId } : {}) };
    },

    flush: () => queue.flush(),

    /**
     * Sign-out: send what the outgoing user did (waiting at most `waitMs`, so
     * an offline sign-out never hangs), then forget session + visitor id.
     */
    async rotate(waitMs = 3_000): Promise<void> {
      const pending = queue.flush();
      await withTimeout(pending, waitMs);
      queue.rotate();
      lastScreen = null;
      currentPath = undefined;
      // A batch still in flight stores the outgoing server session when it lands: drop it again.
      void pending.then(() => queue.endSession());
    },

    /** App came to the foreground: end an idle (>30 min) session, then flush. */
    onForeground(): Promise<void> {
      queue.sessionId();
      void syncConsentRecord();
      return queue.flush();
    },

    onBackground: () => queue.flush(),
  };
}

export type MobileAnalytics = ReturnType<typeof createAnalytics>;
