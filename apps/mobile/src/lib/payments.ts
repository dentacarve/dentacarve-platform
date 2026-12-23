import type { Me, PaymentDto } from '@dd/shared';
import { api } from './api';
import { mmkv } from './storage';
import type { RazorpayCheckoutOptions } from '../components/payment/RazorpayWebCheckout';
import {
  paymentPhase,
  resolveCheckoutExit,
  type CheckoutOutcome,
  type CheckoutResolution,
} from './paymentState';
import { t } from '../i18n/core';

/**
 * Open payment intents per case, remembered on the device. The API has no
 * customer "open payment for this case" lookup yet, so after a reload the app
 * still finds the bank transfer it is waiting on (and reuses its reference
 * instead of starting a second transfer — the earlier app in-flight guard).
 */
const KEY = 'payments.open.v1';
type Entry = { paymentId: string; provider: string; at: number };

function readAll(): Record<string, Entry> {
  try {
    return JSON.parse(mmkv.getString(KEY) ?? '{}') as Record<string, Entry>;
  } catch {
    return {};
  }
}

export const openPayments = {
  get(subject: string): Entry | null {
    return readAll()[subject] ?? null;
  },
  set(subject: string, p: Pick<PaymentDto, 'id' | 'provider'>) {
    const all = readAll();
    all[subject] = { paymentId: p.id, provider: p.provider, at: Date.now() };
    mmkv.set(KEY, JSON.stringify(all));
  },
  clear(subject: string) {
    const all = readAll();
    delete all[subject];
    mmkv.set(KEY, JSON.stringify(all));
  },
};

/** Razorpay options from the payment intent's clientPayload (never secrets). */
export function razorpayOptionsFor(
  p: PaymentDto,
  me: Me | null,
  description: string,
): RazorpayCheckoutOptions | null {
  const cp = p.clientPayload as {
    keyId?: string;
    orderId?: string;
    subscriptionId?: string;
    amount?: number;
    currency?: string;
  };
  if (!cp.keyId || (!cp.orderId && !cp.subscriptionId)) return null;
  const phone = me?.identifiers.find((i) => i.type === 'PHONE')?.value;
  const email = me?.identifiers.find((i) => i.type === 'EMAIL')?.value;
  return {
    key: cp.keyId,
    ...(cp.orderId ? { order_id: cp.orderId } : {}),
    ...(cp.subscriptionId ? { subscription_id: cp.subscriptionId } : {}),
    amount: cp.amount ?? p.amountMinor,
    currency: cp.currency ?? p.currency,
    name: 'DentaCarve',
    description,
    prefill: { name: me?.name ?? undefined, email, contact: phone },
    notes: { paymentId: p.id },
  };
}

/** Server truth for a payment; null on a network error (caller keeps polling). */
export async function fetchPaymentStatus(paymentId: string): Promise<string | null> {
  try {
    return (await api().payments.get(paymentId)).status;
  } catch {
    return null;
  }
}

/** Same wording as the shared resolveCheckoutExit, in the active language. */
function checkoutFailureMessage(outcome: CheckoutOutcome): string {
  const d = outcome.kind === 'error' ? (outcome.description ?? '').trim() : '';
  if (d) return t('payments.failed.withReason', { reason: d });
  const code = outcome.kind === 'error' ? outcome.code : undefined;
  return code != null ? t('payments.failed.withCode', { code }) : t('payments.failed.generic');
}

/**
 * After the checkout sheet closes, however it closed: ask the server first,
 * then confirm with the handler fields, then ask the server again if the
 * confirm call itself failed (the earlier app "settledByWebhook" on every exit).
 */
export async function settleCheckout(
  paymentId: string,
  outcome: CheckoutOutcome,
): Promise<CheckoutResolution> {
  const before = await fetchPaymentStatus(paymentId);
  const r = resolveCheckoutExit(outcome, before);
  if (r.action === 'failed') return { action: 'failed', message: checkoutFailureMessage(outcome) };
  if (r.action !== 'confirm') return r;
  try {
    const confirmed = await api().payments.confirm(paymentId, {
      providerPayload: r.providerPayload,
    });
    return paymentPhase(confirmed.status) === 'paid' ? { action: 'paid' } : { action: 'pending' };
  } catch {
    const after = await fetchPaymentStatus(paymentId);
    if (paymentPhase(after) === 'paid') return { action: 'paid' };
    // The money may have moved; the webhook / orphan recovery will settle it.
    return { action: 'pending' };
  }
}

/**
 * Stripe Checkout closed (Phase 4). Ask the server first; on a success return
 * confirm with the session id — the API re-reads the session and captures
 * only if Stripe says it is paid. Anything unclear is "pending": the Stripe
 * webhook settles it, and the status screen keeps polling.
 */
export async function settleStripe(
  paymentId: string,
  exit: { kind: 'success'; sessionId: string } | { kind: 'cancel' },
): Promise<'paid' | 'pending' | 'cancelled'> {
  const before = paymentPhase(await fetchPaymentStatus(paymentId));
  if (before === 'paid') return 'paid';
  if (before === 'verifying') return 'pending';
  if (exit.kind === 'cancel') return 'cancelled';
  try {
    const p = await api().payments.confirm(paymentId, {
      providerPayload: { stripe_session_id: exit.sessionId },
    });
    return paymentPhase(p.status) === 'paid' ? 'paid' : 'pending';
  } catch {
    return paymentPhase(await fetchPaymentStatus(paymentId)) === 'paid' ? 'paid' : 'pending';
  }
}
