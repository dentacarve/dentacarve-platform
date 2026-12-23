/**
 * Third-party tag plumbing: Google Consent Mode v2, the gtag / fbq / lintrk
 * stubs and the catalogue → vendor event mapping.
 *
 * Nothing here loads a script (<Analytics/> does, via next/script, only when
 * allowedVendors() says so). Every forward re-checks consent per vendor, so a
 * stub left on the page after consent is withdrawn receives nothing.
 * Only already-sanitised catalogue properties (ids, codes, numbers) are sent.
 */
import {
  allowedVendors,
  ANALYTICS_EVENTS,
  type AnalyticsEventName,
  type EventDefinition,
  googleConsentState,
  type StoredConsent,
  type Vendor,
} from '@dd/shared';
import { redactPath } from '@dd/shared';
import type { AnalyticsConfig } from './config';

type Fn = (...args: unknown[]) => void;
export interface VendorWindow {
  dataLayer?: unknown[];
  gtag?: Fn;
  fbq?: Fn & { callMethod?: Fn; queue?: unknown[]; loaded?: boolean; version?: string; push?: Fn };
  _fbq?: unknown;
  lintrk?: Fn & { q?: unknown[] };
  _linkedin_partner_id?: string;
  _linkedin_data_partner_ids?: string[];
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface Window extends VendorWindow {}
}

export type Props = Record<string, string | number | boolean>;

/**
 * Create the dataLayer + gtag stub and set Consent Mode v2 DEFAULT = denied for
 * everything optional, before any Google tag can run; then apply a stored
 * choice. Idempotent (the default is only pushed once per page).
 */
export function initGoogleConsent(w: VendorWindow, consent: StoredConsent | null): void {
  const first = !w.gtag;
  w.dataLayer = w.dataLayer || [];
  if (first) {
    const dl = w.dataLayer;
    // gtag must push the Arguments object itself (gtag.js / GTM read it that way).
    w.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      dl.push(arguments);
    };
    w.gtag('consent', 'default', { ...googleConsentState(null), wait_for_update: 500 });
    w.gtag('set', 'ads_data_redaction', true);
    w.gtag('set', 'url_passthrough', false);
  }
  if (consent) w.gtag!('consent', 'update', googleConsentState(consent));
}

/** Meta Pixel stub (the official snippet's queue, without the script tag). */
export function initMetaStub(w: VendorWindow, pixelId: string): void {
  if (w.fbq) return;
  const n = function (...args: unknown[]) {
    if (n.callMethod) n.callMethod(...args);
    else n.queue!.push(args);
  } as NonNullable<VendorWindow['fbq']>;
  n.push = n;
  n.loaded = true;
  n.version = '2.0';
  n.queue = [];
  w.fbq = n;
  w._fbq = n;
  n('consent', 'grant');
  n('init', pixelId);
}

/** LinkedIn Insight stub. */
export function initLinkedInStub(w: VendorWindow, partnerId: string): void {
  w._linkedin_partner_id = partnerId;
  w._linkedin_data_partner_ids = w._linkedin_data_partner_ids || [];
  if (!w._linkedin_data_partner_ids.includes(partnerId))
    w._linkedin_data_partner_ids.push(partnerId);
  if (w.lintrk) return;
  const l = function (a: unknown, b: unknown) {
    l.q!.push([a, b]);
  } as NonNullable<VendorWindow['lintrk']>;
  l.q = [];
  w.lintrk = l;
}

// ── catalogue → vendor mapping ──

/** Meta standard events (others are sent as custom events only when listed). */
const META_EVENTS: Partial<Record<AnalyticsEventName, { name: string; standard: boolean }>> = {
  page_view: { name: 'PageView', standard: true },
  pricing_view: { name: 'ViewContent', standard: true },
  contact_click: { name: 'Contact', standard: true },
  signup_completed: { name: 'Lead', standard: true },
  order_started: { name: 'InitiateCheckout', standard: true },
  payment_started: { name: 'AddPaymentInfo', standard: true },
  payment_captured: { name: 'Purchase', standard: true },
  plan_subscribed: { name: 'Subscribe', standard: true },
  order_submitted: { name: 'OrderSubmitted', standard: false },
  design_approved: { name: 'DesignApproved', standard: false },
};

const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'VND', 'CLP', 'ISK', 'UGX', 'XAF', 'XOF']);

/** value_minor + currency → { value, currency } in major units for ad platforms. */
export function moneyOf(p: Props): { value?: number; currency?: string } {
  const currency = typeof p.currency === 'string' ? p.currency : undefined;
  if (typeof p.value_minor !== 'number') return currency ? { currency } : {};
  const value = ZERO_DECIMAL.has(currency ?? '') ? p.value_minor : p.value_minor / 100;
  return { value, currency };
}

export interface ForwardContext {
  w: VendorWindow;
  consent: StoredConsent | null;
  config: AnalyticsConfig;
  /** Redacted page path / location for page_view. */
  page?: { path: string; location: string; referrer?: string | null };
  /** Transaction id for de-duplication on the ad side (payment / case id). */
  transactionId?: string;
}

/** Send one catalogue event to every vendor the visitor consented to. Returns the vendors used. */
export function forwardToVendors(name: AnalyticsEventName, props: Props, ctx: ForwardContext) {
  const { w, consent, config } = ctx;
  const allowed = new Set<Vendor>(allowedVendors(consent, config));
  const used: Vendor[] = [];
  const def = ANALYTICS_EVENTS[name] as EventDefinition;
  const money = moneyOf(props);

  if ((allowed.has('ga4') || allowed.has('google_ads') || allowed.has('gtm')) && w.gtag) {
    if (name === 'page_view') {
      if (ctx.page && allowed.has('ga4'))
        w.gtag('event', 'page_view', {
          page_path: ctx.page.path,
          page_location: ctx.page.location,
          page_title: ctx.page.path,
          ...(ctx.page.referrer ? { page_referrer: ctx.page.referrer } : {}),
          send_to: config.ga4Id,
        });
    } else if (allowed.has('ga4')) {
      w.gtag('event', def.ga4Name ?? name, {
        ...props,
        ...money,
        ...(ctx.transactionId ? { transaction_id: ctx.transactionId } : {}),
        send_to: config.ga4Id,
      });
    }
    if (allowed.has('ga4')) used.push('ga4');
    const label = config.googleAdsConversions[name];
    if (allowed.has('google_ads') && label) {
      w.gtag('event', 'conversion', {
        send_to: `${config.googleAdsId}/${label}`,
        ...money,
        ...(ctx.transactionId ? { transaction_id: ctx.transactionId } : {}),
      });
      used.push('google_ads');
    }
  }
  if (allowed.has('gtm') && w.dataLayer) {
    w.dataLayer.push({
      event: `df_${name}`,
      df_props: { ...props, ...money },
      ...(ctx.page ? { page_path: ctx.page.path } : {}),
    });
    used.push('gtm');
  }
  const meta = META_EVENTS[name];
  if (allowed.has('meta') && w.fbq && meta) {
    const data = money.value !== undefined ? money : {};
    const opts = ctx.transactionId ? { eventID: `${name}:${ctx.transactionId}` } : undefined;
    w.fbq(meta.standard ? 'track' : 'trackCustom', meta.name, data, ...(opts ? [opts] : []));
    used.push('meta');
  }
  const li = config.linkedInConversions[name];
  if (allowed.has('linkedin') && w.lintrk && li) {
    w.lintrk('track', { conversion_id: Number(li) || li });
    used.push('linkedin');
  }
  return used;
}

/** Apply the current choice to stubs already on the page (withdrawal: before the reload that removes them). */
export function applyVendorConsent(w: VendorWindow, consent: StoredConsent | null): void {
  w.gtag?.('consent', 'update', googleConsentState(consent));
  w.fbq?.('consent', consent?.marketing ? 'grant' : 'revoke');
}

/**
 * Bring the page's stubs in line with the current choice (called from
 * <Analytics/> whenever consent changes). `state` remembers what was already
 * initialised / loaded on this page. Returns revoked=true when a vendor whose
 * script already loaded is no longer allowed (the caller reloads the page).
 */
export function setupVendors(
  w: VendorWindow & { location: Pick<Location, 'pathname' | 'origin'> },
  consent: StoredConsent | null,
  allowed: Set<string>,
  state: Set<string>,
  cfg: AnalyticsConfig,
): { revoked: boolean } {
  if (cfg.gtmId || cfg.ga4Id || cfg.googleAdsId) initGoogleConsent(w, consent);
  if (allowed.has('gtm') && !state.has('gtm-start')) {
    state.add('gtm-start');
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  }
  if ((allowed.has('ga4') || allowed.has('google_ads')) && w.gtag) {
    if (!state.has('gtag-js')) {
      state.add('gtag-js');
      w.gtag('js', new Date());
    }
    if (allowed.has('ga4') && !state.has('ga4-config')) {
      state.add('ga4-config');
      // the earlier app pattern: no automatic page_view (it would carry the raw URL); <Analytics/> sends redacted ones.
      const path = redactPath(w.location.pathname);
      w.gtag('config', cfg.ga4Id, {
        send_page_view: false,
        page_path: path,
        page_location: `${w.location.origin}${path}`,
        page_title: path,
      });
    }
    if (allowed.has('google_ads') && !state.has('ads-config')) {
      state.add('ads-config');
      w.gtag('config', cfg.googleAdsId);
    }
  }
  if (allowed.has('meta') && cfg.metaPixelId) initMetaStub(w, cfg.metaPixelId);
  if (allowed.has('linkedin') && cfg.linkedInPartnerId) initLinkedInStub(w, cfg.linkedInPartnerId);
  applyVendorConsent(w, consent);
  if (
    cfg.dev &&
    consent &&
    !cfg.gtmId &&
    !cfg.ga4Id &&
    !cfg.googleAdsId &&
    !cfg.metaPixelId &&
    !cfg.linkedInPartnerId &&
    !state.has('dev-note')
  ) {
    state.add('dev-note');
    console.info('[analytics] no vendor ids configured: third-party tags off');
  }
  return {
    revoked: [...state].some((k) => k.startsWith('script:') && !allowed.has(k.slice(7))),
  };
}
