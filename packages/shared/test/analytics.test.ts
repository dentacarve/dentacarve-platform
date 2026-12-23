import { describe, expect, it, vi } from 'vitest';
import {
  allowedVendors,
  ANALYTICS_EVENT_NAMES,
  ANALYTICS_EVENTS,
  ANONYMOUS_EVENT_NAMES,
  CLIENT_EVENT_NAMES,
  CONSENT_VERSION,
  type EventDefinition,
  EventQueue,
  googleConsentState,
  IngestEventsRequestSchema,
  isBotUserAgent,
  isDirectTouch,
  looksLikePii,
  makeConsent,
  memoryStore,
  OtpVerifyRequestSchema,
  parseTouch,
  readConsent,
  redactPath,
  referrerHost,
  sanitizeEventProperties,
  stripClickIds,
} from '../src';

const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

describe('event catalogue', () => {
  it('covers the whole funnel with snake_case names, a category and a whitelist each', () => {
    for (const n of [
      'page_view',
      'cta_click',
      'pricing_view',
      'contact_click',
      'outbound_click',
      'faq_expand',
      'otp_requested',
      'login_success',
      'signup_completed',
      'order_started',
      'scan_uploaded',
      'scan_check_result',
      'order_submitted',
      'design_preview_viewed',
      'design_approved',
      'changes_requested',
      'payment_started',
      'payment_captured',
      'credits_topup_purchased',
      'plan_subscribed',
      'plan_cancelled',
      'files_downloaded',
      'scanner_connected',
      'whatsapp_intake_draft',
    ])
      expect(ANALYTICS_EVENT_NAMES).toContain(n);
    for (const n of ANALYTICS_EVENT_NAMES) {
      expect(n).toMatch(/^[a-z][a-z0-9_]*$/);
      const d = ANALYTICS_EVENTS[n] as EventDefinition;
      expect(d.category).toBeTruthy();
      expect(Object.keys(d.props).length).toBeGreaterThan(0);
      // No personal-data property names anywhere in the catalogue.
      for (const k of Object.keys(d.props))
        expect(k).not.toMatch(/email|phone|name$|patient|note|address/i);
    }
  });

  it('keeps conversions server-only and marketing events anonymous', () => {
    for (const n of [
      'signup_completed',
      'order_submitted',
      'design_approved',
      'payment_captured',
      'files_downloaded',
    ] as const) {
      expect((ANALYTICS_EVENTS[n] as EventDefinition).serverOnly).toBe(true);
      expect(CLIENT_EVENT_NAMES).not.toContain(n);
    }
    for (const n of ANONYMOUS_EVENT_NAMES) expect(CLIENT_EVENT_NAMES).toContain(n);
  });
});

describe('property whitelist / PII stripping', () => {
  it('strips unknown keys, invalid values and PII-looking strings', () => {
    const r = sanitizeEventProperties('cta_click', {
      cta: 'hero_start',
      placement: 'hero',
      email: 'dr@example.com',
      name: 'Dr Who',
      href: '/pricing',
      plan: 'someone@example.com',
    });
    expect(r.properties).toEqual({ cta: 'hero_start', placement: 'hero', href: '/pricing' });
    expect(r.dropped.sort()).toEqual(['email', 'name', 'plan']);
  });

  it('drops phone numbers and free text even in whitelisted keys', () => {
    const r = sanitizeEventProperties('order_started', {
      case_id: '+91 98765 43210',
      case_type: 'crown with notes for Mrs Smith',
      tier: 'STANDARD',
    });
    expect(r.properties).toEqual({ tier: 'STANDARD' });
    expect(looksLikePii('+1 (415) 555-0100')).toBe(true);
    expect(looksLikePii('clx1abc')).toBe(false);
  });

  it('validates types (numbers, enums, booleans) and never throws', () => {
    const r = sanitizeEventProperties('order_submitted', {
      value_minor: 1999,
      currency: 'inr',
      first_order: 'yes',
      teeth: 3,
    });
    expect(r.properties).toEqual({ value_minor: 1999, teeth: 3 });
    expect(sanitizeEventProperties('page_view', null).properties).toEqual({});
    expect(sanitizeEventProperties('page_view', { path: { nested: 1 } }).dropped).toEqual(['path']);
  });

  it('bounds the ingest batch and validates ids', () => {
    const ev = { id: 'abcdef12', name: 'page_view', occurredAt: new Date().toISOString() };
    const base = {
      anonymousId: 'anon12345',
      platform: 'web',
      consent: { analytics: true, marketing: false },
    };
    expect(IngestEventsRequestSchema.safeParse({ ...base, events: [ev] }).success).toBe(true);
    expect(
      IngestEventsRequestSchema.safeParse({ ...base, events: Array(51).fill(ev) }).success,
    ).toBe(false);
    expect(
      IngestEventsRequestSchema.safeParse({ ...base, anonymousId: 'a@b.c', events: [ev] }).success,
    ).toBe(false);
  });

  it('never fails an OTP verify over bad analytics ids', () => {
    const r = OtpVerifyRequestSchema.parse({
      challengeId: 'c1',
      code: '123456',
      analytics: { anonymousId: 'x' },
    });
    expect(r.analytics).toBeUndefined();
  });
});

describe('path redaction', () => {
  it('replaces ids, tokens and emails; drops query and hash', () => {
    expect(redactPath('/app/cases/clx9k2m3n4o5p6q7r8s9t0u1v/files?t=abc#top')).toBe(
      '/app/cases/:id/files',
    );
    expect(redactPath('https://site.example/invite/AbC123xyz')).toBe('/invite/:token');
    expect(redactPath('/orders/DF-2026-000123')).toBe('/orders/:id');
    expect(redactPath('/u/dr%40example.com')).toBe('/u/:redacted');
    expect(redactPath('/x/550e8400-e29b-41d4-a716-446655440000')).toBe('/x/:id');
    expect(redactPath('/t/eyJhbGciOiJIUzI1NiJ9abcdefghijk_123')).toMatch(/^\/t\/:(id|token)$/);
    expect(redactPath('/pricing')).toBe('/pricing');
    expect(redactPath('/')).toBe('/');
    expect(redactPath('')).toBe('/');
    expect(redactPath('/404')).toBe('/404');
  });

  it('reduces referrers to a host and ignores our own', () => {
    expect(referrerHost('https://www.google.com/search?q=dr+smith')).toBe('google.com');
    expect(referrerHost('https://site.example/a', 'site.example')).toBeNull();
    expect(referrerHost('android-app://com.x')).toBeNull();
    expect(referrerHost('garbage')).toBeNull();
  });
});

describe('attribution', () => {
  const at = new Date('2026-12-14T10:00:00Z');
  it('reads UTM tags and keeps click ids only with marketing consent', () => {
    const url =
      'https://site.example/lp/crowns?utm_source=Google&utm_medium=cpc&utm_campaign=crowns_q1&gclid=Cj0abc_123';
    const t = parseTouch(url, null, { marketingConsent: false, at });
    expect(t).toMatchObject({ source: 'google', medium: 'cpc', campaign: 'crowns_q1' });
    expect(t.gclid).toBeUndefined();
    expect(t.landingPath).toBe('/lp/crowns');
    expect(parseTouch(url, null, { marketingConsent: true, at }).gclid).toBe('Cj0abc_123');
    expect(stripClickIds({ source: 'x', gclid: 'g', fbclid: 'f' })).toEqual({ source: 'x' });
  });

  it('derives source/medium from click ids and referrers, GA-style', () => {
    expect(parseTouch('/?gclid=abcd1234', null, { marketingConsent: false, at })).toMatchObject({
      source: 'google',
      medium: 'cpc',
    });
    expect(
      parseTouch('/', 'https://www.bing.com/search?q=x', { marketingConsent: false, at }),
    ).toMatchObject({ source: 'bing', medium: 'organic' });
    expect(
      parseTouch('/', 'https://l.facebook.com/', { marketingConsent: false, at }),
    ).toMatchObject({ source: 'facebook', medium: 'social' });
    expect(
      parseTouch('/', 'https://dentalforum.example/thread', { marketingConsent: false, at }),
    ).toMatchObject({ source: 'dentalforum.example', medium: 'referral' });
    const direct = parseTouch('/', 'https://site.example/x', {
      ownHost: 'site.example',
      marketingConsent: false,
      at,
    });
    expect(isDirectTouch(direct)).toBe(true);
  });
});

describe('bot filter', () => {
  it('flags crawlers, previews, headless browsers and missing UAs', () => {
    for (const ua of [
      'Googlebot/2.1 (+http://www.google.com/bot.html)',
      'facebookexternalhit/1.1',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/120.0',
      'curl/8.4.0',
      'python-requests/2.31',
      'Slackbot-LinkExpanding 1.0',
      '',
      undefined,
    ])
      expect(isBotUserAgent(ua)).toBe(true);
    expect(isBotUserAgent(CHROME)).toBe(false);
    expect(isBotUserAgent('DentaCarve/1.0 (iPhone; iOS 18.1) okhttp/4.12.0')).toBe(false);
  });
});

describe('consent', () => {
  it('defaults Google Consent Mode v2 to denied', () => {
    const s = googleConsentState(null);
    expect(s.ad_storage).toBe('denied');
    expect(s.ad_user_data).toBe('denied');
    expect(s.ad_personalization).toBe('denied');
    expect(s.analytics_storage).toBe('denied');
  });

  it('loads a vendor only with its env id AND its consent purpose', () => {
    const ids = { ga4Id: 'G-1', googleAdsId: 'AW-1', metaPixelId: '', linkedInPartnerId: '1' };
    expect(allowedVendors(null, ids)).toEqual([]);
    expect(allowedVendors(makeConsent({ analytics: true, marketing: false }), ids)).toEqual([
      'ga4',
    ]);
    expect(allowedVendors(makeConsent({ analytics: false, marketing: true }), ids)).toEqual([
      'google_ads',
      'linkedin',
    ]);
    expect(allowedVendors(makeConsent({ analytics: true, marketing: true }), {})).toEqual([]);
  });

  it('asks again when the stored version is old or corrupt', () => {
    const c = makeConsent({ analytics: true, marketing: false });
    expect(readConsent(JSON.stringify(c))).toEqual(c);
    expect(readConsent(JSON.stringify({ ...c, v: '2020-01-01' }))).toBeNull();
    expect(readConsent('{oops')).toBeNull();
    expect(c.v).toBe(CONSENT_VERSION);
  });
});

describe('event queue', () => {
  function setup(opts: { consent?: { analytics: boolean; marketing: boolean } | null } = {}) {
    let now = Date.parse('2026-12-14T10:00:00Z');
    let consent = opts.consent === undefined ? { analytics: true, marketing: false } : opts.consent;
    const store = memoryStore();
    const send = vi.fn(async () => ({ status: 202, sessionId: 'sess1' }));
    let n = 0;
    const q = new EventQueue({
      store,
      platform: 'web',
      send,
      consent: () => consent,
      sessionMeta: () => ({ appVersion: '1.0.0' }),
      now: () => now,
      newId: () => `id${String(++n).padStart(8, '0')}`,
      batchSize: 100,
      maxQueue: 5,
    });
    return {
      q,
      store,
      send,
      tick: (ms: number) => (now += ms),
      setConsent: (c: typeof consent) => (consent = c),
    };
  }

  it('queues nothing without analytics consent and drops what was queued when revoked', () => {
    const { q, setConsent } = setup({ consent: null });
    expect(q.track('page_view', { path: '/' })).toBe(false);
    expect(q.size()).toBe(0);
    setConsent({ analytics: true, marketing: false });
    q.track('page_view', { path: '/' });
    expect(q.size()).toBe(1);
    setConsent({ analytics: false, marketing: false });
    q.track('page_view', { path: '/' });
    expect(q.size()).toBe(0);
  });

  it('refuses server-only and unknown events, and whitelists properties', () => {
    const { q } = setup();
    expect(q.track('order_submitted', {})).toBe(false);
    expect(q.track('nope' as 'page_view', {})).toBe(false);
    q.track('cta_click', { cta: 'hero', email: 'x@y.z' });
    expect(q.pending()[0]!.properties).toEqual({ cta: 'hero' });
  });

  it('caps the offline queue (drops oldest) and keeps it on network failure', async () => {
    const { q, send } = setup();
    for (let i = 0; i < 8; i++) q.track('faq_expand', { faq: `q${i}` });
    expect(q.size()).toBe(5);
    expect(q.pending()[0]!.properties).toEqual({ faq: 'q3' });
    send.mockRejectedValueOnce(new Error('offline'));
    await q.flush();
    expect(q.size()).toBe(5);
    send.mockResolvedValueOnce({ status: 503, sessionId: null } as never);
    await q.flush();
    expect(q.size()).toBe(5);
    await q.flush();
    expect(q.size()).toBe(0);
  });

  it('drops a batch the server rejects as malformed (4xx) instead of looping', async () => {
    const { q, send } = setup();
    q.track('faq_expand', { faq: 'a' });
    send.mockResolvedValueOnce({ status: 400 } as never);
    await q.flush();
    expect(q.size()).toBe(0);
  });

  it('sends session meta once per session, stores the server session id, ends idle sessions', async () => {
    const { q, send, tick } = setup();
    q.track('page_view', { path: '/' });
    await q.flush();
    const first = (send.mock.calls[0] as unknown as [{ meta?: unknown; sessionId?: string }])[0];
    expect(first.meta).toEqual({ appVersion: '1.0.0' });
    expect(first.sessionId).toBeUndefined();
    tick(60_000);
    q.track('page_view', { path: '/pricing' });
    await q.flush();
    const second = (send.mock.calls[1] as unknown as [{ meta?: unknown; sessionId?: string }])[0];
    expect(second.sessionId).toBe('sess1');
    expect(second.meta).toBeUndefined();
    tick(31 * 60_000);
    q.track('page_view', { path: '/' });
    await q.flush();
    const third = (send.mock.calls[2] as unknown as [{ meta?: unknown; sessionId?: string }])[0];
    expect(third.sessionId).toBeUndefined();
    expect(third.meta).toBeDefined();
  });

  it('rotates visitor and session on sign-out; single-flight flush', async () => {
    const { q, send } = setup();
    const anon = q.anonymousId();
    q.track('page_view', { path: '/' });
    await Promise.all([q.flush(), q.flush()]);
    expect(send).toHaveBeenCalledTimes(1);
    q.rotate();
    expect(q.anonymousId()).not.toBe(anon);
    expect(q.sessionId()).toBeNull();
  });

  it('ignores explicit undefined options (defaults stay)', () => {
    const q = new EventQueue({
      store: memoryStore(),
      platform: 'ios',
      send: async () => ({ status: 202 }),
      consent: () => ({ analytics: true, marketing: false }),
      now: undefined,
      maxQueue: undefined,
    });
    expect(q.track('page_view', { path: '/' })).toBe(true);
  });
});
