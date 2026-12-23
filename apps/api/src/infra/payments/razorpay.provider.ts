/**
 * Razorpay (UPI, cards incl. international, net banking). Adapted from the earlier app
 * lib/razorpay.ts + lib/razorpay-api.ts, with these rules:
 *  - checkout signature compared with timingSafeEqual;
 *  - amounts are already minor units;
 *  - webhooks verified on the exact raw body; event id idempotency is the
 *    caller's job (WebhookEvent table).
 * Multi-currency: INR always; other currencies only when the account has
 * international payments on (RAZORPAY_INTERNATIONAL=true).
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { providerBillingInterval } from '@dd/shared';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { AppError } from '../../common/app-error';
import {
  type CreatedPayment,
  type CreatePaymentInput,
  type PaymentProvider,
  type ProviderPaymentEvent,
} from './payment-provider';

/** Currencies Razorpay settles with standard 2-decimal (or 0-decimal JPY) minor units. */
export const RAZORPAY_INTERNATIONAL_CURRENCIES = [
  'USD',
  'EUR',
  'GBP',
  'AUD',
  'CAD',
  'SGD',
  'AED',
  'SAR',
  'QAR',
  'CHF',
  'NZD',
  'HKD',
  'MYR',
  'THB',
  'ZAR',
  'SEK',
  'DKK',
  'NOK',
  'JPY',
];

export function safeEqualHex(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** HMAC_SHA256(order_id|payment_id, key_secret) — checkout handler signature. */
export function razorpayCheckoutSignature(
  orderId: string,
  paymentId: string,
  secret: string,
): string {
  return createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

/** HMAC_SHA256(payment_id|subscription_id, key_secret) — subscription checkout signature. */
export function razorpaySubscriptionSignature(
  paymentId: string,
  subscriptionId: string,
  secret: string,
): string {
  return createHmac('sha256', secret).update(`${paymentId}|${subscriptionId}`).digest('hex');
}

export function razorpayWebhookSignature(rawBody: string, secret: string): string {
  return createHmac('sha256', secret).update(rawBody).digest('hex');
}

interface RzpWebhookBody {
  event: string;
  payload?: {
    payment?: {
      entity?: {
        id: string;
        order_id?: string;
        amount: number;
        currency: string;
        status: string;
        method?: string;
      };
    };
    refund?: {
      entity?: { id: string; payment_id: string; amount: number; currency: string; status: string };
    };
    subscription?: { entity?: { id: string; status: string; notes?: Record<string, string> } };
  };
}

@Injectable()
export class RazorpayProvider implements PaymentProvider {
  readonly code = 'RAZORPAY' as const;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  isConfigured(): boolean {
    return Boolean(this.config.RAZORPAY_KEY_ID && this.config.RAZORPAY_KEY_SECRET);
  }

  isWebhookConfigured(): boolean {
    return Boolean(this.config.RAZORPAY_WEBHOOK_SECRET);
  }

  supportsCurrency(currency: string): boolean {
    return (
      currency === 'INR' ||
      (this.config.RAZORPAY_INTERNATIONAL && RAZORPAY_INTERNATIONAL_CURRENCIES.includes(currency))
    );
  }

  private auth(): string {
    if (!this.isConfigured())
      throw new AppError('SERVICE_UNAVAILABLE', 'Razorpay is not configured');
    return Buffer.from(
      `${this.config.RAZORPAY_KEY_ID}:${this.config.RAZORPAY_KEY_SECRET}`,
    ).toString('base64');
  }

  private async api<T>(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ): Promise<T> {
    const res = await fetch(`https://api.razorpay.com/v1${path}`, {
      method,
      signal: AbortSignal.timeout(10_000),
      headers: {
        'content-type': 'application/json',
        authorization: `Basic ${this.auth()}`,
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new AppError(
        'SERVICE_UNAVAILABLE',
        `Razorpay ${method} ${path.split('/')[1]} failed (${res.status})`,
        {
          provider: text.slice(0, 300),
        },
      );
    }
    return (await res.json()) as T;
  }

  async createPayment(input: CreatePaymentInput): Promise<CreatedPayment> {
    if (!this.supportsCurrency(input.currency))
      throw new AppError(
        'UNPROCESSABLE',
        `Razorpay cannot charge ${input.currency} on this account`,
      );
    const order = await this.api<{ id: string; amount: number; currency: string }>(
      'POST',
      '/orders',
      {
        amount: input.amountMinor,
        currency: input.currency,
        receipt: input.paymentId,
        notes: { paymentId: input.paymentId, ...input.notes },
      },
    );
    if (order.amount !== input.amountMinor || order.currency !== input.currency)
      throw new AppError('INTERNAL', 'Razorpay order amount mismatch');
    return {
      provider: this.code,
      providerOrderId: order.id,
      clientPayload: {
        keyId: this.config.RAZORPAY_KEY_ID,
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
      },
    };
  }

  /** Order checkout {razorpay_order_id, razorpay_payment_id, razorpay_signature} or subscription checkout {razorpay_subscription_id, ...}. */
  verifyClientConfirmation(payload: Record<string, string>): boolean {
    const secret = this.config.RAZORPAY_KEY_SECRET;
    const {
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: sig,
    } = payload;
    const subId = payload.razorpay_subscription_id;
    if (!secret || !paymentId || !sig) return false;
    if (subId) return safeEqualHex(razorpaySubscriptionSignature(paymentId, subId, secret), sig);
    if (!orderId) return false;
    return safeEqualHex(razorpayCheckoutSignature(orderId, paymentId, secret), sig);
  }

  /** Pass the EXACT raw body — any re-serialisation breaks the signature. */
  parseWebhook(
    rawBody: string,
    headers: Record<string, string | undefined>,
  ): ProviderPaymentEvent | null {
    const secret = this.config.RAZORPAY_WEBHOOK_SECRET;
    const signature = headers['x-razorpay-signature'];
    if (!secret || !signature) return null;
    if (!safeEqualHex(razorpayWebhookSignature(rawBody, secret), signature)) return null;
    let body: RzpWebhookBody;
    try {
      body = JSON.parse(rawBody) as RzpWebhookBody;
    } catch {
      return null;
    }
    const p = body.payload?.payment?.entity;
    const r = body.payload?.refund?.entity;
    const s = body.payload?.subscription?.entity;
    const status: ProviderPaymentEvent['status'] = body.event.startsWith('refund.')
      ? r?.status === 'processed'
        ? 'REFUNDED'
        : 'OTHER'
      : p?.status === 'captured'
        ? 'CAPTURED'
        : p?.status === 'authorized'
          ? 'AUTHORIZED'
          : p?.status === 'failed'
            ? 'FAILED'
            : p?.status === 'refunded'
              ? 'REFUNDED'
              : 'OTHER';
    return {
      provider: this.code,
      type: body.event,
      eventId:
        headers['x-razorpay-event-id'] ??
        `sha256:${createHash('sha256').update(rawBody).digest('hex')}`,
      providerPaymentId: p?.id ?? r?.payment_id,
      providerOrderId: p?.order_id,
      amountMinor: r ? r.amount : p?.amount,
      currency: r ? r.currency : p?.currency,
      providerRefundId: r?.id,
      providerSubscriptionId: s?.id,
      subscriptionStatus: s?.status,
      status,
      raw: body,
    };
  }

  async refund(input: {
    providerPaymentId: string;
    amountMinor: number;
    reason: string;
    refundId: string;
  }): Promise<{ providerRefundId: string; status: 'PROCESSED' | 'PENDING' }> {
    const r = await this.api<{ id: string; status: string }>(
      'POST',
      `/payments/${encodeURIComponent(input.providerPaymentId)}/refund`,
      {
        amount: input.amountMinor,
        speed: 'normal',
        receipt: input.refundId,
        notes: { refundId: input.refundId, reason: input.reason.slice(0, 250) },
      },
    );
    return { providerRefundId: r.id, status: r.status === 'processed' ? 'PROCESSED' : 'PENDING' };
  }

  /** Server-side re-read of an order (trust the order, not the client). */
  async fetchOrder(orderId: string): Promise<{
    id: string;
    amount: number;
    amount_paid: number;
    currency: string;
    receipt: string | null;
    status: string;
    notes: unknown;
  }> {
    return this.api('GET', `/orders/${encodeURIComponent(orderId)}`);
  }

  async fetchOrderCaptures(providerOrderId: string) {
    const r = await this.api<{
      items: { id: string; amount: number; currency: string; status: string; method?: string }[];
    }>('GET', `/orders/${encodeURIComponent(providerOrderId)}/payments`);
    return r.items
      .filter((p) => p.status === 'captured')
      .map((p) => ({
        providerPaymentId: p.id,
        amountMinor: p.amount,
        currency: p.currency,
        method: p.method,
      }));
  }

  async createSubscription(input: {
    subscriptionId: string;
    providerPlanId: string;
    totalCount: number;
    notes?: Record<string, string>;
  }): Promise<{ providerSubscriptionId: string; clientPayload: Record<string, unknown> }> {
    const s = await this.api<{ id: string; short_url?: string }>('POST', '/subscriptions', {
      plan_id: input.providerPlanId,
      total_count: input.totalCount,
      customer_notify: 1,
      notes: { subscriptionId: input.subscriptionId, ...input.notes },
    });
    return {
      providerSubscriptionId: s.id,
      clientPayload: {
        keyId: this.config.RAZORPAY_KEY_ID,
        subscriptionId: s.id,
        shortUrl: s.short_url ?? null,
      },
    };
  }

  /** Razorpay plan: monthly with interval 1 / 6, or yearly (see providerBillingInterval). */
  async createRecurringPlan(input: {
    planCode: string;
    name: string;
    amountMinor: number;
    currency: string;
    /** Plan.period: MONTH | HALF_YEAR | YEAR. */
    period: string;
  }): Promise<{ providerPlanId: string }> {
    const interval = providerBillingInterval(input.period).razorpay;
    const plan = await this.api<{ id: string }>('POST', '/plans', {
      period: interval.period,
      interval: interval.interval,
      item: { name: input.name, amount: input.amountMinor, currency: input.currency },
      notes: { planCode: input.planCode },
    });
    return { providerPlanId: plan.id };
  }

  async cancelSubscription(providerSubscriptionId: string, atCycleEnd: boolean): Promise<void> {
    await this.api('POST', `/subscriptions/${encodeURIComponent(providerSubscriptionId)}/cancel`, {
      cancel_at_cycle_end: atCycleEnd ? 1 : 0,
    });
  }
}
