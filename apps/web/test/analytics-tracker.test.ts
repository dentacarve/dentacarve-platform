import {
  allowedVendors,
  CONSENT_STORAGE_KEY,
  CONSENT_VERSION,
  makeConsent,
  redactPath,
  sanitizeEventProperties,
} from '@dd/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveClick, resolveView, type ClickElement } from '@/lib/analytics/clicks';
import { track as markup } from '@/components/marketing/track';
import { parseConversionMap, type AnalyticsConfig } from '@/lib/analytics/config';
import { getConsent, resetConsentStoreForTests, saveConsent } from '@/lib/analytics/consent-store';
import {
  analyticsIds,
  flushAnalytics,
  resetTrackerForTests,
  track,
  trackConversion,
} from '@/lib/analytics/tracker';
import { forwardToVendors, initGoogleConsent, type VendorWindow } from '@/lib/analytics/vendors';

// ── a minimal browser for the plain-TS tracker (vitest runs in node) ──

function fakeStorage() {
  const m = new Map<string, string>();
  return {
    data: m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

let storage: ReturnType<typeof fakeStorage>;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  storage = fakeStorage();
  fetchMock = vi.fn(
    async () =>
      new Response(JSON.stringify({ sessionId: 'sess_1', accepted: 1, rejected: 0 }), {
        status: 202,
        headers: { 'content-type': 'application/json' },
      }),
  );
  vi.stubGlobal('window', {
    localStorage: storage,
    location: {
      href: 'https://site.test/pricing?utm_source=newsletter&utm_medium=email&gclid=abc12345',
      hostname: 'site.test',
      origin: 'https://site.test',
      pathname: '/pricing',
    },
    navigator: {
      userAgent: 'Mozilla/5.0 (Macintosh) Chrome/131',
      webdriver: false,
      language: 'en-IN',
    },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    setInterval: vi.fn(),
  });
  vi.stubGlobal('document', {
    referrer: '',
    visibilityState: 'visible',
    addEventListener: vi.fn(),
  });
  vi.stubGlobal('fetch', fetchMock);
  resetTrackerForTests();
  resetConsentStoreForTests();
  vi.spyOn(console, 'info').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const queued = () =>
  JSON.parse(storage.data.get('df_a_queue') ?? '[]') as Array<{
    name: string;
    properties: Record<string, unknown>;
  }>;

describe('page-view path redaction', () => {
  it('strips ids, tokens, emails, query and hash', () => {
    expect(redactPath('/app/cases/clx1a2b3c4d5e6f7g8h9i0j1k/files?t=secret#top')).toBe(
      '/app/cases/:id/files',
    );
    expect(redactPath('/invite/abcDEF123')).toBe('/invite/:token');
    expect(redactPath('/u/jane.doe@clinic.com')).toBe('/u/:redacted');
    expect(redactPath('/orders/DC-2026-000123')).toBe('/orders/:id');
    expect(redactPath('/pricing?utm_source=x&email=a@b.co')).toBe('/pricing');
    expect(redactPath('https://other.example/a/b?c=1')).toBe('/a/b');
  });
});

describe('consent gating', () => {
  it('queues and sends nothing without a choice', async () => {
    expect(track('cta_click', { cta: 'hero_start' })).toBe(false);
    expect(storage.data.has('df_a_queue')).toBe(false);
    expect(storage.data.has('df_a_anon')).toBe(false);
    await flushAnalytics(50);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(analyticsIds()).toBeNull();
  });

  it('queues nothing when analytics was rejected', () => {
    saveConsent({ analytics: false, marketing: false });
    expect(track('page_view', { path: '/pricing' })).toBe(false);
    expect(queued()).toHaveLength(0);
  });

  it('queues, whitelists and flushes to /api/events with consent', async () => {
    saveConsent({ analytics: true, marketing: false });
    expect(
      track('cta_click', {
        cta: 'hero_start',
        // not in the whitelist / personal data → dropped
        ...({ email: 'jane@clinic.com', name: 'Jane' } as object),
      }),
    ).toBe(true);
    expect(queued()[0]!.properties).toEqual({ cta: 'hero_start' });
    await flushAnalytics(500);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe('/api/events');
    const body = JSON.parse(init.body as string);
    expect(body.consent).toEqual({ analytics: true, marketing: false });
    expect(body.platform).toBe('web');
    // Landing attribution kept, click id dropped without marketing consent.
    expect(body.meta.touch).toMatchObject({ source: 'newsletter', medium: 'email' });
    expect(body.meta.touch.gclid).toBeUndefined();
    expect(body.meta.firstTouch.gclid).toBeUndefined();
    expect(queued()).toHaveLength(0);
    expect(analyticsIds()).toEqual({ anonymousId: expect.any(String), sessionId: 'sess_1' });
  });

  it('withdrawing analytics consent wipes the queue', () => {
    saveConsent({ analytics: true, marketing: true });
    track('faq_expand', { faq: 'turnaround' });
    expect(queued()).toHaveLength(1);
    saveConsent({ analytics: false, marketing: true });
    track('faq_expand', { faq: 'pricing' });
    expect(storage.data.has('df_a_queue')).toBe(false);
  });

  it('refuses server-only events on the first-party path', () => {
    saveConsent({ analytics: true, marketing: true });
    expect(track('order_submitted' as 'cta_click', {})).toBe(false);
    expect(queued()).toHaveLength(0);
  });

  it('skips automated browsers (navigator.webdriver)', () => {
    (window.navigator as { webdriver: boolean }).webdriver = true;
    saveConsent({ analytics: true, marketing: true });
    expect(track('cta_click', { cta: 'x' })).toBe(false);
  });

  it('conversions never reach /v1/events and need a choice', async () => {
    expect(trackConversion('payment_captured', { payment_id: 'pay_1' })).toEqual([]);
    saveConsent({ analytics: true, marketing: true });
    trackConversion('payment_captured', { payment_id: 'pay_1' }, { dedupeKey: 'pay_1' });
    expect(queued()).toHaveLength(0);
    await flushAnalytics(50);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('consent store + vendors', () => {
  it('a CONSENT_VERSION bump asks again', () => {
    storage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({
        v: '2000-01-01',
        analytics: true,
        marketing: true,
        at: new Date().toISOString(),
      }),
    );
    expect(getConsent()).toBeNull();
    storage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify(makeConsent({ analytics: true, marketing: false })),
    );
    expect(getConsent()).toMatchObject({ v: CONSENT_VERSION, analytics: true, marketing: false });
  });

  it('loads no vendor without a choice, even with every id set', () => {
    const ids = {
      gtmId: 'GTM-X',
      ga4Id: 'G-X',
      googleAdsId: 'AW-1',
      metaPixelId: '1',
      linkedInPartnerId: '2',
    };
    expect(allowedVendors(null, ids)).toEqual([]);
    expect(allowedVendors(makeConsent({ analytics: true, marketing: false }), ids)).toEqual([
      'gtm',
      'ga4',
    ]);
    expect(allowedVendors(makeConsent({ analytics: true, marketing: true }), {})).toEqual([]);
  });

  it('Consent Mode v2 starts all denied, then applies the stored choice', () => {
    const w: VendorWindow = {};
    initGoogleConsent(w, null);
    const first = Array.from(w.dataLayer![0] as ArrayLike<unknown>);
    expect(first[0]).toBe('consent');
    expect(first[1]).toBe('default');
    expect(first[2]).toMatchObject({
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied',
      wait_for_update: 500,
    });
    initGoogleConsent(w, makeConsent({ analytics: true, marketing: false }));
    const last = Array.from(w.dataLayer!.at(-1) as ArrayLike<unknown>);
    expect(last.slice(0, 2)).toEqual(['consent', 'update']);
    expect(last[2]).toMatchObject({ analytics_storage: 'granted', ad_storage: 'denied' });
    // Default is pushed once per page.
    const defaults = w.dataLayer!.filter(
      (e) => Array.from(e as ArrayLike<unknown>)[1] === 'default',
    );
    expect(defaults).toHaveLength(1);
  });

  it('forwards conversions only to consented, configured vendors', () => {
    const config: AnalyticsConfig = {
      ga4Id: 'G-X',
      googleAdsId: 'AW-1',
      metaPixelId: '1',
      linkedInPartnerId: '2',
      googleAdsConversions: parseConversionMap('{"payment_captured":"LBL","bogus":"x"}'),
      linkedInConversions: parseConversionMap('{"payment_captured":"999"}'),
      dev: false,
    };
    expect(config.googleAdsConversions).toEqual({ payment_captured: 'LBL' });
    const gtag = vi.fn();
    const fbq = vi.fn();
    const lintrk = vi.fn();
    const w: VendorWindow = { gtag, fbq: fbq as VendorWindow['fbq'], lintrk, dataLayer: [] };
    const props = { payment_id: 'pay_1', value_minor: 1250, currency: 'INR' };

    expect(forwardToVendors('payment_captured', props, { w, consent: null, config })).toEqual([]);
    expect(gtag).not.toHaveBeenCalled();

    const analyticsOnly = makeConsent({ analytics: true, marketing: false });
    expect(
      forwardToVendors('payment_captured', props, { w, consent: analyticsOnly, config }),
    ).toEqual(['ga4']);
    expect(fbq).not.toHaveBeenCalled();
    expect(gtag).toHaveBeenCalledWith(
      'event',
      'purchase',
      expect.objectContaining({ value: 12.5, currency: 'INR' }),
    );

    gtag.mockClear();
    const all = makeConsent({ analytics: true, marketing: true });
    const used = forwardToVendors('payment_captured', props, {
      w,
      consent: all,
      config,
      transactionId: 'pay_1',
    });
    expect(used).toEqual(['ga4', 'google_ads', 'meta', 'linkedin']);
    expect(gtag).toHaveBeenCalledWith(
      'event',
      'conversion',
      expect.objectContaining({ send_to: 'AW-1/LBL' }),
    );
    expect(fbq).toHaveBeenCalledWith(
      'track',
      'Purchase',
      { value: 12.5, currency: 'INR' },
      {
        eventID: 'payment_captured:pay_1',
      },
    );
    expect(lintrk).toHaveBeenCalledWith('track', { conversion_id: 999 });
  });
});

describe('declarative click tracking', () => {
  /** Tiny element tree: each node knows its attributes and parent. */
  class El implements ClickElement {
    constructor(
      private readonly attrs: Record<string, string>,
      private readonly parent: El | null = null,
    ) {}
    getAttribute(n: string) {
      return this.attrs[n] ?? null;
    }
    closest(sel: string): ClickElement | null {
      const attr = sel === '[data-event]' ? 'data-event' : sel === 'a[href]' ? 'href' : null;
      if (attr && this.getAttribute(attr) !== null) return this;
      return this.parent ? this.parent.closest(sel) : null;
    }
  }
  const el = (attrs: Record<string, string>, parent: El | null = null) => new El(attrs, parent);

  it('reads data-event + data-event-props and adds the redacted href', () => {
    const a = el({
      href: '/login?next=/app',
      'data-event': 'cta_click',
      'data-event-props': '{"cta":"hero_start","placement":"hero"}',
    });
    const span = el({}, a);
    expect(resolveClick(span, 'site.test')).toEqual({
      name: 'cta_click',
      props: { cta: 'hero_start', placement: 'hero', href: '/login' },
    });
  });

  it('marketing markup: clicks use data-event, pricing_view is an impression', () => {
    expect(markup('cta_click', { cta: 'hero_start' })).toEqual({
      'data-event': 'cta_click',
      'data-event-props': '{"cta":"hero_start"}',
    });
    const view = markup('pricing_view', { placement: 'pricing_page' });
    expect(view).toEqual({
      'data-event-view': 'pricing_view',
      'data-event-view-props': '{"placement":"pricing_page"}',
    });
    // An impression marker is not a click target…
    expect(resolveClick(el(view), 'site.test')).toBeNull();
    // …it resolves through the view path, with props intact.
    expect(resolveView(el(view))).toEqual({
      name: 'pricing_view',
      props: { placement: 'pricing_page' },
    });
    expect(resolveView(el({ 'data-event-view': 'payment_captured' }))).toBeNull();
    expect(resolveView(el({ 'data-event-view': 'nope' }))).toBeNull();
  });

  it('ignores unknown and server-only names', () => {
    expect(resolveClick(el({ 'data-event': 'made_up' }), 'site.test')).toBeNull();
    expect(resolveClick(el({ 'data-event': 'payment_captured' }), 'site.test')).toBeNull();
  });

  it('survives bad JSON and drops PII props before anything is stored', () => {
    expect(
      resolveClick(el({ 'data-event': 'faq_expand', 'data-event-props': '{oops' }), 'x.test'),
    ).toEqual({ name: 'faq_expand', props: {} });
    const hit = resolveClick(
      el({
        'data-event': 'contact_click',
        'data-event-props':
          '{"channel":"email","placement":"jane@clinic.com","phone":"+91 98765 43210"}',
      }),
      'site.test',
    )!;
    expect(sanitizeEventProperties(hit.name, hit.props).properties).toEqual({ channel: 'email' });
    saveConsent({ analytics: true, marketing: false });
    track(hit.name, hit.props);
    expect(queued()[0]!.properties).toEqual({ channel: 'email' });
  });

  it('auto-detects outbound links (host only) and contact links', () => {
    expect(
      resolveClick(el({ href: 'https://www.partner.example/path?q=secret' }), 'site.test'),
    ).toEqual({ name: 'outbound_click', props: { host: 'partner.example' } });
    expect(resolveClick(el({ href: 'mailto:hello@site.test' }), 'site.test')).toEqual({
      name: 'contact_click',
      props: { channel: 'email' },
    });
    expect(resolveClick(el({ href: '/pricing' }), 'site.test')).toBeNull();
  });
});
