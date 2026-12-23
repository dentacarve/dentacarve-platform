/**
 * Analytics event catalogue (web, app and server share this one file).
 *
 * the earlier app lesson (lib/analytics.ts): one grep-able source of truth for
 * event names and property shapes, the same names on every platform so a
 * funnel never differs because of instrumentation. DentaCarve adds what the earlier app
 * lacked: a per-event property WHITELIST enforced on the client AND at ingest,
 * so personal data cannot ride along. the earlier app deliberately snapshotted the user's
 * name + phone into every event; here events carry ids only (never patient
 * refs, names, emails, phones, case notes or free text).
 *
 * Rules:
 *  - Unknown keys are stripped. A known key whose value fails its schema is
 *    dropped (the event still lands). Strings that look like an email or a
 *    phone number are dropped whatever the key.
 *  - `serverOnly` events are conversions emitted by the API from the real
 *    business code path (the source of truth). Clients may mirror them to ad
 *    tags (GA4 / Ads / Meta / LinkedIn) but /v1/events refuses them.
 *  - Bump ANALYTICS_CATALOGUE_VERSION when a property changes meaning; every
 *    stored row records the version it was validated against.
 */
import { z } from 'zod';

export const ANALYTICS_CATALOGUE_VERSION = 1;

export const AnalyticsCategorySchema = z.enum([
  'MARKETING',
  'NAVIGATION',
  'AUTH',
  'ORDER',
  'DESIGN',
  'PAYMENT',
  'DELIVERY',
  'INTEGRATION',
  'OPERATIONS',
]);
export type AnalyticsCategory = z.infer<typeof AnalyticsCategorySchema>;

export const AnalyticsSourceSchema = z.enum(['web', 'ios', 'android', 'server']);
export type AnalyticsSource = z.infer<typeof AnalyticsSourceSchema>;

export type EmittedFrom = 'web' | 'mobile' | 'server';

// ── Safe property primitives ─────────────────────────────────────────────
// Nothing free-text: codes, ids, enums, numbers, booleans and redacted paths.

/** Database id (cuid) or similar opaque id. Never a human reference. */
const id = z
  .string()
  .min(1)
  .max(40)
  .regex(/^[A-Za-z0-9_-]+$/);
/** Machine code / slug: case type, tier, plan, CTA name, placement… */
const code = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_.:-]+$/);
/** A path (already redacted by redactPath before it gets here). */
const path = z
  .string()
  .max(300)
  .regex(/^\/[A-Za-z0-9_\-./:]*$/);
const host = z
  .string()
  .max(120)
  .regex(/^[a-z0-9.-]+$/i);
const currency = z.string().regex(/^[A-Z]{3}$/);
const minor = z.number().int().min(0).max(1_000_000_000);
const count = z.number().int().min(0).max(100_000);
const country = z.string().regex(/^[A-Z]{2}$/);
const platform = z.enum(['web', 'ios', 'android']);

const money = { value_minor: minor, currency };

// ── Catalogue ────────────────────────────────────────────────────────────

export interface EventDefinition<S extends z.ZodRawShape = z.ZodRawShape> {
  category: AnalyticsCategory;
  /** When it fires (docs + admin explorer tooltip). */
  when: string;
  emittedBy: readonly EmittedFrom[];
  /** Whitelisted properties (all optional: missing/invalid values are dropped, never fatal). */
  props: S;
  /** Emitted only by the API; /v1/events refuses it from clients. */
  serverOnly?: boolean;
  /** A conversion worth mapping in GA4 / Google Ads / Meta / LinkedIn. */
  conversion?: boolean;
  /** Third-party (GA4) event name when it differs (GA4 recommended events). */
  ga4Name?: string;
}

const def = <S extends z.ZodRawShape>(d: EventDefinition<S>) => d;

export const ANALYTICS_EVENTS = {
  // ── Marketing (public site) ──
  page_view: def({
    category: 'NAVIGATION',
    when: 'Route change on web / screen focus in the app',
    emittedBy: ['web', 'mobile'],
    props: { path, screen: code, referrer_host: host, title_key: code },
  }),
  cta_click: def({
    category: 'MARKETING',
    when: 'Click on an element marked data-event="cta_click" (hero, nav, pricing CTAs)',
    emittedBy: ['web'],
    props: { cta: code, placement: code, href: path, plan: code },
  }),
  pricing_view: def({
    category: 'MARKETING',
    when: 'Pricing section/page seen or a plan card opened',
    emittedBy: ['web', 'mobile'],
    props: { plan: code, placement: code, currency },
  }),
  contact_click: def({
    category: 'MARKETING',
    when: 'Click on a contact channel (email, phone, WhatsApp, form)',
    emittedBy: ['web'],
    props: { channel: z.enum(['email', 'phone', 'whatsapp', 'form', 'chat']), placement: code },
  }),
  outbound_click: def({
    category: 'MARKETING',
    when: 'Click on a link to another site',
    emittedBy: ['web'],
    props: { host, cta: code, placement: code },
  }),
  faq_expand: def({
    category: 'MARKETING',
    when: 'An FAQ item is opened',
    emittedBy: ['web'],
    props: { faq: code, placement: code },
  }),

  // ── Auth ──
  otp_requested: def({
    category: 'AUTH',
    when: 'Sign-in code requested',
    emittedBy: ['web', 'mobile'],
    props: {
      identifier_type: z.enum(['PHONE', 'EMAIL']),
      channel: z.enum(['SMS', 'EMAIL', 'WHATSAPP']),
      country,
      resend: z.boolean(),
    },
  }),
  login_success: def({
    category: 'AUTH',
    when: 'OTP verified and a session created (API)',
    emittedBy: ['server'],
    serverOnly: true,
    props: { identifier_type: z.enum(['PHONE', 'EMAIL']), is_new_user: z.boolean(), platform },
    ga4Name: 'login',
  }),
  signup_completed: def({
    category: 'AUTH',
    when: 'First OTP verify created the account (API)',
    emittedBy: ['server'],
    serverOnly: true,
    conversion: true,
    props: { identifier_type: z.enum(['PHONE', 'EMAIL']), country, platform },
    ga4Name: 'sign_up',
  }),

  // ── Order funnel ──
  order_started: def({
    category: 'ORDER',
    when: 'New order form opened / draft case created',
    emittedBy: ['web', 'mobile'],
    props: { case_id: id, case_type: code, tier: code, entry: code },
    ga4Name: 'begin_checkout',
  }),
  scan_uploaded: def({
    category: 'ORDER',
    when: 'An input file finished uploading',
    emittedBy: ['web', 'mobile'],
    props: {
      case_id: id,
      slot: code,
      file_ext: z
        .string()
        .max(10)
        .regex(/^[a-z0-9]+$/),
      size_mb: z.number().min(0).max(100_000),
    },
  }),
  scan_check_result: def({
    category: 'ORDER',
    when: 'The automatic scan pre-check result is shown',
    emittedBy: ['web', 'mobile'],
    props: { case_id: id, verdict: z.enum(['OK', 'WARN', 'BLOCK', 'PENDING']), issues: count },
  }),
  order_submitted: def({
    category: 'ORDER',
    when: 'Case submitted for design (API, after the price check)',
    emittedBy: ['server'],
    serverOnly: true,
    conversion: true,
    props: {
      case_id: id,
      case_type: code,
      tier: code,
      teeth: count,
      first_order: z.boolean(),
      ...money,
    },
  }),

  // ── Design review ──
  design_preview_viewed: def({
    category: 'DESIGN',
    when: 'Customer opened the 3D design preview',
    emittedBy: ['web', 'mobile'],
    props: { case_id: id, version: count },
  }),
  design_approved: def({
    category: 'DESIGN',
    when: 'Customer approved a design version (API)',
    emittedBy: ['server'],
    serverOnly: true,
    conversion: true,
    props: { case_id: id, version: count, revisions: count },
  }),
  changes_requested: def({
    category: 'DESIGN',
    when: 'Customer requested changes to a design version (API)',
    emittedBy: ['server'],
    serverOnly: true,
    props: { case_id: id, version: count, categories: count, pins: count },
  }),

  // ── Payment ──
  payment_started: def({
    category: 'PAYMENT',
    when: 'Checkout opened (provider sheet / bank transfer)',
    emittedBy: ['web', 'mobile'],
    props: {
      payment_id: id,
      provider: code,
      purpose: z.enum(['CASES', 'SUBSCRIPTION', 'CREDITS_TOPUP']),
      ...money,
    },
    ga4Name: 'add_payment_info',
  }),
  payment_captured: def({
    category: 'PAYMENT',
    when: 'Payment captured (webhook / return / bank verification / orphan sweep — API)',
    emittedBy: ['server'],
    serverOnly: true,
    conversion: true,
    props: { payment_id: id, provider: code, method: code, purpose: code, ...money },
    ga4Name: 'purchase',
  }),
  credits_topup_purchased: def({
    category: 'PAYMENT',
    when: 'A credit top-up payment was captured (API)',
    emittedBy: ['server'],
    serverOnly: true,
    conversion: true,
    props: { payment_id: id, pack: code, ...money },
  }),
  plan_subscribed: def({
    category: 'PAYMENT',
    when: 'A plan became active (first payment captured or free plan — API)',
    emittedBy: ['server'],
    serverOnly: true,
    conversion: true,
    props: { plan: code, period: code, ...money },
  }),
  plan_cancelled: def({
    category: 'PAYMENT',
    when: 'A plan was cancelled now or at period end (API)',
    emittedBy: ['server'],
    serverOnly: true,
    props: { plan: code, immediate: z.boolean() },
  }),

  // ── Delivery ──
  files_downloaded: def({
    category: 'DELIVERY',
    when: 'Final design files were handed out (bundle or single file — API)',
    emittedBy: ['server'],
    serverOnly: true,
    conversion: true,
    props: { case_id: id, mode: z.enum(['bundle', 'single']), files: count, file_kind: code },
  }),

  // ── Integrations ──
  scanner_connected: def({
    category: 'INTEGRATION',
    when: 'A scanner portal account was connected (API: OAuth callback or direct connect)',
    emittedBy: ['server'],
    serverOnly: true,
    conversion: true,
    props: { vendor: code },
  }),
  whatsapp_intake_draft: def({
    category: 'INTEGRATION',
    when: 'A WhatsApp message created a draft order (API)',
    emittedBy: ['server'],
    serverOnly: true,
    props: { case_id: id, media: count },
  }),

  // ── Operations (designer / admin) ──
  designer_case_opened: def({
    category: 'OPERATIONS',
    when: 'A designer opened a case in the workspace',
    emittedBy: ['web'],
    props: { case_id: id, status: code },
  }),
  admin_export: def({
    category: 'OPERATIONS',
    when: 'An admin exported a report or the analytics events CSV',
    emittedBy: ['web'],
    props: { report: code, format: z.enum(['csv', 'pdf']) },
  }),
} as const;

export type AnalyticsEventName = keyof typeof ANALYTICS_EVENTS;
export type AnalyticsEventProps<N extends AnalyticsEventName> = Partial<
  z.infer<z.ZodObject<(typeof ANALYTICS_EVENTS)[N]['props']>>
>;

export const ANALYTICS_EVENT_NAMES = Object.keys(ANALYTICS_EVENTS) as AnalyticsEventName[];
export const AnalyticsEventNameSchema = z.enum(
  ANALYTICS_EVENT_NAMES as [AnalyticsEventName, ...AnalyticsEventName[]],
);

export function isAnalyticsEventName(name: unknown): name is AnalyticsEventName {
  return typeof name === 'string' && Object.prototype.hasOwnProperty.call(ANALYTICS_EVENTS, name);
}

export function eventDefinition(name: AnalyticsEventName): EventDefinition {
  return ANALYTICS_EVENTS[name] as EventDefinition;
}

/** Names a client (web / app) may send to /v1/events. */
export const CLIENT_EVENT_NAMES = ANALYTICS_EVENT_NAMES.filter(
  (n) => !(ANALYTICS_EVENTS[n] as EventDefinition).serverOnly,
);

/** Marketing-site events accepted without a session. */
export const ANONYMOUS_EVENT_NAMES: readonly AnalyticsEventName[] = [
  'page_view',
  'cta_click',
  'pricing_view',
  'contact_click',
  'outbound_click',
  'faq_expand',
  'otp_requested',
];

// ── PII guard + property sanitiser ───────────────────────────────────────

const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
/** 8+ digits once separators are removed (phone numbers, card numbers…). */
const LONG_DIGITS_RE = /\d{8,}/;

/** True when a string value looks like personal data (email / phone-like digit run). */
export function looksLikePii(value: string): boolean {
  return EMAIL_RE.test(value) || LONG_DIGITS_RE.test(value.replace(/[\s\-().+]/g, ''));
}

export interface SanitizedProps {
  properties: Record<string, string | number | boolean>;
  /** Keys removed (unknown, invalid or PII-looking). Never their values. */
  dropped: string[];
}

/**
 * Keep only whitelisted, valid, non-PII properties for `name`. Never throws.
 * Values are validated one by one so a single bad value doesn't lose the event.
 */
export function sanitizeEventProperties(
  name: AnalyticsEventName,
  input: Record<string, unknown> | null | undefined,
): SanitizedProps {
  const shape = (ANALYTICS_EVENTS[name] as EventDefinition).props;
  const properties: Record<string, string | number | boolean> = {};
  const dropped: string[] = [];
  if (!input || typeof input !== 'object') return { properties, dropped };
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null) continue;
    const schema = Object.prototype.hasOwnProperty.call(shape, key) ? shape[key] : undefined;
    if (!schema) {
      dropped.push(key);
      continue;
    }
    if (typeof value === 'string' && looksLikePii(value)) {
      dropped.push(key);
      continue;
    }
    const r = schema.safeParse(value);
    if (r.success && ['string', 'number', 'boolean'].includes(typeof r.data))
      properties[key] = r.data as string | number | boolean;
    else dropped.push(key);
  }
  return { properties, dropped };
}

// ── Wire format: POST /v1/events ─────────────────────────────────────────

export const MAX_EVENTS_PER_BATCH = 50;

export const ConsentFlagsSchema = z.object({
  analytics: z.boolean(),
  marketing: z.boolean(),
});
export type ConsentFlags = z.infer<typeof ConsentFlagsSchema>;

export const ClientEventSchema = z.object({
  /** Client-generated unique id (dedupe: a retried batch never double-counts). */
  id: z
    .string()
    .min(8)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/),
  name: z.string().min(1).max(64),
  properties: z.record(z.unknown()).optional(),
  /** ISO time the user did the thing (not when the batch was flushed). */
  occurredAt: z.string().datetime(),
  /** Redacted path or screen name the event happened on. */
  path: z.string().max(300).optional(),
});
export type ClientEvent = z.infer<typeof ClientEventSchema>;

export const TouchSchema = z.object({
  source: z.string().max(100).optional(),
  medium: z.string().max(100).optional(),
  campaign: z.string().max(150).optional(),
  term: z.string().max(150).optional(),
  content: z.string().max(150).optional(),
  /** Click ids — dropped by the API unless consent.marketing is true. */
  gclid: z.string().max(200).optional(),
  fbclid: z.string().max(200).optional(),
  msclkid: z.string().max(200).optional(),
  li_fat_id: z.string().max(200).optional(),
  referrerHost: z.string().max(120).optional(),
  landingPath: z.string().max(300).optional(),
  at: z.string().datetime().optional(),
});
export type Touch = z.infer<typeof TouchSchema>;

export const SessionMetaSchema = z.object({
  /** Session-level touch (this visit's landing URL / referrer). */
  touch: TouchSchema.optional(),
  /** Visitor-level first and last non-direct touch, kept on the device. */
  firstTouch: TouchSchema.optional(),
  lastTouch: TouchSchema.optional(),
  ua: z
    .object({
      browser: z.string().max(40).optional(),
      os: z.string().max(40).optional(),
      device: z.enum(['mobile', 'tablet', 'desktop']).optional(),
    })
    .optional(),
  appVersion: z.string().max(40).optional(),
  locale: z.string().max(20).optional(),
});
export type SessionMeta = z.infer<typeof SessionMetaSchema>;

export const IngestEventsRequestSchema = z.object({
  /** Server-issued session id (returned by the previous batch); absent → a new session. */
  sessionId: z.string().max(40).optional(),
  /** Device-stable random visitor id (no PII), so first-touch survives across sessions. */
  anonymousId: z
    .string()
    .min(8)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/),
  platform: z.enum(['web', 'ios', 'android']),
  consent: ConsentFlagsSchema,
  events: z.array(ClientEventSchema).min(1).max(MAX_EVENTS_PER_BATCH),
  meta: SessionMetaSchema.optional(),
});
export type IngestEventsRequest = z.infer<typeof IngestEventsRequestSchema>;

export const IngestEventsResponseSchema = z.object({
  sessionId: z.string().nullable(),
  accepted: z.number().int(),
  rejected: z.number().int(),
});
export type IngestEventsResponse = z.infer<typeof IngestEventsResponseSchema>;
