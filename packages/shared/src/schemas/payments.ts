import { z } from 'zod';
import { SETTINGS } from '../settings-registry';

/** Providers behind the PaymentProvider seam. TEST exists only outside production. */
export const PAYMENT_PROVIDER_CODES = ['TEST', 'RAZORPAY', 'STRIPE', 'BANK_TRANSFER'] as const;
export const PaymentProviderCodeSchema = z.enum(PAYMENT_PROVIDER_CODES);
export type PaymentProviderCode = z.infer<typeof PaymentProviderCodeSchema>;

/** POST /v1/payments — pay one or more APPROVED (awaiting payment) cases of one organisation (FR-111). */
export const CreatePaymentRequestSchema = z.object({
  caseIds: z.array(z.string()).min(1).max(50),
  /**
   * Omit to let the router pick (payments.routing: e.g. INR -> Razorpay, else Stripe;
   * TEST locally when the routed provider has no keys).
   */
  provider: PaymentProviderCodeSchema.optional(),
});
export type CreatePaymentRequest = z.infer<typeof CreatePaymentRequestSchema>;

export const PaymentDtoSchema = z.object({
  id: z.string(),
  provider: z.string(),
  /** CREATED | PENDING | VERIFYING | CAPTURED | FAILED | REFUNDED | ORPHANED */
  status: z.string(),
  amountMinor: z.number().int(),
  currency: z.string(),
  caseIds: z.array(z.string()),
  /** What the app needs to open checkout (Razorpay keyId/orderId) or show instructions. Never secrets. */
  clientPayload: z.record(z.unknown()),
  createdAt: z.string().datetime(),
  confirmedAt: z.string().datetime().nullable(),
});
export type PaymentDto = z.infer<typeof PaymentDtoSchema>;

/**
 * POST /v1/payments/:id/confirm
 *  - TEST: no payload; marks the payment captured (local/dev only).
 *  - RAZORPAY: checkout handler fields {razorpay_order_id, razorpay_payment_id, razorpay_signature}.
 *  - STRIPE: {stripe_session_id} after returning from Stripe Checkout; the server re-reads
 *    the Checkout Session (never trusts the redirect) and captures when it is paid.
 *  - BANK_TRANSFER: {reference} (UTR / SWIFT ref) -> finance verifies.
 */
export const ConfirmPaymentRequestSchema = z.object({
  providerPayload: z.record(z.string()).optional(),
  reference: z.string().trim().min(4).max(64).optional(),
});
export type ConfirmPaymentRequest = z.infer<typeof ConfirmPaymentRequestSchema>;

// ── Phase 4: payments-messaging ──

/** GET /v1/payments/route?currency= — which provider the router picks for this org + currency. */
export const PaymentRouteQuerySchema = z.object({
  currency: z.string().regex(/^[A-Z]{3}$/),
});
export const PaymentRouteResponseSchema = z.object({
  /** Provider a new payment will use (what the pay sheet should present). */
  provider: PaymentProviderCodeSchema,
  /** What payments.routing chose before the local TEST fallback (e.g. STRIPE simulated by TEST). */
  routedProvider: PaymentProviderCodeSchema,
  /** True when TEST stands in for the routed provider (local / no keys). */
  simulated: z.boolean(),
  /** Bank transfer is offered next to the online provider. */
  bankTransfer: z.boolean(),
});
export type PaymentRouteResponse = z.infer<typeof PaymentRouteResponseSchema>;

/**
 * POST /v1/admin/payments/route-preview — admin "which provider would each
 * currency use right now, and why", for the saved payments.routing or an
 * unsaved draft of it. Same decision as GET /v1/payments/route.
 */
export const PaymentRoutePreviewRequestSchema = z.object({
  currencies: z
    .array(z.string().regex(/^[A-Z]{3}$/))
    .min(1)
    .max(12),
  /** Org country the rules see (ISO-3166 alpha-2); omit for "no country". */
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .optional(),
  /** Unsaved payments.routing value to preview; omit to use the saved (global/country) one. */
  routing: SETTINGS['payments.routing'].schema.optional(),
});
export type PaymentRoutePreviewRequest = z.infer<typeof PaymentRoutePreviewRequestSchema>;

export const PaymentRouteExplanationSchema = PaymentRouteResponseSchema.extend({
  currency: z.string(),
  /** Index into routing.rules of the rule that matched; null = defaultProvider. */
  matchedRule: z.number().int().nullable(),
  checks: z.object({
    /** Keys for the routed provider are present on the API. */
    configured: z.boolean(),
    /** The routed provider can charge this currency. */
    supportsCurrency: z.boolean(),
    /** The routed provider is switched on in payments.methods. */
    enabled: z.boolean(),
  }),
  /** Plain-English why, e.g. "Rule 1 (INR) → Razorpay; no keys, so the test provider stands in." */
  reason: z.string(),
});
export type PaymentRouteExplanation = z.infer<typeof PaymentRouteExplanationSchema>;

export const PaymentRoutePreviewResponseSchema = z.object({
  /** PAYMENT_PROVIDER env forces one provider for every payment (rules ignored). */
  forcedProvider: PaymentProviderCodeSchema.nullable(),
  production: z.boolean(),
  items: z.array(PaymentRouteExplanationSchema),
});
export type PaymentRoutePreviewResponse = z.infer<typeof PaymentRoutePreviewResponseSchema>;

/**
 * Stripe Checkout clientPayload (PaymentDto.clientPayload when provider = STRIPE):
 * open checkoutUrl in the browser / an in-app web view; on return call confirm with
 * {providerPayload: {stripe_session_id: sessionId}}.
 */
export const StripeClientPayloadSchema = z.object({
  sessionId: z.string(),
  checkoutUrl: z.string().url(),
  publishableKey: z.string().nullable().optional(),
  successUrl: z.string(),
  cancelUrl: z.string(),
});
export type StripeClientPayload = z.infer<typeof StripeClientPayloadSchema>;
