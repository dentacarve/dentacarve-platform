/**
 * Phase 4 payments-messaging (e2e, real DB, Stripe HTTP mocked in-process):
 *  - provider routing (INR -> Razorpay, else Stripe; TEST simulates without keys);
 *  - Stripe Checkout: create, signed webhook capture (idempotent, bad signature,
 *    amount guard), confirm by session re-read, refund through the shared path;
 *  - credit top-ups granted once on capture;
 *  - notification preferences + WhatsApp opt-in (append-only consent) and
 *    outbound template dispatch;
 *  - WhatsApp intake: verify handshake, X-Hub-Signature-256, dedupe by message
 *    id, known dentist -> DRAFT case with the scan attached + reply link,
 *    magic-byte rejection, unknown number -> sign-up reply.
 */
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { LogWhatsAppClient, WHATSAPP_CLIENT } from '../../src/infra/whatsapp/whatsapp-client';
import { stripeSignature } from '../../src/infra/payments/stripe.provider';
import { SettingsService } from '../../src/modules/config-centre/settings.service';
import { type Harness, login, type Session, startApp, TEST_DB, uniquePhone } from './harness';
import { FIX, staff, toPreviewReady } from './helpers';

const suite = TEST_DB ? describe : describe.skip;
const RUN = Date.now().toString(36);
const CRON = { Authorization: 'Bearer e2e-cron-secret-0123456789abcdef' };
const STRIPE = {
  STRIPE_SECRET_KEY: 'sk_test_e2e',
  STRIPE_WEBHOOK_SECRET: 'whsec_e2e_secret',
  WHATSAPP_APP_SECRET: 'wa_app_secret_e2e',
  WHATSAPP_VERIFY_TOKEN: 'wa_verify_e2e',
  PUBLIC_WEB_URL: 'https://web.e2e.test',
};

/** In-process Stripe API double: sessions, refunds. */
class StripeDouble {
  sessions = new Map<string, Record<string, unknown>>();
  refunds: Record<string, string>[] = [];
  n = 0;
  handle(url: string, init: RequestInit): unknown {
    const u = new URL(url);
    const body = new URLSearchParams(String(init.body ?? ''));
    if (u.pathname === '/v1/checkout/sessions' && init.method === 'POST') {
      const id = `cs_test_${RUN}_${++this.n}`;
      const s = {
        id,
        object: 'checkout.session',
        mode: body.get('mode'),
        url: `https://checkout.stripe.com/c/pay/${id}`,
        payment_status: 'unpaid',
        amount_total: Number(body.get('line_items[0][price_data][unit_amount]')),
        currency: body.get('line_items[0][price_data][currency]'),
        client_reference_id: body.get('client_reference_id'),
        payment_intent: null as string | null,
      };
      this.sessions.set(id, s);
      return s;
    }
    const m = /^\/v1\/checkout\/sessions\/(.+)$/.exec(u.pathname);
    if (m && init.method !== 'POST') return this.sessions.get(decodeURIComponent(m[1]!));
    if (u.pathname === '/v1/refunds') {
      this.refunds.push(Object.fromEntries(body.entries()));
      return { id: `re_${RUN}_${this.refunds.length}`, status: 'succeeded' };
    }
    throw new Error(`unexpected Stripe call ${init.method} ${u.pathname}`);
  }
  pay(id: string) {
    const s = this.sessions.get(id)!;
    s.payment_status = 'paid';
    s.payment_intent = `pi_${id}`;
    return s;
  }
}

suite('payments + messaging, Phase 4 (e2e)', () => {
  let h: Harness;
  let ops: Session;
  let finance: Session;
  let owner: Session;
  let orgId: string;
  let ownerPhone: string;
  const stripe = new StripeDouble();
  const realFetch = globalThis.fetch;

  const setGlobal = async (key: string, value: unknown) => {
    await h.prisma.setting.upsert({
      where: { key_scopeType_scopeId: { key, scopeType: 'GLOBAL', scopeId: '*' } },
      create: { key, scopeType: 'GLOBAL', scopeId: '*', value: value as object },
      update: { value: value as object },
    });
    h.app.get(SettingsService).invalidate();
  };
  const clearGlobal = async (key: string) => {
    await h.prisma.setting.deleteMany({ where: { key, scopeType: 'GLOBAL', scopeId: '*' } });
    h.app.get(SettingsService).invalidate();
  };

  async function awaitingPayment(): Promise<{ id: string; amountMinor: number }> {
    const c = await toPreviewReady(h, owner, orgId, ops);
    const ap = await h.http
      .post(`/v1/cases/${c.id}/approve`)
      .set(owner.auth)
      .send({ designVersionId: c.versionId })
      .expect(200);
    expect(ap.body.status).toBe('AWAITING_PAYMENT');
    return { id: c.id, amountMinor: ap.body.amountMinor };
  }

  const stripeHook = (event: unknown, opts: { secret?: string; t?: number } = {}) => {
    const raw = JSON.stringify(event);
    const t = opts.t ?? Math.floor(Date.now() / 1000);
    const sig = stripeSignature(raw, t, opts.secret ?? STRIPE.STRIPE_WEBHOOK_SECRET);
    return h.http
      .post('/v1/payments/webhooks/stripe')
      .set('content-type', 'application/json')
      .set('stripe-signature', `t=${t},v1=${sig}`)
      .send(raw);
  };

  const waHook = (body: unknown, secret = STRIPE.WHATSAPP_APP_SECRET) => {
    const raw = JSON.stringify(body);
    return h.http
      .post('/v1/webhooks/whatsapp')
      .set('content-type', 'application/json')
      .set(
        'x-hub-signature-256',
        `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`,
      )
      .send(raw);
  };
  const waMessage = (from: string, msg: Record<string, unknown>) => ({
    object: 'whatsapp_business_account',
    entry: [
      {
        changes: [
          { field: 'messages', value: { messages: [{ from: from.replace('+', ''), ...msg }] } },
        ],
      },
    ],
  });
  const drain = () =>
    h.http
      .post('/v1/internal/jobs/trigger')
      .set(CRON)
      .send({ types: ['whatsapp.inbound'] })
      .expect(200);

  beforeAll(async () => {
    vi.stubGlobal('fetch', (async (input: string | URL, init: RequestInit = {}) => {
      const url = String(input);
      if (url.startsWith('https://api.stripe.com/')) {
        const body = stripe.handle(url, { method: 'GET', ...init });
        return new Response(JSON.stringify(body), { status: 200 });
      }
      return realFetch(input, init);
    }) as typeof fetch);
    // PAYMENT_PROVIDER unset: the router decides.
    h = await startApp({ ...STRIPE, PAYMENT_PROVIDER: '' });
    ops = await staff(h, 'ADMIN');
    finance = await staff(h, 'FINANCE');
    ownerPhone = uniquePhone();
    owner = await login(h, ownerPhone);
    const r = await h.http
      .post('/v1/orgs')
      .set(owner.auth)
      .send({
        typeCode: 'CLINIC',
        displayName: 'P4 Clinic',
        countryCode: 'IN',
        billingCurrency: 'INR',
      })
      .expect(201);
    orgId = r.body.id;
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    if (h) {
      await clearGlobal('notifications.channels');
      await h.close();
    }
  });

  it('routes INR to Razorpay (simulated by TEST without keys) and USD to Stripe', async () => {
    const inr = await h.http
      .get('/v1/payments/route?currency=INR')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .expect(200);
    expect(inr.body).toEqual({
      provider: 'TEST',
      routedProvider: 'RAZORPAY',
      simulated: true,
      bankTransfer: true,
    });
    const usd = await h.http
      .get('/v1/payments/route?currency=USD')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .expect(200);
    expect(usd.body).toMatchObject({
      provider: 'STRIPE',
      routedProvider: 'STRIPE',
      simulated: false,
    });
    // An admin rule for India sends INR to Stripe too.
    await setGlobal('payments.routing', {
      rules: [{ country: 'IN', provider: 'STRIPE' }],
      defaultProvider: 'STRIPE',
      fallbackToBankTransfer: true,
    });
    const ruled = await h.http
      .get('/v1/payments/route?currency=INR')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .expect(200);
    expect(ruled.body.provider).toBe('STRIPE');
    await clearGlobal('payments.routing');
  });

  it('TEST payments say which provider they simulate', async () => {
    const c = await awaitingPayment();
    const pay = await h.http
      .post('/v1/payments')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ caseIds: [c.id] })
      .expect(201);
    expect(pay.body.provider).toBe('TEST');
    expect(pay.body.clientPayload).toMatchObject({ testMode: true, simulates: 'RAZORPAY' });
    await h.http.post(`/v1/payments/${pay.body.id}/confirm`).set(owner.auth).send({}).expect(200);
  });

  it('Stripe: checkout -> signed webhook captures once -> files released -> refund', async () => {
    const c = await awaitingPayment();
    const pay = await h.http
      .post('/v1/payments')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ caseIds: [c.id], provider: 'STRIPE' })
      .expect(201);
    expect(pay.body).toMatchObject({
      provider: 'STRIPE',
      status: 'PENDING',
      amountMinor: c.amountMinor,
    });
    const sessionId = pay.body.clientPayload.sessionId as string;
    expect(pay.body.clientPayload.checkoutUrl).toContain(sessionId);
    expect(pay.body.clientPayload.successUrl).toBe(
      `https://web.e2e.test/app/payments/${pay.body.id}?stripe=success&session_id={CHECKOUT_SESSION_ID}`,
    );

    // Returning before paying: confirm re-reads the session and leaves it PENDING.
    const early = await h.http
      .post(`/v1/payments/${pay.body.id}/confirm`)
      .set(owner.auth)
      .send({ providerPayload: { stripe_session_id: sessionId } })
      .expect(200);
    expect(early.body.status).toBe('PENDING');
    // Someone else's session id is rejected.
    await h.http
      .post(`/v1/payments/${pay.body.id}/confirm`)
      .set(owner.auth)
      .send({ providerPayload: { stripe_session_id: 'cs_other' } })
      .expect(400);

    const s = stripe.pay(sessionId);
    const event = (id: string, amount = c.amountMinor) => ({
      id,
      type: 'checkout.session.completed',
      data: { object: { ...s, amount_total: amount } },
    });
    // bad signature / stale timestamp -> 401, nothing recorded
    expect((await stripeHook(event(`evt_bad_${RUN}`), { secret: 'whsec_wrong' })).status).toBe(401);
    expect(
      (await stripeHook(event(`evt_old_${RUN}`), { t: Math.floor(Date.now() / 1000) - 3600 }))
        .status,
    ).toBe(401);
    expect(
      await h.prisma.webhookEvent.count({
        where: { provider: 'STRIPE', eventId: `evt_bad_${RUN}` },
      }),
    ).toBe(0);

    // amount guard: parked for review, not captured
    await stripeHook(event(`evt_mis_${RUN}`, c.amountMinor + 1)).expect(200);
    expect((await h.prisma.payment.findUniqueOrThrow({ where: { id: pay.body.id } })).status).toBe(
      'VERIFYING',
    );
    await h.prisma.payment.update({ where: { id: pay.body.id }, data: { status: 'PENDING' } });

    const ok = await stripeHook(event(`evt_ok_${RUN}`)).expect(200);
    expect(ok.body).toEqual({ ok: true });
    const again = await stripeHook(event(`evt_ok_${RUN}`)).expect(200);
    expect(again.body).toEqual({ ok: true, duplicate: true });
    const p = await h.prisma.payment.findUniqueOrThrow({ where: { id: pay.body.id } });
    expect(p).toMatchObject({
      status: 'CAPTURED',
      providerRef: `pi_${sessionId}`,
      method: 'stripe',
    });
    expect((await h.http.get(`/v1/cases/${c.id}`).set(owner.auth)).body.status).toBe(
      'FILES_RELEASED',
    );
    expect(await h.prisma.invoice.count({ where: { paymentId: p.id } })).toBe(1);
    // confirm after the webhook is a no-op
    await h.http
      .post(`/v1/payments/${pay.body.id}/confirm`)
      .set(owner.auth)
      .send({ providerPayload: { stripe_session_id: sessionId } })
      .expect(200);

    // refund through the same admin path as Razorpay
    const rf = await h.http
      .post(`/v1/admin/payments/${p.id}/refunds`)
      .set(finance.auth)
      .send({ amountMinor: 100, reason: 'Goodwill' })
      .expect(201);
    expect(rf.body).toMatchObject({
      status: 'PROCESSED',
      providerRefundId: expect.stringMatching(/^re_/),
    });
    expect(stripe.refunds.at(-1)).toMatchObject({
      payment_intent: `pi_${sessionId}`,
      amount: '100',
    });
    // refund webhook for it is acknowledged and idempotent
    await stripeHook({
      id: `evt_rf_${RUN}`,
      type: 'refund.updated',
      data: {
        object: { id: rf.body.providerRefundId, status: 'succeeded', amount: 100, currency: 'inr' },
      },
    }).expect(200);
  });

  it('Stripe: confirm captures from the session when the webhook is late', async () => {
    const c = await awaitingPayment();
    const pay = await h.http
      .post('/v1/payments')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ caseIds: [c.id], provider: 'STRIPE' })
      .expect(201);
    stripe.pay(pay.body.clientPayload.sessionId);
    const conf = await h.http
      .post(`/v1/payments/${pay.body.id}/confirm`)
      .set(owner.auth)
      .send({ providerPayload: { stripe_session_id: pay.body.clientPayload.sessionId } })
      .expect(200);
    expect(conf.body.status).toBe('CAPTURED');
  });

  it('credit top-up: pack -> payment -> credits granted exactly once', async () => {
    // Own org: credits bought here must not cover the other tests' cases.
    const orgId = (
      await h.http
        .post('/v1/orgs')
        .set(owner.auth)
        .send({
          typeCode: 'CLINIC',
          displayName: 'P4 Credits',
          countryCode: 'IN',
          billingCurrency: 'INR',
        })
        .expect(201)
    ).body.id as string;
    const opts = await h.http
      .get('/v1/credits/top-ups')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .expect(200);
    expect(opts.body).toMatchObject({ enabled: true, currency: 'INR' });
    const pack = opts.body.packs[0];
    const pay = await h.http
      .post('/v1/credits/top-ups')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ packCode: pack.code })
      .expect(201);
    expect(pay.body).toMatchObject({ provider: 'TEST', amountMinor: pack.priceMinor, caseIds: [] });
    const before = (await h.http.get('/v1/credits').set(owner.auth).set('x-org-id', orgId)).body;
    await h.http.post(`/v1/payments/${pay.body.id}/confirm`).set(owner.auth).send({}).expect(200);
    await h.http.post(`/v1/payments/${pay.body.id}/confirm`).set(owner.auth).send({}).expect(200);
    const after = (await h.http.get('/v1/credits').set(owner.auth).set('x-org-id', orgId)).body;
    expect((after.balanceCenti ?? 0) - (before.balanceCenti ?? 0)).toBe(pack.creditsCenti);
    expect(
      await h.prisma.creditLedger.count({ where: { idempotencyKey: `topup:${pay.body.id}` } }),
    ).toBe(1);
    const inv = await h.prisma.invoice.findFirstOrThrow({ where: { paymentId: pay.body.id } });
    expect(JSON.stringify(inv.lines)).toContain('Credit top-up');
    await h.http
      .post('/v1/credits/top-ups')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ packCode: 'NOPE' })
      .expect(404);
  });

  it('notification preferences: WhatsApp opt-in is consent-logged and drives template sends', async () => {
    const wa = h.app.get<LogWhatsAppClient>(WHATSAPP_CLIENT);
    const off = await h.http.get('/v1/me/notification-preferences').set(owner.auth).expect(200);
    expect(off.body).toMatchObject({
      push: true,
      email: true,
      whatsapp: false,
      whatsappAvailable: false,
    });
    await h.http
      .put('/v1/me/notification-preferences')
      .set(owner.auth)
      .send({ whatsapp: true })
      .expect(422);

    await setGlobal('notifications.channels', { push: true, email: true, whatsapp: true });
    const on = await h.http
      .put('/v1/me/notification-preferences')
      .set(owner.auth)
      .send({ whatsapp: true, email: false, source: 'ios' })
      .expect(200);
    expect(on.body).toMatchObject({ whatsapp: true, email: false, whatsappAvailable: true });
    expect(on.body.whatsappPhone).toContain('•');
    const consent = await h.prisma.consentRecord.findFirstOrThrow({
      where: { userId: owner.userId, kind: 'WHATSAPP' },
      orderBy: { createdAt: 'desc' },
    });
    expect(consent).toMatchObject({ granted: true, source: 'ios' });

    // PAYMENT_DUE (approval) goes out as the mapped WhatsApp template.
    const sentBefore = wa.sent.length;
    await awaitingPayment();
    const tpl = wa.sent
      .slice(sentBefore)
      .find((m) => m.kind === 'template' && m.name === 'payment_due');
    expect(tpl?.to).toBe(ownerPhone);
    expect(
      await h.prisma.notificationDispatch.count({
        where: {
          userId: owner.userId,
          channel: 'WHATSAPP',
          eventCode: 'PAYMENT_DUE',
          status: 'SENT',
        },
      }),
    ).toBeGreaterThan(0);

    // Opt out: a second consent row, and no more WhatsApp sends.
    await h.http
      .put('/v1/me/notification-preferences')
      .set(owner.auth)
      .send({ whatsapp: false })
      .expect(200);
    expect(
      await h.prisma.consentRecord.count({ where: { userId: owner.userId, kind: 'WHATSAPP' } }),
    ).toBe(2);
    const n = wa.sent.length;
    await awaitingPayment();
    expect(wa.sent.slice(n).some((m) => m.kind === 'template')).toBe(false);
    await h.http
      .put('/v1/me/notification-preferences')
      .set(owner.auth)
      .send({ email: true })
      .expect(200);
  });

  it('WhatsApp webhook: verify handshake and signature', async () => {
    const ok = await h.http
      .get('/v1/webhooks/whatsapp')
      .query({
        'hub.mode': 'subscribe',
        'hub.verify_token': STRIPE.WHATSAPP_VERIFY_TOKEN,
        'hub.challenge': '12345',
      })
      .expect(200);
    expect(ok.text).toBe('12345');
    await h.http
      .get('/v1/webhooks/whatsapp')
      .query({ 'hub.mode': 'subscribe', 'hub.verify_token': 'nope', 'hub.challenge': '1' })
      .expect(403);
    const bad = await waHook(
      waMessage(ownerPhone, { id: `wamid.bad.${RUN}`, type: 'text', text: { body: 'hi' } }),
      'wrong',
    );
    expect(bad.status).toBe(401);
  });

  it('WhatsApp intake: known dentist scan + text -> DRAFT case with the file, reply link, dedupe', async () => {
    const wa = h.app.get<LogWhatsAppClient>(WHATSAPP_CLIENT);
    const stl = readFileSync(path.join(FIX, 'sample-prep-scan.stl'));
    wa.stashMedia(`media_${RUN}_1`, { bytes: stl, mimeType: 'application/octet-stream' });
    const msg = waMessage(ownerPhone, {
      id: `wamid.${RUN}.1`,
      type: 'document',
      document: {
        id: `media_${RUN}_1`,
        filename: 'Patient X upper.stl',
        mime_type: 'application/octet-stream',
        // The owner has two clinics (P4 Clinic, P4 Credits): pin the first one
        // (sorted by name), which is then remembered for the later messages.
        caption: 'Clinic 1 crown 36 please',
      },
    });
    const r1 = await waHook(msg).expect(200);
    expect(r1.body).toMatchObject({ ok: true, queued: 1, duplicates: 0 });
    const r2 = await waHook(msg).expect(200);
    expect(r2.body).toMatchObject({ queued: 0, duplicates: 1 });
    const sent = wa.sent.length;
    await drain();

    const c = await h.prisma.case.findFirstOrThrow({
      where: { organizationId: orgId, intakeChannel: 'WHATSAPP' },
      orderBy: { createdAt: 'desc' },
      include: { files: true, teeth: true, caseType: true },
    });
    expect(c.status).toBe('DRAFT');
    expect(c.caseType.code).toBe('CROWN');
    expect(c.teeth.map((t) => t.fdi)).toEqual([36]);
    expect(c.files).toHaveLength(1);
    expect(c.files[0]).toMatchObject({ uploadStatus: 'UPLOADED', slot: 'prep', kind: 'SCAN_PREP' });
    expect(c.files[0]!.displayName).toBe(`${c.reference}_prep_1.stl`); // de-identified
    const reply = wa.sent.slice(sent).find((m) => m.to === ownerPhone && m.kind === 'text');
    expect(reply?.body).toContain(c.reference);
    expect(reply?.body).toContain(`https://web.e2e.test/app/cases/${c.id}`);
    // case detail exposes the source badge field
    const d = await h.http.get(`/v1/cases/${c.id}`).set(owner.auth).expect(200);
    expect(d.body.intakeChannel).toBe('WHATSAPP');
    expect(JSON.stringify(d.body.designerNotes ?? [])).toBeDefined();

    // A second file within the window joins the same draft (opposing slot).
    wa.stashMedia(`media_${RUN}_2`, {
      bytes: readFileSync(path.join(FIX, 'sample-opposing-scan.stl')),
      mimeType: 'model/stl',
    });
    await waHook(
      waMessage(ownerPhone, {
        id: `wamid.${RUN}.2`,
        type: 'document',
        document: { id: `media_${RUN}_2`, filename: 'lower.stl', mime_type: 'model/stl' },
      }),
    ).expect(200);
    await drain();
    const files = await h.prisma.caseFile.findMany({
      where: { caseId: c.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(files.map((f) => f.slot)).toEqual(['prep', 'opposing']);

    // A disguised executable is refused by the magic-byte check.
    wa.stashMedia(`media_${RUN}_3`, {
      bytes: Buffer.concat([Buffer.from('MZ'), Buffer.alloc(200)]),
      mimeType: 'model/stl',
    });
    const before = wa.sent.length;
    await waHook(
      waMessage(ownerPhone, {
        id: `wamid.${RUN}.3`,
        type: 'document',
        document: { id: `media_${RUN}_3`, filename: 'bite.stl' },
      }),
    ).expect(200);
    await drain();
    expect(await h.prisma.caseFile.count({ where: { caseId: c.id } })).toBe(2);
    expect(wa.sent.slice(before).some((m) => /couldn't use/.test(m.body))).toBe(true);
  });

  it('WhatsApp intake: unknown number gets one sign-up reply, no case', async () => {
    const wa = h.app.get<LogWhatsAppClient>(WHATSAPP_CLIENT);
    const stranger = uniquePhone();
    const n = wa.sent.length;
    for (const i of [1, 2])
      await waHook(
        waMessage(stranger, { id: `wamid.${RUN}.x${i}`, type: 'text', text: { body: 'crown 11' } }),
      ).expect(200);
    await drain();
    const replies = wa.sent.slice(n).filter((m) => m.to === stranger);
    expect(replies).toHaveLength(1);
    expect(replies[0]!.body).toContain('https://web.e2e.test/login');
    const ev = await h.prisma.webhookEvent.findFirstOrThrow({
      where: { provider: 'WHATSAPP', eventId: `wamid.${RUN}.x1` },
    });
    expect(ev.status).toBe('IGNORED');
  });

  it('dev simulator runs intake inline for the caller', async () => {
    const r = await h.http
      .post('/v1/dev/whatsapp/simulate')
      .set(owner.auth)
      .send({ text: 'veneer 11 express' })
      .expect(200);
    expect(['draft_created', 'draft_updated']).toContain(r.body.outcome);
    expect(r.body.replies[0]).toContain('DF-');
    // customers can't impersonate other numbers
    await h.http
      .post('/v1/dev/whatsapp/simulate')
      .set(owner.auth)
      .send({ from: uniquePhone(), text: 'hi' })
      .expect(403);
  });
});
