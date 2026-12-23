'use client';
/**
 * Payment helpers shared by the case "Pay" page and Billing (plan payments).
 *
 * Razorpay Standard Checkout on the web: checkout.js is loaded on demand (the earlier app
 * `app/shop/checkout/checkout-client.tsx` loadRazorpayScript), options come from
 * the payment intent's clientPayload (never secrets), and EVERY exit of the
 * sheet is settled against the server first (the earlier app "settledByWebhook", same as the
 * app's lib/payments.ts settleCheckout).
 */
import type { Me, PaymentDto } from '@dd/shared';
import { palette } from '@dd/design-tokens';
import { track } from '@/lib/analytics';
import { api } from '@/lib/api/client';
import {
  paymentPhase,
  providerPath as providerPathOf,
  resolveCheckoutExit,
  type CheckoutOutcome,
  type CheckoutResolution,
} from './logic';

interface RazorpayInstance {
  open: () => void;
  on: (ev: string, cb: (e: { error?: { description?: string; code?: string } }) => void) => void;
}
declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => RazorpayInstance;
  }
}

let loading: Promise<boolean> | null = null;
export function loadRazorpay(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  loading ??= new Promise<boolean>((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.async = true;
    s.onload = () => resolve(!!window.Razorpay);
    s.onerror = () => {
      loading = null;
      resolve(false);
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** Opens checkout and resolves with how the sheet was closed. */
export async function openRazorpay(
  p: PaymentDto,
  me: Me | null,
  description: string,
): Promise<CheckoutOutcome> {
  const cp = p.clientPayload as {
    keyId?: string;
    orderId?: string;
    subscriptionId?: string;
    amount?: number;
    currency?: string;
  };
  if (!cp.keyId || (!cp.orderId && !cp.subscriptionId))
    return {
      kind: 'error',
      description: 'Checkout is not available right now. Try bank transfer.',
    };
  if (!(await loadRazorpay()))
    return {
      kind: 'error',
      description: 'Could not load the payment page. Check your connection.',
    };
  const phone = me?.identifiers.find((i) => i.type === 'PHONE')?.value;
  const email = me?.identifiers.find((i) => i.type === 'EMAIL')?.value;
  return new Promise<CheckoutOutcome>((resolve) => {
    let failure: { description?: string; code?: string } | null = null;
    let settled = false;
    const finish = (o: CheckoutOutcome) => {
      if (settled) return;
      settled = true;
      resolve(o);
    };
    const rzp = new window.Razorpay!({
      key: cp.keyId,
      ...(cp.orderId ? { order_id: cp.orderId } : {}),
      ...(cp.subscriptionId ? { subscription_id: cp.subscriptionId } : {}),
      amount: cp.amount ?? p.amountMinor,
      currency: cp.currency ?? p.currency,
      name: 'DentaCarve',
      description,
      prefill: { name: me?.name ?? undefined, email, contact: phone },
      notes: { paymentId: p.id },
      theme: { color: palette.forest700, backdrop_color: palette.forest950 },
      retry: { enabled: true },
      handler: (r: Record<string, string>) => finish({ kind: 'success', payload: r }),
      modal: {
        confirm_close: true,
        ondismiss: () =>
          finish(
            failure
              ? { kind: 'error', description: failure.description, code: failure.code }
              : { kind: 'dismissed' },
          ),
      },
    });
    rzp.on('payment.failed', (e) => {
      failure = { description: e.error?.description, code: e.error?.code };
    });
    rzp.open();
  });
}

async function fetchStatus(paymentId: string): Promise<string | null> {
  try {
    return (await api.payments.get(paymentId)).status;
  } catch {
    return null;
  }
}

/** Ask the server first, then confirm with the handler fields, then ask again if confirm failed. */
export async function settleCheckout(
  paymentId: string,
  outcome: CheckoutOutcome,
): Promise<CheckoutResolution> {
  const r = resolveCheckoutExit(outcome, await fetchStatus(paymentId));
  if (r.action !== 'confirm') return r;
  try {
    const confirmed = await api.payments.confirm(paymentId, { providerPayload: r.providerPayload });
    return paymentPhase(confirmed.status) === 'paid' ? { action: 'paid' } : { action: 'pending' };
  } catch {
    return paymentPhase(await fetchStatus(paymentId)) === 'paid'
      ? { action: 'paid' }
      : { action: 'pending' };
  }
}

export type PaymentPurpose = 'CASES' | 'SUBSCRIPTION' | 'CREDITS_TOPUP';

/** Analytics: checkout opened (ids, provider and amount only). */
export function trackPaymentStarted(p: PaymentDto, purpose?: PaymentPurpose) {
  track('payment_started', {
    payment_id: p.id,
    provider: p.provider.toLowerCase(),
    purpose: purpose ?? (p.caseIds.length ? 'CASES' : undefined),
    value_minor: p.amountMinor,
    currency: p.currency,
  });
}

/** True when the API runs with the local TEST provider (dev only). */
export const isTestProvider = (p: Pick<PaymentDto, 'provider'>) =>
  p.provider.toUpperCase() === 'TEST';

/** Provider the TEST payment stands in for (payments.routing picked e.g. STRIPE but it has no keys). */
export function simulatedProvider(
  p: Pick<PaymentDto, 'provider' | 'clientPayload'>,
): string | null {
  if (!isTestProvider(p)) return null;
  const s = (p.clientPayload as { simulates?: unknown }).simulates;
  return typeof s === 'string' && s ? s : null;
}

/**
 * Drive one payment intent to its next screen (case pay + plan payments):
 * TEST confirms at once, RAZORPAY opens checkout and settles, BANK_TRANSFER goes
 * to the details page. Returns where to navigate, or an error to show.
 */
export async function runPayment(
  p: PaymentDto,
  me: Me | null,
  description: string,
  query = '',
  purpose?: PaymentPurpose,
): Promise<{ href: string } | { error: string } | null> {
  const status = `/app/payments/${p.id}${query}`;
  trackPaymentStarted(p, purpose);
  switch (providerPathOf(p.provider)) {
    case 'test':
      await api.payments.confirm(p.id);
      return { href: status };
    case 'razorpay': {
      const r = await settleCheckout(p.id, await openRazorpay(p, me, description));
      if (r.action === 'paid' || r.action === 'pending') return { href: status };
      if (r.action === 'failed') return { error: r.message };
      return null;
    }
    case 'stripe': {
      // Hosted Stripe Checkout: it returns to /app/payments/:id?stripe=success&session_id=…
      // where PaymentStatus confirms (server re-reads the session; webhook settles otherwise).
      const url = (p.clientPayload as { checkoutUrl?: unknown }).checkoutUrl;
      if (typeof url !== 'string' || !/^https:\/\//.test(url))
        return { error: 'Card checkout could not be opened — try again.' };
      if (query) sessionStorage.setItem(`dd:payquery:${p.id}`, query);
      window.location.assign(url);
      return null;
    }
    case 'bank':
      return { href: `/app/payments/${p.id}/bank-transfer${query}` };
    default:
      return { error: `${p.provider} payments aren't supported on the web yet.` };
  }
}
