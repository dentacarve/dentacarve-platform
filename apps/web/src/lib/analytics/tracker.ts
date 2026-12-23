/**
 * Web tracker: first-party events (POST /api/events → API /v1/events) plus the
 * consent-gated vendor forward.
 *
 * Built on the shared EventQueue (the earlier app lib/analytics-session.ts ported to
 * @dd/shared): localStorage store, fetch(keepalive) transport, sendBeacon on
 * page-hide, 10 s flush timer, 20-event batches. Without analytics consent
 * nothing is queued or stored; without marketing consent no click id is kept.
 *
 *   track('cta_click', { cta: 'hero_start' })      // first-party + consented vendors
 *   trackConversion('order_submitted', {...})      // server-only events: vendors only
 */
import {
  type AnalyticsEventName,
  type AnalyticsEventProps,
  ANALYTICS_EVENTS,
  type EventDefinition,
  EventQueue,
  type IngestEventsRequest,
  isAnalyticsEventName,
  isDirectTouch,
  type KeyValueStore,
  memoryStore,
  parseTouch,
  redactPath,
  type SessionMeta,
  sanitizeEventProperties,
  stripClickIds,
  type Touch,
  type TransportResult,
  uaBuckets,
} from '@dd/shared';
import { ANALYTICS_CONFIG, EVENTS_ENDPOINT, FLUSH_BATCH_SIZE, FLUSH_INTERVAL_MS } from './config';
import { consentFlags, getConsent } from './consent-store';
import { forwardToVendors, type Props } from './vendors';

const PREFIX = 'df_a_';
const KEYS = {
  firstTouch: `${PREFIX}first_touch`,
  lastTouch: `${PREFIX}last_touch`,
  conversions: `${PREFIX}conv`,
};

// ── storage ──

export function localStore(): KeyValueStore {
  try {
    const ls = window.localStorage;
    const probe = `${PREFIX}probe`;
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return {
      get: (k) => ls.getItem(k),
      set: (k, v) => ls.setItem(k, v),
      remove: (k) => ls.removeItem(k),
    };
  } catch {
    return memoryStore();
  }
}

// ── transports ──

export function fetchTransport(
  fetchImpl: typeof fetch = (...a) => fetch(...a),
): (body: IngestEventsRequest) => Promise<TransportResult> {
  return async (body) => {
    const json = JSON.stringify(body);
    try {
      const res = await fetchImpl(EVENTS_ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: json,
        credentials: 'same-origin',
        // keepalive bodies are capped at 64 KB by browsers.
        keepalive: json.length < 60_000,
      });
      let sessionId: string | null = null;
      if (res.ok) {
        const data = (await res.json().catch(() => null)) as { sessionId?: string | null } | null;
        sessionId = data?.sessionId ?? null;
      }
      return { status: res.status, sessionId };
    } catch {
      return { status: 0 };
    }
  };
}

export function beaconTransport(
  nav: Pick<Navigator, 'sendBeacon'> | undefined,
): ((body: IngestEventsRequest) => boolean) | undefined {
  if (!nav?.sendBeacon) return undefined;
  return (body) => {
    try {
      return nav.sendBeacon(
        EVENTS_ENDPOINT,
        new Blob([JSON.stringify(body)], { type: 'application/json' }),
      );
    } catch {
      return false;
    }
  };
}

// ── attribution (first / last non-direct touch) ──

function readTouch(store: KeyValueStore, key: string): Touch | undefined {
  try {
    const raw = store.get(key);
    return raw ? (JSON.parse(raw) as Touch) : undefined;
  } catch {
    return undefined;
  }
}

const sameCampaign = (a: Touch | undefined, b: Touch) =>
  !!a &&
  a.source === b.source &&
  a.medium === b.medium &&
  a.campaign === b.campaign &&
  a.content === b.content &&
  a.term === b.term;

export interface Landing {
  href: string;
  referrer: string;
  host: string;
}

/**
 * Record this page load's touch. Non-direct: first-touch set once, last-touch
 * replaced; a DIFFERENT campaign landing ends the current session (GA rule).
 * Only called with analytics consent (it writes to storage).
 */
export function applyLanding(
  q: Pick<EventQueue, 'endSession'>,
  store: KeyValueStore,
  landing: Landing,
  marketingConsent: boolean,
  now = new Date(),
): Touch {
  const touch = parseTouch(landing.href, landing.referrer, {
    ownHost: landing.host,
    marketingConsent,
    at: now,
  });
  if (!isDirectTouch(touch)) {
    if (!readTouch(store, KEYS.firstTouch)) store.set(KEYS.firstTouch, JSON.stringify(touch));
    const last = readTouch(store, KEYS.lastTouch);
    if (last && !sameCampaign(last, touch)) q.endSession();
    store.set(KEYS.lastTouch, JSON.stringify(touch));
  }
  return touch;
}

export function buildSessionMeta(
  store: KeyValueStore,
  touch: Touch | undefined,
  marketingConsent: boolean,
  ua: string | undefined,
  locale: string | undefined,
): SessionMeta {
  const clean = (t: Touch | undefined) => (t && !marketingConsent ? stripClickIds(t) : t);
  const meta: SessionMeta = {
    touch: clean(touch),
    firstTouch: clean(readTouch(store, KEYS.firstTouch)),
    lastTouch: clean(readTouch(store, KEYS.lastTouch)),
    ua: uaBuckets(ua),
    locale: locale?.slice(0, 20),
  };
  for (const k of Object.keys(meta) as (keyof SessionMeta)[])
    if (meta[k] === undefined) delete meta[k];
  return meta;
}

// ── the singleton ──

interface Tracker {
  queue: EventQueue;
  store: KeyValueStore;
  touch?: Touch;
  landing: Landing;
  attributed: boolean;
}

let tracker: Tracker | null = null;
let started = false;

/** Headless / automated browsers are not counted (the API drops bot UAs too). */
export function isAutomatedClient(nav: Pick<Navigator, 'webdriver' | 'userAgent'> | undefined) {
  if (!nav) return true;
  return nav.webdriver === true;
}

function devLog(kind: string, name: string, props: Props) {
  if (ANALYTICS_CONFIG.dev) console.info(`[analytics] ${kind}`, name, props);
}

function get(): Tracker | null {
  if (typeof window === 'undefined') return null;
  if (isAutomatedClient(window.navigator)) return null;
  if (tracker) return tracker;
  const store = localStore();
  const landing: Landing = {
    href: window.location.href,
    referrer: document.referrer,
    host: window.location.hostname,
  };
  const t: Tracker = {
    store,
    landing,
    attributed: false,
    queue: new EventQueue({
      store,
      platform: 'web',
      prefix: PREFIX,
      batchSize: FLUSH_BATCH_SIZE,
      send: fetchTransport(),
      beacon: beaconTransport(window.navigator),
      consent: consentFlags,
      sessionMeta: () =>
        buildSessionMeta(
          store,
          t.touch,
          !!getConsent()?.marketing,
          window.navigator.userAgent,
          window.navigator.language,
        ),
      onTrack: (name, props) => devLog('event', name, props),
    }),
  };
  tracker = t;
  return t;
}

/** Called whenever consent may have changed: attribute the landing once, or wipe on withdrawal. */
export function syncTrackerConsent(): void {
  const t = get();
  if (!t) return;
  const c = getConsent();
  if (!c?.analytics) {
    // No / withdrawn consent: nothing stays on the device (queue, ids, touches).
    t.queue.clear();
    t.queue.rotate();
    t.store.remove(KEYS.firstTouch);
    t.store.remove(KEYS.lastTouch);
    t.store.remove(`${PREFIX}seen`);
    t.attributed = false;
    return;
  }
  if (!t.attributed) {
    t.attributed = true;
    t.touch = applyLanding(t.queue, t.store, t.landing, c.marketing);
  }
}

/** Install the flush timer and page-hide listeners once (from <Analytics/>). */
export function startTracker(): void {
  const t = get();
  if (!t || started) return;
  started = true;
  syncTrackerConsent();
  window.setInterval(() => {
    if (t.queue.size() > 0) void t.queue.flush();
  }, FLUSH_INTERVAL_MS);
  const hide = () => t.queue.flushBeacon();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hide();
  });
  window.addEventListener('pagehide', hide);
}

export interface TrackOptions {
  /** Path the event happened on (defaults to the redacted current path). */
  path?: string;
  /** Page info for page_view vendor forwarding. */
  page?: { path: string; location: string; referrer?: string | null };
  transactionId?: string;
}

/**
 * Track a client event: first-party queue (analytics consent) + vendor tags
 * (per-vendor consent). Server-only names are refused (use trackConversion).
 */
export function track<N extends AnalyticsEventName>(
  name: N,
  props?: AnalyticsEventProps<N>,
  opts: TrackOptions = {},
): boolean {
  if (!isAnalyticsEventName(name)) return false;
  if ((ANALYTICS_EVENTS[name] as EventDefinition).serverOnly) return false;
  const t = get();
  if (!t) return false;
  const consent = getConsent();
  const { properties } = sanitizeEventProperties(name, props as Record<string, unknown>);
  if (consent) {
    forwardToVendors(name, properties, {
      w: window,
      consent,
      config: ANALYTICS_CONFIG,
      page: opts.page,
      transactionId: opts.transactionId,
    });
  }
  if (!consent?.analytics) {
    syncTrackerConsent();
    if (ANALYTICS_CONFIG.dev && !consent) devLog('skipped (no consent)', name, properties);
    return false;
  }
  syncTrackerConsent();
  return t.queue.track(
    name,
    properties,
    opts.path ?? opts.page?.path ?? redactPath(window.location.pathname),
  );
}

function seenConversion(store: KeyValueStore, key: string): boolean {
  let list: string[] = [];
  try {
    list = JSON.parse(store.get(KEYS.conversions) ?? '[]') as string[];
  } catch {
    list = [];
  }
  if (list.includes(key)) return true;
  list.push(key);
  store.set(KEYS.conversions, JSON.stringify(list.slice(-50)));
  return false;
}

/**
 * Mirror a conversion the client saw succeed (order submitted, payment
 * captured…) to the ad / analytics tags ONLY. The API already records the
 * first-party event from the business code path, so nothing goes to /v1/events.
 * `dedupeKey` stops a page revisit from counting the same conversion twice.
 */
export function trackConversion<N extends AnalyticsEventName>(
  name: N,
  props?: AnalyticsEventProps<N>,
  opts: { dedupeKey?: string; transactionId?: string } = {},
): string[] {
  if (!isAnalyticsEventName(name)) return [];
  const t = get();
  if (!t) return [];
  const consent = getConsent();
  if (!consent || (!consent.analytics && !consent.marketing)) return [];
  if (opts.dedupeKey && seenConversion(t.store, `${name}:${opts.dedupeKey}`)) return [];
  const { properties } = sanitizeEventProperties(name, props as Record<string, unknown>);
  devLog('conversion', name, properties);
  return forwardToVendors(name, properties, {
    w: window,
    consent,
    config: ANALYTICS_CONFIG,
    transactionId: opts.transactionId ?? opts.dedupeKey,
  });
}

/** Send everything queued now (bounded wait). */
export async function flushAnalytics(timeoutMs = 1_500): Promise<void> {
  const t = get();
  if (!t || t.queue.size() === 0) return;
  await Promise.race([t.queue.flush(), new Promise((r) => setTimeout(r, timeoutMs))]);
}

/** Ids for sign-up attribution (OTP verify body). Null without analytics consent. */
export function analyticsIds(): { anonymousId: string; sessionId?: string } | null {
  const t = get();
  if (!t || !getConsent()?.analytics) return null;
  const sessionId = t.queue.sessionId();
  return { anonymousId: t.queue.anonymousId(), ...(sessionId ? { sessionId } : {}) };
}

/**
 * Sign-out: send what the signed-in user did (the cookie still attributes it),
 * then forget the session AND visitor id so the next person starts clean.
 */
export async function analyticsSignOut(): Promise<void> {
  const t = get();
  if (!t) return;
  await flushAnalytics(1_000);
  t.queue.rotate();
  t.store.remove(KEYS.firstTouch);
  t.store.remove(KEYS.lastTouch);
}

/** Test hook. */
export function resetTrackerForTests(): void {
  tracker = null;
  started = false;
}
