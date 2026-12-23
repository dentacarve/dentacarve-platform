import { type IngestEventsRequest, memoryStore, type TransportResult } from '@dd/shared';
import {
  createAnalytics,
  type FirebaseAnalyticsLike,
  ga4EventName,
  loadFirebaseAnalytics,
  sanitizeGaParams,
  screenViewProps,
  transportStatusOf,
} from '../src/lib/analyticsCore';

type Send = (b: IngestEventsRequest) => Promise<TransportResult>;

function setup(
  opts: {
    send?: Send;
    firebase?: FirebaseAnalyticsLike | null;
    firebaseAllowed?: boolean;
    maxQueue?: number;
    signedIn?: boolean;
    recordConsent?: jest.Mock;
  } = {},
) {
  let clock = Date.parse('2026-12-14T10:00:00Z');
  let n = 0;
  const store = memoryStore();
  const sent: IngestEventsRequest[] = [];
  const send: Send =
    opts.send ??
    (async (b) => {
      sent.push(b);
      return { status: 202, sessionId: 'srv-session-1' };
    });
  const logs: string[] = [];
  const a = createAnalytics({
    store,
    platform: 'ios',
    send: async (b) => {
      if (opts.send) sent.push(b);
      return send(b);
    },
    sessionMeta: () => ({ appVersion: '1.0.0(1)', ua: { os: 'iOS', device: 'mobile' } }),
    firebase: () => opts.firebase ?? null,
    firebaseAllowed: () => opts.firebaseAllowed ?? true,
    log: (m) => logs.push(m),
    recordConsent: opts.recordConsent,
    isSignedIn: () => opts.signedIn ?? false,
    now: () => clock,
    newId: () => `id${String(++n).padStart(8, '0')}`,
    ...(opts.maxQueue ? { maxQueue: opts.maxQueue } : {}),
  });
  return {
    a,
    store,
    sent,
    logs,
    advance: (ms: number) => {
      clock += ms;
    },
  };
}

function fakeFirebase() {
  const calls: Array<[string, unknown]> = [];
  const fb: FirebaseAnalyticsLike = {
    logEvent: async (name, params) => void calls.push(['logEvent', { name, params }]),
    logScreenView: async (p) => void calls.push(['logScreenView', p]),
    setAnalyticsCollectionEnabled: async (e) => void calls.push(['collection', e]),
  };
  return { fb, calls };
}

describe('consent gating (default off)', () => {
  it('queues nothing and exposes no ids before the user opts in', () => {
    const { a, store } = setup();
    expect(a.getConsent()).toBeNull();
    expect(a.hasChoice()).toBe(false);
    expect(a.track('order_started', { case_id: 'c1' })).toBe(false);
    expect(a.trackScreen('Cases')).toBe(false);
    expect(a.queue.size()).toBe(0);
    expect(a.ids()).toBeUndefined();
    expect(store.data.size).toBe(0);
  });

  it('queues after opt-in and clears the queue on opt-out', () => {
    const { a } = setup();
    a.setConsent({ analytics: true });
    expect(a.track('order_started', { case_id: 'c1', case_type: 'CROWN' })).toBe(true);
    expect(a.queue.size()).toBe(1);
    a.setConsent({ analytics: false });
    expect(a.queue.size()).toBe(0);
    expect(a.hasChoice()).toBe(true);
    expect(a.track('order_started', { case_id: 'c1' })).toBe(false);
  });

  it('never queues server-only conversions', () => {
    const { a } = setup();
    a.setConsent({ analytics: true });
    for (const name of ['signup_completed', 'order_submitted', 'payment_captured'] as const)
      expect(a.track(name, {})).toBe(false);
    expect(a.queue.size()).toBe(0);
  });

  it('strips non-whitelisted / PII properties before storing', () => {
    const { a } = setup();
    a.setConsent({ analytics: true });
    a.track('order_started', {
      case_id: 'c1',
      ...({ patient: 'Jane Doe', email: 'jane@example.com' } as object),
    });
    expect(a.queue.pending()[0]!.properties).toEqual({ case_id: 'c1' });
  });

  it('records the choice via the API when signed in, and retries later when it fails', async () => {
    const recordConsent = jest.fn().mockRejectedValueOnce(new Error('offline'));
    const { a } = setup({ signedIn: true, recordConsent });
    a.setConsent({ analytics: true });
    await Promise.resolve();
    expect(recordConsent).toHaveBeenCalledTimes(1);
    expect(recordConsent.mock.calls[0][0]).toMatchObject({ analytics: true });
    await expect(a.syncConsentRecord()).resolves.toBe(true);
    expect(recordConsent).toHaveBeenCalledTimes(2);
    // Nothing pending any more.
    await a.syncConsentRecord();
    expect(recordConsent).toHaveBeenCalledTimes(2);
  });
});

describe('queue delivery', () => {
  it('sends a batch with consent flags, anonymous id and session meta, then stores the server session', async () => {
    const { a, sent } = setup();
    a.setConsent({ analytics: true });
    a.track('otp_requested', { identifier_type: 'PHONE', channel: 'SMS', resend: false });
    await a.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      platform: 'ios',
      consent: { analytics: true, marketing: false },
      meta: { appVersion: '1.0.0(1)', ua: { os: 'iOS', device: 'mobile' } },
    });
    expect(sent[0]!.sessionId).toBeUndefined();
    expect(a.ids()).toEqual({ anonymousId: sent[0]!.anonymousId, sessionId: 'srv-session-1' });
    a.track('order_started', { case_id: 'c1' });
    await a.flush();
    expect(sent[1]!.sessionId).toBe('srv-session-1');
    expect(sent[1]!.meta).toBeUndefined();
  });

  it('keeps events offline (network failure) and retries them later', async () => {
    let online = false;
    const { a, sent } = setup({
      send: async () => (online ? { status: 202, sessionId: 's1' } : { status: 0 }),
    });
    a.setConsent({ analytics: true });
    a.track('order_started', { case_id: 'c1' });
    a.track('scan_uploaded', { case_id: 'c1', slot: 'UPPER', file_ext: 'stl', size_mb: 12.5 });
    await a.flush();
    expect(a.queue.size()).toBe(2);
    online = true;
    await a.flush();
    expect(a.queue.size()).toBe(0);
    expect(sent[1]!.events.map((e) => e.name)).toEqual(['order_started', 'scan_uploaded']);
    // Same client ids on retry (server dedupes).
    expect(sent[1]!.events.map((e) => e.id)).toEqual(sent[0]!.events.map((e) => e.id));
  });

  it('retries 5xx / 429 but drops a 400 batch', async () => {
    let status = 503;
    const { a } = setup({ send: async () => ({ status }) });
    a.setConsent({ analytics: true });
    a.track('order_started', { case_id: 'c1' });
    await a.flush();
    expect(a.queue.size()).toBe(1);
    status = 429;
    await a.flush();
    expect(a.queue.size()).toBe(1);
    status = 400;
    await a.flush();
    expect(a.queue.size()).toBe(0);
  });

  it('caps the offline queue (drops the oldest)', async () => {
    const { a } = setup({ send: async () => ({ status: 0 }), maxQueue: 5 });
    a.setConsent({ analytics: true });
    for (let i = 0; i < 8; i++) a.track('scan_check_result', { case_id: `c${i}`, issues: i });
    expect(a.queue.size()).toBe(5);
    expect(a.queue.pending()[0]!.properties).toMatchObject({ case_id: 'c3' });
    await a.flush();
    expect(a.queue.size()).toBe(5);
  });

  it('maps api-client errors to transport statuses', () => {
    expect(transportStatusOf({ status: 400 })).toEqual({ status: 400 });
    expect(transportStatusOf({ status: 503 })).toEqual({ status: 503 });
    expect(transportStatusOf(new Error('Network request failed'))).toEqual({ status: 0 });
    expect(transportStatusOf(null)).toEqual({ status: 0 });
  });
});

describe('defaults', () => {
  it('works with no clock / id / cap overrides (production wiring)', () => {
    const store = memoryStore();
    const a = createAnalytics({
      store,
      platform: 'android',
      send: async () => ({ status: 202 }),
      firebase: () => null,
      firebaseAllowed: () => false,
    });
    a.setConsent({ analytics: true });
    for (let i = 0; i < 510; i++) a.track('scan_check_result', { case_id: 'c1', issues: 1 });
    expect(a.queue.size()).toBeLessThanOrEqual(500);
    expect(a.ids()!.anonymousId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
  });
});

describe('sessions', () => {
  it('rotate() on sign-out flushes first, then forgets session and visitor id', async () => {
    const { a, sent } = setup();
    a.setConsent({ analytics: true });
    a.track('order_started', { case_id: 'c1' });
    await a.flush();
    const before = a.ids()!;
    a.track('pricing_view', { placement: 'app_plan_screen' });
    await a.rotate();
    expect(sent[1]!.anonymousId).toBe(before.anonymousId);
    expect(sent[1]!.events[0]!.name).toBe('pricing_view');
    const after = a.ids()!;
    expect(after.anonymousId).not.toBe(before.anonymousId);
    expect(after.sessionId).toBeUndefined();
    // Consent is a device choice and survives sign-out.
    expect(a.getConsent()?.analytics).toBe(true);
  });

  it('rotate() does not hang when offline', async () => {
    const { a } = setup({ send: () => new Promise(() => undefined) });
    a.setConsent({ analytics: true });
    a.track('order_started', { case_id: 'c1' });
    const anon = a.ids()!.anonymousId;
    await a.rotate(10);
    expect(a.ids()!.anonymousId).not.toBe(anon);
  });

  it('ends an idle session (> 30 min) on foreground so the next batch opens a new one', async () => {
    const { a, sent, advance } = setup();
    a.setConsent({ analytics: true });
    a.track('order_started', { case_id: 'c1' });
    await a.flush();
    expect(a.ids()!.sessionId).toBe('srv-session-1');
    advance(31 * 60_000);
    a.track('order_started', { case_id: 'c2' });
    await a.onForeground();
    expect(sent[1]!.sessionId).toBeUndefined();
    expect(sent[1]!.meta).toBeDefined();
  });

  it('keeps an active session across a short background', async () => {
    const { a, sent, advance } = setup();
    a.setConsent({ analytics: true });
    a.track('order_started', { case_id: 'c1' });
    await a.onBackground();
    advance(5 * 60_000);
    a.track('order_started', { case_id: 'c2' });
    await a.onForeground();
    expect(sent[1]!.sessionId).toBe('srv-session-1');
  });
});

describe('screen views', () => {
  it('uses the route name only, redacted, and dedupes repeats', () => {
    const { a } = setup();
    a.setConsent({ analytics: true });
    expect(a.trackScreen('Cases')).toBe(true);
    expect(a.trackScreen('Cases')).toBe(false);
    expect(a.trackScreen('CaseDetail')).toBe(true);
    expect(a.trackScreen(undefined)).toBe(false);
    const ev = a.queue.pending();
    expect(ev.map((e) => e.properties)).toEqual([
      { screen: 'Cases', path: '/Cases' },
      { screen: 'CaseDetail', path: '/CaseDetail' },
    ]);
    // Later events carry the current screen path.
    a.track('design_preview_viewed', { case_id: 'c1', version: 2 });
    expect(a.queue.pending()[2]!.path).toBe('/CaseDetail');
  });

  it('never lets an id-looking route name through', () => {
    expect(screenViewProps('Case 1234567')).toEqual({ screen: 'Case_1234567', path: '/:id' });
    expect(screenViewProps('')).toEqual({ screen: 'unknown', path: '/unknown' });
  });
});

describe('Firebase adapter', () => {
  it('is a no-op when @react-native-firebase/analytics is not installed', () => {
    expect(loadFirebaseAnalytics()).toBeNull();
    const { a, logs } = setup({ firebase: null });
    a.setConsent({ analytics: true });
    expect(() => a.trackConversion('signup_completed', { platform: 'ios' })).not.toThrow();
    expect(a.trackScreen('Cases')).toBe(true);
    expect(logs).toEqual(['[analytics] signup_completed', '[analytics] page_view']);
  });

  it('mirrors events with GA4 names, sanitised params, screen views and consent-driven collection', () => {
    const { fb, calls } = fakeFirebase();
    const { a } = setup({ firebase: fb });
    a.setConsent({ analytics: true });
    expect(calls).toContainEqual(['collection', true]);
    a.trackScreen('Plan');
    a.track('order_started', { case_id: 'c1', tier: 'STANDARD' });
    a.trackConversion('payment_captured', {
      payment_id: 'p1',
      value_minor: 150000,
      currency: 'INR',
    });
    expect(calls).toContainEqual(['logScreenView', { screen_name: 'Plan', screen_class: 'Plan' }]);
    expect(calls).toContainEqual([
      'logEvent',
      { name: 'begin_checkout', params: { case_id: 'c1', tier: 'STANDARD' } },
    ]);
    expect(calls).toContainEqual([
      'logEvent',
      { name: 'purchase', params: { payment_id: 'p1', value_minor: 150000, currency: 'INR' } },
    ]);
    // Conversions are Firebase-only: nothing for /v1/events.
    expect(a.queue.pending().map((e) => e.name)).toEqual(['page_view', 'order_started']);
    a.setConsent({ analytics: false });
    expect(calls).toContainEqual(['collection', false]);
    const count = calls.length;
    a.trackConversion('payment_captured', { payment_id: 'p2' });
    expect(calls.length).toBe(count);
  });

  it('stays off in builds where GA is not allowed (dev)', () => {
    const { fb, calls } = fakeFirebase();
    const { a, logs } = setup({ firebase: fb, firebaseAllowed: false });
    a.setConsent({ analytics: true });
    a.track('order_started', { case_id: 'c1' });
    expect(calls).toEqual([['collection', false]]);
    expect(logs).toEqual(['[analytics] order_started']);
  });

  it('sanitises GA params and maps names', () => {
    expect(
      sanitizeGaParams({ a: 'x'.repeat(150), b: 3, c: true, d: null, e: Number.NaN, f: {} }),
    ).toEqual({ a: 'x'.repeat(100), b: 3, c: 'true' });
    expect(ga4EventName('payment_started')).toBe('add_payment_info');
    expect(ga4EventName('scan_uploaded')).toBe('scan_uploaded');
  });
});
