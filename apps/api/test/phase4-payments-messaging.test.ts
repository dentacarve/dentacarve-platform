/**
 * Phase 4 (payments-messaging) unit tests — no DB, no network: Stripe provider
 * with `fetch` mocked (checkout, amount guard, signature, event mapping,
 * refunds, session re-read), Meta WhatsApp client (template payload, media
 * host guard), webhook signatures, intake text parsing, shared return helpers.
 */
import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { providerLabel, providerPath, stripeReturn } from '@dd/shared';
import {
  mapStripeEvent,
  StripeProvider,
  stripeForm,
  stripeSignature,
  verifyStripeSignature,
} from '../src/infra/payments/stripe.provider';
import {
  LogWhatsAppClient,
  MetaWhatsAppClient,
  verifyWhatsAppSignature,
  waIdToE164,
} from '../src/infra/whatsapp/whatsapp-client';
import { extensionFor, parseCaseHints, pickSlot } from '../src/modules/whatsapp/intake-parse';
import { messagesOf } from '../src/modules/whatsapp/whatsapp-intake.service';
import { type AppConfig } from '../src/config/config.module';

const cfg = (over: Partial<AppConfig> = {}) =>
  ({
    STRIPE_SECRET_KEY: 'sk_test_unit',
    STRIPE_PUBLISHABLE_KEY: 'pk_test_unit',
    STRIPE_WEBHOOK_SECRET: 'whsec_unit',
    PUBLIC_WEB_URL: 'https://app.example.test/',
    ...over,
  }) as AppConfig;

type Call = { url: string; init: RequestInit };
function mockFetch(
  responder: (url: string, init: RequestInit) => { status?: number; body: unknown },
) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit = {}) => {
      calls.push({ url, init });
      const r = responder(url, init);
      const status = r.status ?? 200;
      return {
        ok: status < 400,
        status,
        json: async () => r.body,
        text: async () => JSON.stringify(r.body),
        arrayBuffer: async () =>
          r.body instanceof Buffer ? r.body : Buffer.from(JSON.stringify(r.body)),
      } as unknown as Response;
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Stripe provider (HTTP mocked)', () => {
  it('form-encodes nested params the way Stripe expects', () => {
    expect(
      stripeForm({ a: 1, line_items: [{ price_data: { currency: 'usd' } }], m: { k: 'v w' } }),
    ).toBe('a=1&line_items%5B0%5D%5Bprice_data%5D%5Bcurrency%5D=usd&m%5Bk%5D=v%20w');
  });

  it('creates a payment-mode Checkout Session with our amount, idempotency key and return URLs', async () => {
    const calls = mockFetch(() => ({
      body: {
        id: 'cs_test_1',
        object: 'checkout.session',
        url: 'https://checkout.stripe.com/c/pay/cs_test_1',
        amount_total: 12_345,
        currency: 'usd',
        payment_status: 'unpaid',
        mode: 'payment',
      },
    }));
    const p = new StripeProvider(cfg());
    const r = await p.createPayment({
      paymentId: 'pay_1',
      amountMinor: 12_345,
      currency: 'USD',
      description: 'Dental CAD design — DC-1',
    });
    expect(r.providerOrderId).toBe('cs_test_1');
    expect(r.clientPayload).toMatchObject({
      sessionId: 'cs_test_1',
      checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_1',
      publishableKey: 'pk_test_unit',
    });
    expect(String(r.clientPayload.successUrl)).toBe(
      'https://app.example.test/app/payments/pay_1?stripe=success&session_id={CHECKOUT_SESSION_ID}',
    );
    const c = calls[0]!;
    expect(c.url).toBe('https://api.stripe.com/v1/checkout/sessions');
    const h = c.init.headers as Record<string, string>;
    expect(h.authorization).toBe('Bearer sk_test_unit');
    expect(h['idempotency-key']).toBe('checkout_pay_1');
    expect(h['stripe-version']).toBeTruthy();
    const body = new URLSearchParams(String(c.init.body));
    expect(body.get('mode')).toBe('payment');
    expect(body.get('line_items[0][price_data][unit_amount]')).toBe('12345');
    expect(body.get('line_items[0][price_data][currency]')).toBe('usd');
    expect(body.get('client_reference_id')).toBe('pay_1');
    expect(body.get('payment_intent_data[metadata][paymentId]')).toBe('pay_1');
  });

  it('subscription mode uses the plan price id and refuses a price that charges something else', async () => {
    mockFetch(() => ({
      body: {
        id: 'cs_sub',
        url: 'https://checkout.stripe.com/x',
        amount_total: 999,
        currency: 'usd',
        payment_status: 'unpaid',
        mode: 'subscription',
      },
    }));
    const p = new StripeProvider(cfg());
    await expect(
      p.createPayment({
        paymentId: 'pay_2',
        amountMinor: 29_900,
        currency: 'USD',
        recurring: { providerPlanId: 'price_X', subscriptionId: 'sub_1' },
      }),
    ).rejects.toThrow(/amount mismatch/);
  });

  it('verifies Stripe-Signature (t + v1, tolerance, multiple v1, tampering)', () => {
    const raw = '{"id":"evt_1","type":"x","data":{"object":{}}}';
    const t = 1_700_000_000;
    const good = stripeSignature(raw, t, 'whsec_unit');
    expect(verifyStripeSignature(raw, `t=${t},v1=${good}`, 'whsec_unit', t + 10)).toBe(true);
    expect(
      verifyStripeSignature(raw, `t=${t},v1=${'0'.repeat(64)},v1=${good}`, 'whsec_unit', t),
    ).toBe(true);
    expect(verifyStripeSignature(raw, `t=${t},v1=${good}`, 'whsec_unit', t + 301)).toBe(false);
    expect(verifyStripeSignature(`${raw} `, `t=${t},v1=${good}`, 'whsec_unit', t)).toBe(false);
    expect(verifyStripeSignature(raw, `t=${t},v1=${good}`, 'whsec_other', t)).toBe(false);
    expect(verifyStripeSignature(raw, undefined, 'whsec_unit', t)).toBe(false);
    expect(verifyStripeSignature(raw, `v1=${good}`, 'whsec_unit', t)).toBe(false);
  });

  it('parseWebhook: signed body -> normalised event, unsigned -> null', () => {
    const p = new StripeProvider(cfg());
    const raw = JSON.stringify({
      id: 'evt_cs',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_1',
          payment_status: 'paid',
          payment_intent: 'pi_1',
          amount_total: 500,
          currency: 'usd',
        },
      },
    });
    const t = Math.floor(Date.now() / 1000);
    const ev = p.parseWebhook(raw, {
      'stripe-signature': `t=${t},v1=${stripeSignature(raw, t, 'whsec_unit')}`,
    });
    expect(ev).toMatchObject({
      provider: 'STRIPE',
      eventId: 'evt_cs',
      type: 'payment.captured',
      status: 'CAPTURED',
      providerOrderId: 'cs_1',
      providerPaymentId: 'pi_1',
      amountMinor: 500,
      currency: 'USD',
    });
    expect(p.parseWebhook(raw, { 'stripe-signature': `t=${t},v1=deadbeef` })).toBeNull();
  });

  it('maps renewals, cancellations, refunds and unknown events', () => {
    const ev = (type: string, object: Record<string, unknown>) =>
      mapStripeEvent({ id: 'e', type, data: { object } });
    expect(
      ev('invoice.paid', {
        billing_reason: 'subscription_cycle',
        subscription: 'sub_1',
        payment_intent: 'pi_9',
        amount_paid: 900,
        currency: 'eur',
      }),
    ).toMatchObject({
      type: 'subscription.charged',
      renewal: true,
      providerSubscriptionId: 'sub_1',
      providerPaymentId: 'pi_9',
      amountMinor: 900,
      currency: 'EUR',
    });
    // first invoice is settled by checkout.session.completed, not as a renewal
    expect(
      ev('invoice.paid', { billing_reason: 'subscription_create', subscription: 'sub_1' }).type,
    ).toBe('stripe.invoice.paid');
    expect(ev('customer.subscription.deleted', { id: 'sub_1', status: 'canceled' }).type).toBe(
      'subscription.cancelled',
    );
    expect(ev('customer.subscription.updated', { id: 'sub_1', status: 'past_due' }).type).toBe(
      'subscription.halted',
    );
    expect(ev('refund.updated', { id: 're_1', status: 'succeeded', amount: 5 })).toMatchObject({
      type: 'refund.processed',
      status: 'REFUNDED',
      providerRefundId: 're_1',
    });
    expect(ev('refund.updated', { id: 're_1', status: 'failed' }).type).toBe('refund.failed');
    expect(ev('checkout.session.expired', { id: 'cs_1' })).toMatchObject({
      type: 'payment.failed',
      providerOrderId: 'cs_1',
    });
    expect(ev('payment_intent.created', {}).type).toBe('stripe.payment_intent.created');
  });

  it('refunds by payment intent (resolving invoices), idempotent per refund id', async () => {
    const calls = mockFetch((url) =>
      url.includes('/invoices/')
        ? { body: { payment_intent: 'pi_from_inv' } }
        : { body: { id: 're_1', status: 'succeeded' } },
    );
    const p = new StripeProvider(cfg());
    const r = await p.refund({
      providerPaymentId: 'in_123',
      amountMinor: 700,
      reason: 'duplicate',
      refundId: 'rf_1',
    });
    expect(r).toEqual({ providerRefundId: 're_1', status: 'PROCESSED' });
    expect(calls[0]!.url).toContain('/invoices/in_123');
    const body = new URLSearchParams(String(calls[1]!.init.body));
    expect(body.get('payment_intent')).toBe('pi_from_inv');
    expect(body.get('amount')).toBe('700');
    expect((calls[1]!.init.headers as Record<string, string>)['idempotency-key']).toBe(
      'refund_rf_1',
    );
  });

  it('re-reads the session: only a paid session counts as a capture', async () => {
    let paid = false;
    mockFetch(() => ({
      body: {
        id: 'cs_1',
        payment_status: paid ? 'paid' : 'unpaid',
        amount_total: 100,
        currency: 'inr',
        payment_intent: 'pi_1',
        subscription: null,
      },
    }));
    const p = new StripeProvider(cfg());
    expect(await p.fetchOrderCaptures('cs_1')).toEqual([]);
    paid = true;
    expect(await p.fetchOrderCaptures('cs_1')).toEqual([
      expect.objectContaining({ providerPaymentId: 'pi_1', amountMinor: 100, currency: 'INR' }),
    ]);
  });

  it('API errors surface as SERVICE_UNAVAILABLE without leaking the key', async () => {
    mockFetch(() => ({ status: 401, body: { error: { message: 'Invalid API Key' } } }));
    const p = new StripeProvider(cfg());
    await expect(p.retrieveSession('cs_1')).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    expect(new StripeProvider(cfg({ STRIPE_SECRET_KEY: undefined })).isConfigured()).toBe(false);
  });
});

describe('WhatsApp (HTTP mocked)', () => {
  it('X-Hub-Signature-256 over the raw body', () => {
    const raw = Buffer.from('{"object":"whatsapp_business_account"}');
    const sig = `sha256=${createHmac('sha256', 'app_secret').update(raw).digest('hex')}`;
    expect(verifyWhatsAppSignature(raw, sig, 'app_secret')).toBe(true);
    expect(verifyWhatsAppSignature(raw, sig, 'other')).toBe(false);
    expect(verifyWhatsAppSignature(raw, sig.replace('sha256=', ''), 'app_secret')).toBe(false);
    expect(verifyWhatsAppSignature(raw, undefined, 'app_secret')).toBe(false);
    expect(verifyWhatsAppSignature(raw, sig, undefined)).toBe(false);
  });

  it('wa_id -> E.164', () => {
    expect(waIdToE164('919876543210')).toBe('+919876543210');
    expect(waIdToE164('12')).toBeNull();
  });

  it('sends a template with body parameters in order', async () => {
    const calls = mockFetch(() => ({ body: { messages: [{ id: 'wamid.1' }] } }));
    const c = new MetaWhatsAppClient('tok', '12345', 'v21.0');
    const r = await c.sendTemplate('+919876543210', {
      name: 'payment_due',
      language: 'en',
      bodyParams: ['DC-1', '₹1,000'],
    });
    expect(r.id).toBe('wamid.1');
    expect(calls[0]!.url).toBe('https://graph.facebook.com/v21.0/12345/messages');
    const body = JSON.parse(String(calls[0]!.init.body));
    expect(body).toMatchObject({
      messaging_product: 'whatsapp',
      to: '919876543210',
      type: 'template',
      template: {
        name: 'payment_due',
        language: { code: 'en' },
        components: [
          {
            type: 'body',
            parameters: [
              { type: 'text', text: 'DC-1' },
              { type: 'text', text: '₹1,000' },
            ],
          },
        ],
      },
    });
  });

  it('send failures throw (dispatch log records FAILED)', async () => {
    mockFetch(() => ({ status: 400, body: { error: { code: 131047 } } }));
    await expect(new MetaWhatsAppClient('t', '1', 'v21.0').sendText('+1555', 'hi')).rejects.toThrow(
      /131047/,
    );
  });

  it('media download: looks up the URL, refuses foreign hosts and oversize files', async () => {
    mockFetch((url) =>
      url.endsWith('/media_1')
        ? {
            body: {
              url: 'https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1',
              mime_type: 'model/stl',
              file_size: 10,
            },
          }
        : url.endsWith('/media_evil')
          ? { body: { url: 'https://evil.example.com/x', mime_type: 'model/stl' } }
          : url.endsWith('/media_big')
            ? {
                body: {
                  url: 'https://lookaside.fbsbx.com/x',
                  mime_type: 'model/stl',
                  file_size: 10_000,
                },
              }
            : { body: Buffer.from('solid x') },
    );
    const c = new MetaWhatsAppClient('tok', '1', 'v21.0');
    const m = await c.downloadMedia('media_1', 1000);
    expect(m.mimeType).toBe('model/stl');
    expect(m.bytes.toString()).toBe('solid x');
    await expect(c.downloadMedia('media_evil', 1000)).rejects.toThrow(/host/);
    await expect(c.downloadMedia('media_big', 1000)).rejects.toThrow(/too large/);
  });

  it('log-only client records sends and serves stashed media once', async () => {
    const c = new LogWhatsAppClient();
    await c.sendText('+15550001111', 'hello');
    expect(c.sent.at(-1)).toMatchObject({ kind: 'text', body: 'hello' });
    c.stashMedia('m1', { bytes: Buffer.from('abc'), mimeType: 'model/stl' });
    expect((await c.downloadMedia('m1', 10)).bytes.toString()).toBe('abc');
    await expect(c.downloadMedia('m1', 10)).rejects.toThrow();
  });

  it('extracts messages from a webhook body (statuses ignored)', () => {
    expect(
      messagesOf({
        entry: [
          {
            changes: [
              { value: { messages: [{ id: 'a', from: '1', type: 'text' }] } },
              { value: {} },
            ],
          },
        ],
      }).map((m) => m.id),
    ).toEqual(['a']);
  });
});

describe('intake parsing', () => {
  const types = [
    { code: 'CROWN', name: 'Crown' },
    { code: 'BRIDGE_UNIT', name: 'Bridge (per unit)' },
    { code: 'IMPLANT_CROWN', name: 'Implant crown' },
    { code: 'NIGHT_GUARD', name: 'Night guard' },
  ];

  it('case type, tier and FDI teeth from free text', () => {
    expect(parseCaseHints('Crown 36 please, rush', types)).toEqual({
      caseTypeCode: 'CROWN',
      tierCode: 'RUSH',
      teeth: [36],
    });
    expect(parseCaseHints('implant crown #46', types)).toMatchObject({
      caseTypeCode: 'IMPLANT_CROWN',
      teeth: [46],
    });
    expect(parseCaseHints('bridge 14-16', types)).toMatchObject({
      caseTypeCode: 'BRIDGE_UNIT',
      teeth: [14, 15, 16],
    });
    expect(parseCaseHints('teeth 21, 11', types).teeth).toEqual([11, 21]);
    expect(parseCaseHints('nightguard upper', types).caseTypeCode).toBe('NIGHT_GUARD');
    // not teeth: 9, 19, 50, 100, 2026
    expect(parseCaseHints('order 9 19 50 100 2026', types).teeth).toEqual([]);
    expect(parseCaseHints('', types)).toEqual({ teeth: [] });
  });

  it('extension from file name, else MIME', () => {
    expect(extensionFor('Scan Upper.STL', 'application/octet-stream')).toBe('stl');
    expect(extensionFor(undefined, 'image/jpeg')).toBe('jpg');
    expect(extensionFor(undefined, 'application/x-zip-compressed')).toBe('zip');
    expect(extensionFor('noext', 'application/x-unknown')).toBeNull();
  });

  it('slot: required slots first, respects capacity and extensions', () => {
    const slots = [
      {
        code: 'attachments',
        label: 'A',
        kinds: ['ATTACHMENT'],
        required: false,
        extensions: [],
        maxFiles: 5,
      },
      {
        code: 'prep',
        label: 'P',
        kinds: ['SCAN_PREP'],
        required: true,
        extensions: ['stl'],
        maxFiles: 1,
      },
      {
        code: 'opposing',
        label: 'O',
        kinds: ['SCAN_OPPOSING'],
        required: true,
        extensions: ['stl'],
        maxFiles: 1,
      },
    ] as Parameters<typeof pickSlot>[0];
    expect(pickSlot(slots, 'stl', {})?.code).toBe('prep');
    expect(pickSlot(slots, 'stl', { prep: 1 })?.code).toBe('opposing');
    expect(pickSlot(slots, 'stl', { prep: 1, opposing: 1 })?.code).toBe('attachments');
    expect(pickSlot(slots, 'pdf', {})?.code).toBe('attachments');
    expect(pickSlot(slots.slice(1), 'pdf', {})).toBeNull();
  });
});

describe('shared client helpers', () => {
  it('stripeReturn only trusts our parameters', () => {
    expect(stripeReturn('https://x/app/payments/p1?stripe=success&session_id=cs_test_a1')).toEqual({
      kind: 'success',
      sessionId: 'cs_test_a1',
    });
    expect(stripeReturn('https://x/app/payments/p1?stripe=cancel')).toEqual({ kind: 'cancel' });
    expect(stripeReturn('https://x/app/payments/p1?stripe=success&session_id=<script>')).toBeNull();
    expect(stripeReturn('https://x/app/payments/p1')).toBeNull();
  });

  it('provider path + label', () => {
    expect(providerPath('STRIPE')).toBe('stripe');
    expect(providerLabel('STRIPE')).toMatch(/Stripe/);
  });
});
