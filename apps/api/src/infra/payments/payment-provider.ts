/**
 * Payment seam: Razorpay, Stripe (Phase 4), bank transfer and the local Test provider.
 * Which one takes a payment is decided by the payments.routing setting (PaymentsService.route).
 * Rules carried from the earlier app payments:
 *  - amounts are INTEGER MINOR UNITS end to end;
 *  - WHAT was bought and HOW MUCH is re-read from the order we created
 *    server-side, never trusted from the client payload;
 *  - webhooks are verified on the exact raw body with a timing-safe compare
 *    and applied idempotently (BR-04);
 *  - captured-but-unmatched money is recorded as an ORPHANED payment for an
 *    admin worklist, never silently dropped (the earlier app lib/payment-orphan.ts).
 */
export type PaymentProviderCode = 'TEST' | 'RAZORPAY' | 'STRIPE' | 'BANK_TRANSFER';

export interface CreatePaymentInput {
  /** Our Payment.id — sent as the provider receipt for reconciliation. */
  paymentId: string;
  amountMinor: number;
  currency: string;
  notes?: Record<string, string>;
  /** Line description shown on hosted checkout pages (no PHI). */
  description?: string;
  /**
   * Recurring checkout (Stripe Checkout mode=subscription): the provider creates the
   * subscription when the first payment succeeds; the webhook links it to our row.
   */
  recurring?: { providerPlanId: string; subscriptionId: string };
}

export interface CreatedPayment {
  provider: PaymentProviderCode;
  providerOrderId?: string;
  /** What the client needs to open checkout / show instructions. Never secrets. */
  clientPayload: Record<string, unknown>;
}

export interface ProviderPaymentEvent {
  provider: PaymentProviderCode;
  /** e.g. payment.captured, payment.failed, refund.processed, subscription.charged */
  type: string;
  /** Provider event id for idempotency (header, else a hash of the raw body). */
  eventId: string;
  /** Subscription events. */
  providerSubscriptionId?: string;
  /** subscription.charged for a later period (never settles an open first/change payment). */
  renewal?: boolean;
  subscriptionStatus?: string;
  /** Refund events. */
  providerRefundId?: string;
  providerPaymentId?: string;
  providerOrderId?: string;
  amountMinor?: number;
  currency?: string;
  status: 'CAPTURED' | 'AUTHORIZED' | 'FAILED' | 'REFUNDED' | 'OTHER';
  raw: unknown;
}

export interface PaymentProvider {
  readonly code: PaymentProviderCode;
  isConfigured(): boolean;
  createPayment(input: CreatePaymentInput): Promise<CreatedPayment>;
  /** Verify the client-side confirmation (e.g. Razorpay checkout signature). */
  verifyClientConfirmation(payload: Record<string, string>): boolean;
  /** Verify + parse a webhook. Returns null when the signature is invalid. */
  parseWebhook(
    rawBody: string,
    headers: Record<string, string | undefined>,
  ): ProviderPaymentEvent | null;
  /** Webhooks can be verified (secret present) even if API keys are not. */
  isWebhookConfigured?(): boolean;
  /** Currencies this provider can charge (null = any). */
  supportsCurrency?(currency: string): boolean;
  refund?(input: {
    providerPaymentId: string;
    amountMinor: number;
    reason: string;
    /** Our Refund.id — sent as receipt/notes for reconciliation and idempotency. */
    refundId: string;
  }): Promise<{ providerRefundId: string; status: 'PROCESSED' | 'PENDING' }>;
  /** Orphan recovery: captured payments for one of our orders. */
  fetchOrderCaptures?(providerOrderId: string): Promise<
    {
      providerPaymentId: string;
      amountMinor: number;
      currency: string;
      method?: string;
      /** Checkout that started a provider subscription (Stripe mode=subscription). */
      providerSubscriptionId?: string;
    }[]
  >;
  /** Provider starts subscriptions from a checkout (CreatePaymentInput.recurring), e.g. Stripe. */
  readonly recurringViaCheckout?: boolean;
  /** Recurring billing created up-front (Razorpay subscriptions). */
  createSubscription?(input: {
    subscriptionId: string;
    providerPlanId: string;
    totalCount: number;
    notes?: Record<string, string>;
  }): Promise<{ providerSubscriptionId: string; clientPayload: Record<string, unknown> }>;
  cancelSubscription?(providerSubscriptionId: string, atCycleEnd: boolean): Promise<void>;
  /**
   * Create the provider-side recurring plan / price for one of our plans in one
   * currency (Razorpay plan, Stripe recurring price).
   */
  createRecurringPlan?(input: {
    planCode: string;
    name: string;
    amountMinor: number;
    currency: string;
    /** Plan.period: MONTH | HALF_YEAR | YEAR. */
    period: string;
  }): Promise<{ providerPlanId: string }>;
}

export const PAYMENT_PROVIDERS = Symbol('PAYMENT_PROVIDERS');
