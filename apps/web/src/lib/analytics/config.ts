/**
 * Third-party tag ids for the web tracker, read from env in ONE place.
 *
 * Every id is a NEXT_PUBLIC_ var (inlined at build time, so each one must be
 * read with its literal name). Empty = that vendor is off; in development the
 * tracker logs to the console instead. No real ids exist yet.
 */
import type { AnalyticsEventName, VendorIds } from '@dd/shared';
import { isAnalyticsEventName } from '@dd/shared';

const env = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

/** `{"signup_completed":"AbC-123"}` → map of catalogue event → label/id. Bad JSON → empty. */
export function parseConversionMap(
  raw: string | undefined | null,
): Partial<Record<AnalyticsEventName, string>> {
  if (!raw || !raw.trim()) return {};
  try {
    const v = JSON.parse(raw) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out: Partial<Record<AnalyticsEventName, string>> = {};
    for (const [k, label] of Object.entries(v as Record<string, unknown>))
      if (isAnalyticsEventName(k) && (typeof label === 'string' || typeof label === 'number'))
        out[k] = String(label).trim();
    return out;
  } catch {
    return {};
  }
}

export interface AnalyticsConfig extends VendorIds {
  /** Google Ads conversion labels per catalogue event (send_to = `${googleAdsId}/${label}`). */
  googleAdsConversions: Partial<Record<AnalyticsEventName, string>>;
  /** LinkedIn conversion ids per catalogue event. */
  linkedInConversions: Partial<Record<AnalyticsEventName, string>>;
  dev: boolean;
}

export const ANALYTICS_CONFIG: AnalyticsConfig = {
  gtmId: env(process.env.NEXT_PUBLIC_GTM_ID),
  ga4Id: env(process.env.NEXT_PUBLIC_GA4_ID),
  googleAdsId: env(process.env.NEXT_PUBLIC_GOOGLE_ADS_ID),
  metaPixelId: env(process.env.NEXT_PUBLIC_META_PIXEL_ID),
  linkedInPartnerId: env(process.env.NEXT_PUBLIC_LINKEDIN_PARTNER_ID),
  googleAdsConversions: parseConversionMap(process.env.NEXT_PUBLIC_GOOGLE_ADS_CONVERSIONS),
  linkedInConversions: parseConversionMap(process.env.NEXT_PUBLIC_LINKEDIN_CONVERSIONS),
  dev: process.env.NODE_ENV !== 'production',
};

/** Same-origin ingest proxy (app/api/events/route.ts). */
export const EVENTS_ENDPOINT = '/api/events';
/** Flush cadence (the earlier app lib/analytics-session.ts: 10 s timer, 20-event batches). */
export const FLUSH_INTERVAL_MS = 10_000;
export const FLUSH_BATCH_SIZE = 20;
