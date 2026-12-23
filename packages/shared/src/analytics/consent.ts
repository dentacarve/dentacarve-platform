/**
 * Cookie / tracking consent model shared by the web banner and the app's
 * Privacy toggle. Stored on the device with a version: bumping
 * CONSENT_VERSION (new vendor, new purpose) shows the banner again.
 *
 * Purposes:
 *  - necessary  : always on (session, CSRF, the consent choice itself);
 *  - analytics  : first-party events (/v1/events) + GA4 measurement;
 *  - marketing  : ad tags (Google Ads, Meta Pixel, LinkedIn Insight) and
 *                 click ids (gclid / fbclid / msclkid / li_fat_id).
 *
 * Google Consent Mode v2 starts every signal at "denied" and is only updated
 * from a stored choice.
 */
import { z } from 'zod';

export const CONSENT_VERSION = '2026-12-14';
export const CONSENT_STORAGE_KEY = 'df_consent';

export const StoredConsentSchema = z.object({
  v: z.string().max(32),
  analytics: z.boolean(),
  marketing: z.boolean(),
  /** ISO time the choice was made. */
  at: z.string().max(40),
});
export type StoredConsent = z.infer<typeof StoredConsentSchema>;

export function makeConsent(
  choice: { analytics: boolean; marketing: boolean },
  at = new Date(),
): StoredConsent {
  return {
    v: CONSENT_VERSION,
    analytics: choice.analytics,
    marketing: choice.marketing,
    at: at.toISOString(),
  };
}

/** Parse a stored choice. Null when missing, corrupt or from an older version (ask again). */
export function readConsent(raw: string | null | undefined): StoredConsent | null {
  if (!raw) return null;
  try {
    const r = StoredConsentSchema.safeParse(JSON.parse(raw));
    if (!r.success || r.data.v !== CONSENT_VERSION) return null;
    return r.data;
  } catch {
    return null;
  }
}

export type ConsentSignal = 'granted' | 'denied';
export interface GoogleConsentState {
  ad_storage: ConsentSignal;
  ad_user_data: ConsentSignal;
  ad_personalization: ConsentSignal;
  analytics_storage: ConsentSignal;
  functionality_storage: ConsentSignal;
  personalization_storage: ConsentSignal;
  security_storage: ConsentSignal;
}

/** Google Consent Mode v2 state for a choice (no choice → everything optional denied). */
export function googleConsentState(c: StoredConsent | null): GoogleConsentState {
  const a: ConsentSignal = c?.analytics ? 'granted' : 'denied';
  const m: ConsentSignal = c?.marketing ? 'granted' : 'denied';
  return {
    ad_storage: m,
    ad_user_data: m,
    ad_personalization: m,
    analytics_storage: a,
    functionality_storage: 'granted',
    personalization_storage: 'denied',
    security_storage: 'granted',
  };
}

export interface VendorIds {
  gtmId?: string | null;
  ga4Id?: string | null;
  googleAdsId?: string | null;
  metaPixelId?: string | null;
  linkedInPartnerId?: string | null;
}

export type Vendor = 'gtm' | 'ga4' | 'google_ads' | 'meta' | 'linkedin';

/**
 * Which third-party tags may load. A vendor needs BOTH its env id and the
 * consent purpose it serves; without a stored choice nothing loads.
 * GTM is a container that may fire ad tags, so it needs analytics consent and
 * relies on Consent Mode for the ad tags inside it.
 */
export function allowedVendors(c: StoredConsent | null, ids: VendorIds): Vendor[] {
  if (!c) return [];
  const out: Vendor[] = [];
  const has = (v?: string | null) => typeof v === 'string' && v.trim().length > 0;
  if (c.analytics && has(ids.gtmId)) out.push('gtm');
  if (c.analytics && has(ids.ga4Id)) out.push('ga4');
  if (c.marketing && has(ids.googleAdsId)) out.push('google_ads');
  if (c.marketing && has(ids.metaPixelId)) out.push('meta');
  if (c.marketing && has(ids.linkedInPartnerId)) out.push('linkedin');
  return out;
}

/** ConsentRecord kinds used for these purposes (POST /v1/me/consents, append-only). */
export const CONSENT_RECORD_KINDS = { analytics: 'ANALYTICS', marketing: 'ADVERTISING' } as const;
