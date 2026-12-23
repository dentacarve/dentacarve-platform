/**
 * Pure glue between a PaymentDto and the app's checkout UI (Phase 4: Stripe +
 * provider routing). No native imports, so it is unit tested in node
 * (__tests__/checkoutLogic.test.ts).
 */
import type { NotificationPreferences, PaymentDto, PaymentRouteResponse } from '@dd/shared';
import { providerLabel, providerPath } from './paymentState';
import { t } from '../i18n/core';

export interface StripeCheckout {
  sessionId: string;
  checkoutUrl: string;
}

/** Stripe Checkout fields from clientPayload; null when the payload is incomplete. */
export function stripeCheckoutOf(
  p: Pick<PaymentDto, 'provider' | 'clientPayload'>,
): StripeCheckout | null {
  if (providerPath(p.provider) !== 'stripe') return null;
  const cp = p.clientPayload as { sessionId?: unknown; checkoutUrl?: unknown };
  if (typeof cp.sessionId !== 'string' || typeof cp.checkoutUrl !== 'string') return null;
  if (!/^https:\/\//.test(cp.checkoutUrl)) return null;
  return { sessionId: cp.sessionId, checkoutUrl: cp.checkoutUrl };
}

/** Provider the TEST provider stands in for (clientPayload.simulates), if any. */
export function simulatedProvider(
  p: Pick<PaymentDto, 'provider' | 'clientPayload'>,
): string | null {
  if (providerPath(p.provider) !== 'test') return null;
  const s = (p.clientPayload as { simulates?: unknown }).simulates;
  return typeof s === 'string' && s ? s : null;
}

/**
 * Label of the "online" pay option, from the router's answer when we have it
 * ("Card (Stripe)", "Card (Stripe) — test mode"), else the generic label.
 */
export function onlineOptionLabel(route: PaymentRouteResponse | null | undefined): {
  label: string;
  testMode: boolean;
} {
  if (!route) return { label: t('payments.option.cardUpi'), testMode: false };
  const routed = route.simulated ? route.routedProvider : route.provider;
  if (routed === 'BANK_TRANSFER')
    return { label: t('payments.option.bankTransfer'), testMode: false };
  const base = routed === 'TEST' ? t('payments.option.testPayment') : providerLabel(routed);
  return {
    label: route.simulated ? t('payments.option.testMode', { label: base }) : base,
    testMode: route.simulated || routed === 'TEST',
  };
}

/** "Method" row on the status screen. */
export function methodLabel(p: Pick<PaymentDto, 'provider' | 'clientPayload'>): string {
  const sim = simulatedProvider(p);
  if (sim) return t('payments.option.testMode', { label: providerLabel(sim) });
  return providerLabel(p.provider);
}

/** Optimistic update of the preferences screen before the server answers. */
export function applyPrefChange(
  prefs: NotificationPreferences,
  change: Partial<Pick<NotificationPreferences, 'push' | 'email' | 'whatsapp'>>,
): NotificationPreferences {
  const next = { ...prefs, ...change };
  if (change.whatsapp && !canEnableWhatsApp(prefs)) next.whatsapp = prefs.whatsapp;
  return next;
}

export function canEnableWhatsApp(p: NotificationPreferences): boolean {
  return p.whatsappAvailable && !!p.whatsappPhone && !p.whatsappBlockedReason;
}

/** Consent copy shown under the WhatsApp toggle. */
export function whatsappConsentCopy(p: NotificationPreferences): string {
  if (p.whatsappBlockedReason) return p.whatsappBlockedReason;
  return t('account.notifications.whatsappConsent', {
    phone: p.whatsappPhone ?? t('account.notifications.yourVerifiedMobile'),
  });
}
