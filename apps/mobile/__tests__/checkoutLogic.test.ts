import type { NotificationPreferences } from '@dd/shared';
import {
  applyPrefChange,
  canEnableWhatsApp,
  methodLabel,
  onlineOptionLabel,
  simulatedProvider,
  stripeCheckoutOf,
  whatsappConsentCopy,
} from '../src/lib/checkoutLogic';
import { stripeReturn } from '../src/lib/paymentState';

const stripePayload = {
  sessionId: 'cs_test_123',
  checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_123',
  successUrl:
    'https://app.example/app/payments/pay_1?stripe=success&session_id={CHECKOUT_SESSION_ID}',
  cancelUrl: 'https://app.example/app/payments/pay_1?stripe=cancel',
  publishableKey: 'pk_test_x',
};

describe('stripeCheckoutOf', () => {
  it('reads session id + checkout url from a STRIPE payment', () => {
    expect(stripeCheckoutOf({ provider: 'STRIPE', clientPayload: stripePayload })).toEqual({
      sessionId: 'cs_test_123',
      checkoutUrl: stripePayload.checkoutUrl,
    });
  });
  it('rejects other providers, missing fields and non-https urls', () => {
    expect(stripeCheckoutOf({ provider: 'RAZORPAY', clientPayload: stripePayload })).toBeNull();
    expect(
      stripeCheckoutOf({ provider: 'STRIPE', clientPayload: { sessionId: 'cs_1' } }),
    ).toBeNull();
    expect(
      stripeCheckoutOf({
        provider: 'STRIPE',
        clientPayload: { ...stripePayload, checkoutUrl: 'javascript:alert(1)' },
      }),
    ).toBeNull();
  });
});

describe('stripeReturn (WebView interception)', () => {
  it('detects the success and cancel return urls', () => {
    expect(
      stripeReturn('https://app.example/app/payments/pay_1?stripe=success&session_id=cs_test_123'),
    ).toEqual({ kind: 'success', sessionId: 'cs_test_123' });
    expect(stripeReturn('https://app.example/app/payments/pay_1?stripe=cancel')).toEqual({
      kind: 'cancel',
    });
    expect(stripeReturn('https://checkout.stripe.com/c/pay/cs_test_123')).toBeNull();
  });
});

describe('test-mode labels', () => {
  it('names the simulated provider', () => {
    const p = { provider: 'TEST', clientPayload: { testMode: true, simulates: 'STRIPE' } };
    expect(simulatedProvider(p)).toBe('STRIPE');
    expect(methodLabel(p)).toMatch(/Stripe.*test mode/);
    expect(simulatedProvider({ provider: 'TEST', clientPayload: { simulates: null } })).toBeNull();
    expect(
      simulatedProvider({ provider: 'STRIPE', clientPayload: { simulates: 'STRIPE' } }),
    ).toBeNull();
  });
  it('labels the online option from the route', () => {
    expect(onlineOptionLabel(null)).toEqual({ label: 'Card / UPI', testMode: false });
    const sim = onlineOptionLabel({
      provider: 'TEST',
      routedProvider: 'STRIPE',
      simulated: true,
      bankTransfer: true,
    });
    expect(sim.testMode).toBe(true);
    expect(sim.label).toMatch(/test mode$/);
    const live = onlineOptionLabel({
      provider: 'RAZORPAY',
      routedProvider: 'RAZORPAY',
      simulated: false,
      bankTransfer: true,
    });
    expect(live.testMode).toBe(false);
    expect(live.label).not.toMatch(/test mode/);
  });
});

describe('notification preferences', () => {
  const ok: NotificationPreferences = {
    push: true,
    email: true,
    whatsapp: false,
    whatsappAvailable: true,
    whatsappPhone: '+91•••••43210',
    whatsappBlockedReason: null,
  };
  const blocked: NotificationPreferences = {
    ...ok,
    whatsappAvailable: false,
    whatsappPhone: null,
    whatsappBlockedReason: 'Add and verify a mobile number.',
  };

  it('only allows WhatsApp when available with a verified phone', () => {
    expect(canEnableWhatsApp(ok)).toBe(true);
    expect(canEnableWhatsApp(blocked)).toBe(false);
  });
  it('applies changes optimistically but never turns on a blocked WhatsApp', () => {
    expect(applyPrefChange(ok, { whatsapp: true }).whatsapp).toBe(true);
    expect(applyPrefChange(blocked, { whatsapp: true }).whatsapp).toBe(false);
    expect(applyPrefChange(ok, { push: false })).toMatchObject({ push: false, email: true });
  });
  it('shows consent copy with the masked phone, or the blocked reason', () => {
    expect(whatsappConsentCopy(ok)).toBe(
      "We'll send case updates to +91•••••43210 on WhatsApp. You can turn this off any time.",
    );
    expect(whatsappConsentCopy(blocked)).toBe('Add and verify a mobile number.');
  });
});
