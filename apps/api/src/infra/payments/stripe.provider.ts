/**
 * Stripe (Phase 4) — hosted Checkout Sessions for one-off payments (cases,
 * credit top-ups, prorated plan changes) and Checkout in subscription mode for
 * plans that carry a Stripe price id (Plan.providerPlanIds.STRIPE[currency]).
 *
 * Plain HTTPS + form encoding (no SDK) like the Razorpay provider, so unit
 * tests mock `fetch` and switching on is env-only (STRIPE_SECRET_KEY,
 * STRIPE_WEBHOOK_SECRET). The API version is pinned so payload shapes
 * (invoice.payment_intent, invoice.subscription) don't drift.
 *
 * Same rules as Razorpay (the earlier app payments lessons):
 *  - amounts are integer minor units end to end; the session amount is checked
 *    against ours before the customer ever sees checkout;
 *  - the return redirect is never trusted: confirm re-reads the session
 *    server-side (the earlier app PhonePe redirect -> S2S status check);
 *  - webhooks are verified on the exact raw body (Stripe-Signature: t + v1
 *    HMAC-SHA256, 5-minute tolerance, timing-safe) and applied idempotently by
 *    event id (WebhookEvent table, caller's job).
 *
 * Stripe India is invite-only for new accounts: run Stripe on a non-Indian
 * entity for international currencies and keep INR on Razorpay (payments.routing).
 */
import { createHmac } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { providerBillingInterval } from '@dd/shared';
import { AppError } from '../../common/app-error';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import {
  type CreatedPayment,
  type CreatePaymentInput,
  type PaymentProvider,
  type ProviderPaymentEvent,
} from './payment-provider';
import { safeEqualHex } from './razorpay.provider';

export const STRIPE_API = 'https://api.stripe.com/v1';
export const STRIPE_API_VERSION = '2024-06-20';
/** Stripe's default tolerance for webhook timestamps (replay protection). */
export const STRIPE_SIGNATURE_TOLERANCE_SECONDS = 300;

/** Stripe's application/x-www-form-urlencoded with bracketed nesting (a[b][0][c]=v). */
export function stripeForm(obj: Record<string, unknown>): string {
  const out: string[] = [];
  const walk = (prefix: string, v: unknown) => {
    if (v === undefined || v === null) return;
    if (Array.isArray(v)) v.forEach((x, i) => walk(`${prefix}[${i}]`, x));
    else if (typeof v === 'object')
      for (const [k, x] of Object.entries(v as Record<string, unknown>))
        walk(prefix ? `${prefix}[${k}]` : k, x);
    else out.push(`${encodeURIComponent(prefix)}=${encodeURIComponent(String(v))}`);
  };
  walk('', obj);
  return out.join('&');
}

/** HMAC-SHA256 of "<t>.<rawBody>" with the endpoint signing secret (hex). */
export function stripeSignature(rawBody: string, timestamp: number, secret: string): string {
  return createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
}

/** Verify a Stripe-Signature header ("t=…,v1=…[,v1=…]"). */
export function verifyStripeSignature(
  rawBody: string,
  header: string | undefined,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = STRIPE_SIGNATURE_TOLERANCE_SECONDS,
): boolean {
  if (!header || !secret) return false;
  let t: number | null = null;
  const v1: string[] = [];
  for (const part of header.split(',')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k === 't' && /^\d+$/.test(v)) t = Number(v);
    else if (k === 'v1') v1.push(v);
  }
  if (t === null || v1.length === 0) return false;
  if (Math.abs(nowSeconds - t) > toleranceSeconds) return false;
  const expected = stripeSignature(rawBody, t, secret);
  return v1.some((s) => safeEqualHex(expected, s));
}

interface StripeSession {
  id: string;
  object: 'checkout.session';
  mode: 'payment' | 'subscription' | 'setup';
  url?: string | null;
  status?: string;
  payment_status: 'paid' | 'unpaid' | 'no_payment_required';
  amount_total: number | null;
  currency: string | null;
  client_reference_id?: string | null;
  payment_intent?: string | null;
  invoice?: string | null;
  subscription?: string | null;
  metadata?: Record<string, string>;
}

interface StripeEventBody {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' ? v : undefined);
const cur = (v: unknown): string | undefined => str(v)?.toUpperCase();

@Injectable()
export class StripeProvider implements PaymentProvider {
  readonly code = 'STRIPE' as const;
  readonly recurringViaCheckout = true;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  isConfigured(): boolean {
    return Boolean(this.config.STRIPE_SECRET_KEY);
  }

  isWebhookConfigured(): boolean {
    return Boolean(this.config.STRIPE_WEBHOOK_SECRET);
  }

  /** Stripe charges 135+ currencies; which ones we route to it is payments.routing's job. */
  supportsCurrency(currency: string): boolean {
    return /^[A-Z]{3}$/.test(currency);
  }

  private async api<T>(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    body?: Record<string, unknown>,
    idempotencyKey?: string,
  ): Promise<T> {
    if (!this.isConfigured()) throw new AppError('SERVICE_UNAVAILABLE', 'Stripe is not configured');
    const res = await fetch(`${STRIPE_API}${path}`, {
      method,
      signal: AbortSignal.timeout(10_000),
      headers: {
        authorization: `Bearer ${this.config.STRIPE_SECRET_KEY}`,
        'stripe-version': STRIPE_API_VERSION,
        ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
        ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
      },
      body: body ? stripeForm(body) : undefined,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new AppError(
        'SERVICE_UNAVAILABLE',
        `Stripe ${method} ${path.split('/')[1]} failed (${res.status})`,
        { provider: text.slice(0, 300) },
      );
    }
    return (await res.json()) as T;
  }

  private returnUrls(paymentId: string): { successUrl: string; cancelUrl: string } {
    const base = this.config.PUBLIC_WEB_URL.replace(/\/+$/, '');
    const page = `${base}/app/payments/${encodeURIComponent(paymentId)}`;
    return {
      // Stripe substitutes {CHECKOUT_SESSION_ID}; the page calls confirm with it.
      successUrl: `${page}?stripe=success&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${page}?stripe=cancel`,
    };
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatedPayment> {
    const { successUrl, cancelUrl } = this.returnUrls(input.paymentId);
    const metadata = { paymentId: input.paymentId, ...input.notes };
    const common = {
      client_reference_id: input.paymentId,
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata,
    };
    const params: Record<string, unknown> = input.recurring
      ? {
          ...common,
          mode: 'subscription',
          line_items: [{ price: input.recurring.providerPlanId, quantity: 1 }],
          subscription_data: {
            metadata: {
              subscriptionId: input.recurring.subscriptionId,
              paymentId: input.paymentId,
            },
          },
        }
      : {
          ...common,
          mode: 'payment',
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: input.currency.toLowerCase(),
                unit_amount: input.amountMinor,
                product_data: { name: input.description ?? 'Dental CAD design service' },
              },
            },
          ],
          payment_intent_data: { metadata: { paymentId: input.paymentId } },
        };
    const s = await this.api<StripeSession>(
      'POST',
      '/checkout/sessions',
      params,
      `checkout_${input.paymentId}`,
    );
    // Never send a customer to a checkout that charges something else (e.g. a mis-set Stripe price).
    if (s.amount_total !== input.amountMinor || cur(s.currency) !== input.currency)
      throw new AppError('INTERNAL', 'Stripe checkout amount mismatch');
    if (!s.url) throw new AppError('INTERNAL', 'Stripe returned no checkout URL');
    return {
      provider: this.code,
      providerOrderId: s.id,
      clientPayload: {
        sessionId: s.id,
        checkoutUrl: s.url,
        publishableKey: this.config.STRIPE_PUBLISHABLE_KEY ?? null,
        successUrl,
        cancelUrl,
        amount: input.amountMinor,
        currency: input.currency,
      },
    };
  }

  /** Stripe has no client-side signature: confirm re-reads the session (fetchOrderCaptures). */
  verifyClientConfirmation(): boolean {
    return false;
  }

  async retrieveSession(sessionId: string): Promise<StripeSession> {
    return this.api<StripeSession>('GET', `/checkout/sessions/${encodeURIComponent(sessionId)}`);
  }

  /** Orphan recovery + confirm: the session is the "order"; paid -> one capture. */
  async fetchOrderCaptures(providerOrderId: string): Promise<
    {
      providerPaymentId: string;
      amountMinor: number;
      currency: string;
      method?: string;
      providerSubscriptionId?: string;
    }[]
  > {
    const s = await this.retrieveSession(providerOrderId);
    if (s.payment_status !== 'paid' || s.amount_total === null || !s.currency) return [];
    return [
      {
        providerPaymentId: s.payment_intent ?? s.invoice ?? s.id,
        amountMinor: s.amount_total,
        currency: s.currency.toUpperCase(),
        method: 'stripe',
        providerSubscriptionId: s.subscription ?? undefined,
      },
    ];
  }

  /** Pass the EXACT raw body — any re-serialisation breaks the signature. */
  parseWebhook(
    rawBody: string,
    headers: Record<string, string | undefined>,
  ): ProviderPaymentEvent | null {
    const secret = this.config.STRIPE_WEBHOOK_SECRET;
    if (!secret || !verifyStripeSignature(rawBody, headers['stripe-signature'], secret))
      return null;
    let body: StripeEventBody;
    try {
      body = JSON.parse(rawBody) as StripeEventBody;
    } catch {
      return null;
    }
    if (!body?.id || !body.type || !body.data?.object) return null;
    return { ...mapStripeEvent(body), provider: this.code, eventId: body.id, raw: body };
  }

  async refund(input: {
    providerPaymentId: string;
    amountMinor: number;
    reason: string;
    refundId: string;
  }): Promise<{ providerRefundId: string; status: 'PROCESSED' | 'PENDING' }> {
    let paymentIntent = input.providerPaymentId;
    if (paymentIntent.startsWith('in_')) {
      // Subscription first payments are recorded by invoice id.
      const inv = await this.api<{ payment_intent?: string | null }>(
        'GET',
        `/invoices/${encodeURIComponent(paymentIntent)}`,
      );
      if (!inv.payment_intent) throw new Error('Invoice has no payment to refund');
      paymentIntent = inv.payment_intent;
    }
    if (!paymentIntent.startsWith('pi_')) throw new Error('No Stripe payment intent to refund');
    const r = await this.api<{ id: string; status: string }>(
      'POST',
      '/refunds',
      {
        payment_intent: paymentIntent,
        amount: input.amountMinor,
        reason: 'requested_by_customer',
        metadata: { refundId: input.refundId, reason: input.reason.slice(0, 450) },
      },
      `refund_${input.refundId}`,
    );
    return { providerRefundId: r.id, status: r.status === 'succeeded' ? 'PROCESSED' : 'PENDING' };
  }

  /** Stripe recurring price (interval month x1 / x6, or year) with an inline product. */
  async createRecurringPlan(input: {
    planCode: string;
    name: string;
    amountMinor: number;
    currency: string;
    /** Plan.period: MONTH | HALF_YEAR | YEAR. */
    period: string;
  }): Promise<{ providerPlanId: string }> {
    const interval = providerBillingInterval(input.period).stripe;
    const price = await this.api<{ id: string }>(
      'POST',
      '/prices',
      {
        currency: input.currency.toLowerCase(),
        unit_amount: input.amountMinor,
        recurring: interval,
        product_data: { name: input.name, metadata: { planCode: input.planCode } },
        metadata: { planCode: input.planCode },
      },
      `price_${input.planCode}_${input.currency}_${input.amountMinor}_${input.period}`,
    );
    return { providerPlanId: price.id };
  }

  async cancelSubscription(providerSubscriptionId: string, atCycleEnd: boolean): Promise<void> {
    const path = `/subscriptions/${encodeURIComponent(providerSubscriptionId)}`;
    if (atCycleEnd) await this.api('POST', path, { cancel_at_period_end: true });
    else await this.api('DELETE', path);
  }
}

/**
 * Stripe event -> our normalised event vocabulary (the one PaymentsService
 * applies for every provider): payment.captured / payment.failed,
 * refund.processed / refund.failed, subscription.charged / .cancelled / .halted.
 * Anything else becomes "stripe.<type>" and is acknowledged + ignored.
 */
export function mapStripeEvent(
  body: StripeEventBody,
): Omit<ProviderPaymentEvent, 'provider' | 'eventId' | 'raw'> {
  const o = body.data.object;
  switch (body.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const paid = o.payment_status === 'paid';
      return {
        type: paid ? 'payment.captured' : 'payment.pending',
        status: paid ? 'CAPTURED' : 'OTHER',
        providerOrderId: str(o.id),
        providerPaymentId: str(o.payment_intent) ?? str(o.invoice) ?? str(o.id),
        providerSubscriptionId: str(o.subscription),
        amountMinor: num(o.amount_total),
        currency: cur(o.currency),
      };
    }
    case 'checkout.session.async_payment_failed':
    case 'checkout.session.expired':
      return { type: 'payment.failed', status: 'FAILED', providerOrderId: str(o.id) };
    case 'invoice.paid':
    case 'invoice.payment_succeeded': {
      // First invoices are settled by checkout.session.completed; renewals extend the period.
      if (o.billing_reason !== 'subscription_cycle' || !str(o.subscription))
        return { type: `stripe.${body.type}`, status: 'OTHER' };
      return {
        type: 'subscription.charged',
        status: 'CAPTURED',
        renewal: true,
        providerSubscriptionId: str(o.subscription),
        providerPaymentId: str(o.payment_intent) ?? str(o.id),
        amountMinor: num(o.amount_paid),
        currency: cur(o.currency),
      };
    }
    case 'customer.subscription.deleted':
      return {
        type: 'subscription.cancelled',
        status: 'OTHER',
        providerSubscriptionId: str(o.id),
        subscriptionStatus: str(o.status),
      };
    case 'customer.subscription.updated': {
      const s = str(o.status);
      return {
        type: s === 'past_due' || s === 'unpaid' ? 'subscription.halted' : 'subscription.updated',
        status: 'OTHER',
        providerSubscriptionId: str(o.id),
        subscriptionStatus: s,
      };
    }
    case 'refund.created':
    case 'refund.updated':
    case 'charge.refund.updated': {
      const s = str(o.status);
      return {
        type:
          s === 'succeeded'
            ? 'refund.processed'
            : s === 'failed' || s === 'canceled'
              ? 'refund.failed'
              : 'refund.pending',
        status: s === 'succeeded' ? 'REFUNDED' : 'OTHER',
        providerRefundId: str(o.id),
        providerPaymentId: str(o.payment_intent),
        amountMinor: num(o.amount),
        currency: cur(o.currency),
      };
    }
    default:
      return { type: `stripe.${body.type}`, status: 'OTHER' };
  }
}
