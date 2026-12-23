/**
 * Payments: bank transfer submit -> finance verify -> files released (+ reject path),
 * Razorpay checkout signature, raw-body webhook HMAC + idempotency, amount guard,
 * orphan capture, refunds with role limits, invoices + receipts.
 */
import { createHmac } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, type Session, startApp, TEST_DB } from './harness';
import { binary, clinic, staff, toPreviewReady } from './helpers';

const suite = TEST_DB ? describe : describe.skip;
const RUN = Date.now().toString(36).toUpperCase();
const RZP = {
  RAZORPAY_KEY_ID: 'rzp_test_e2e',
  RAZORPAY_KEY_SECRET: 'e2e_key_secret_123',
  RAZORPAY_WEBHOOK_SECRET: 'e2e_webhook_secret_456',
};

suite('payments (e2e)', () => {
  let h: Harness;
  let ops: Session;
  let finance: Session;
  let owner: Session;
  let orgId: string;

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

  beforeAll(async () => {
    // Razorpay keys present (webhooks verifiable) but new payments default to the Test provider: no network.
    h = await startApp({ ...RZP, PAYMENT_PROVIDER: 'test' });
    ops = await staff(h, 'ADMIN');
    finance = await staff(h, 'FINANCE');
    ({ owner, orgId } = await clinic(h, 'Payments Clinic'));
  });
  afterAll(async () => {
    await h?.close();
  });

  it('bank transfer: submit UTR -> finance verifies -> files released, invoice + receipt', async () => {
    const c = await awaitingPayment();
    const pay = await h.http
      .post('/v1/payments')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ caseIds: [c.id], provider: 'BANK_TRANSFER' })
      .expect(201);
    expect(pay.body).toMatchObject({
      provider: 'BANK_TRANSFER',
      status: 'PENDING',
      amountMinor: c.amountMinor,
    });
    const bank = await h.http
      .get(`/v1/payments/${pay.body.id}/bank-details`)
      .set(owner.auth)
      .expect(200);
    expect(bank.body).toMatchObject({ amountMinor: c.amountMinor, reference: expect.any(String) });
    const proof = await h.http
      .post(`/v1/payments/${pay.body.id}/proof-upload`)
      .set(owner.auth)
      .send({ fileName: 'utr.png', contentType: 'image/png', sizeBytes: 1234 })
      .expect(201);
    expect(proof.body.proofKey).toContain(`/payments/${pay.body.id}/proof/`);
    // the customer cannot verify their own transfer
    expect(
      (
        await h.http
          .post(`/v1/admin/payments/${pay.body.id}/verify`)
          .set(owner.auth)
          .send({ decision: 'VERIFY' })
      ).status,
    ).toBe(403);

    const sub = await h.http
      .post(`/v1/payments/${pay.body.id}/bank-transfer`)
      .set(owner.auth)
      .send({ reference: `UTR${RUN}A`, note: 'NEFT' })
      .expect(200);
    expect(sub.body.status).toBe('VERIFYING');
    expect((await h.http.get(`/v1/cases/${c.id}`).set(owner.auth)).body.status).toBe(
      'PAYMENT_VERIFICATION',
    );
    // files still locked while verifying
    expect((await h.http.get(`/v1/cases/${c.id}/bundle`).set(owner.auth)).status).toBe(402);

    const queue = await h.http
      .get('/v1/admin/payments')
      .query({ status: 'VERIFYING' })
      .set(finance.auth)
      .expect(200);
    expect(
      queue.body.items.some(
        (p: { id: string; providerRef: string }) =>
          p.id === pay.body.id && p.providerRef === `UTR${RUN}A`,
      ),
    ).toBe(true);
    // wrong amount without force -> refused
    const short = await h.http
      .post(`/v1/admin/payments/${pay.body.id}/verify`)
      .set(finance.auth)
      .send({ decision: 'VERIFY', receivedMinor: c.amountMinor - 100 });
    expect(short.status).toBeGreaterThanOrEqual(400);
    const ok = await h.http
      .post(`/v1/admin/payments/${pay.body.id}/verify`)
      .set(finance.auth)
      .send({ decision: 'VERIFY', receivedMinor: c.amountMinor })
      .expect(200);
    expect(ok.body).toMatchObject({ status: 'CAPTURED', verifiedById: finance.userId });
    const detail = await h.http.get(`/v1/cases/${c.id}`).set(owner.auth).expect(200);
    expect(detail.body).toMatchObject({ status: 'FILES_RELEASED', filesReleased: true });
    await h.http.get(`/v1/cases/${c.id}/bundle`).set(owner.auth).expect(200);

    // same UTR on another payment -> conflict
    const c2 = await awaitingPayment();
    const p2 = await h.http
      .post('/v1/payments')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ caseIds: [c2.id], provider: 'BANK_TRANSFER' })
      .expect(201);
    expect(
      (
        await h.http
          .post(`/v1/payments/${p2.body.id}/bank-transfer`)
          .set(owner.auth)
          .send({ reference: `UTR${RUN}A` })
      ).status,
    ).toBe(409);
    // reject path returns the case to AWAITING_PAYMENT
    await h.http
      .post(`/v1/payments/${p2.body.id}/bank-transfer`)
      .set(owner.auth)
      .send({ reference: `UTR${RUN}B` })
      .expect(200);
    expect(
      (
        await h.http
          .post(`/v1/admin/payments/${p2.body.id}/verify`)
          .set(finance.auth)
          .send({ decision: 'REJECT' })
      ).status,
    ).toBe(400);
    const rej = await h.http
      .post(`/v1/admin/payments/${p2.body.id}/verify`)
      .set(finance.auth)
      .send({ decision: 'REJECT', reason: 'Not received' })
      .expect(200);
    expect(rej.body).toMatchObject({ status: 'PENDING', rejectedReason: 'Not received' });
    expect((await h.http.get(`/v1/cases/${c2.id}`).set(owner.auth)).body.status).toBe(
      'AWAITING_PAYMENT',
    );

    // invoice issued on capture, PDF + receipt render
    const invs = await h.http
      .get('/v1/invoices')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .expect(200);
    const inv = invs.body.items.find((i: { paymentId: string }) => i.paymentId === pay.body.id);
    expect(inv).toMatchObject({ status: 'PAID', totalMinor: c.amountMinor, currency: 'INR' });
    expect(inv.subtotalMinor + inv.taxMinor).toBe(inv.totalMinor);
    const pdf = await binary(h.http.get(`/v1/invoices/${inv.id}/pdf`).set(owner.auth)).expect(200);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    const rcpt = await binary(
      h.http.get(`/v1/payments/${pay.body.id}/receipt`).set(owner.auth),
    ).expect(200);
    expect((rcpt.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    // another org can't read it
    const stranger = await clinic(h, 'Other Clinic');
    expect((await h.http.get(`/v1/invoices/${inv.id}`).set(stranger.owner.auth)).status).toBe(404);
  });

  it('razorpay: checkout signature is verified (timing-safe), tampering is rejected', async () => {
    const c = await awaitingPayment();
    const p = await h.prisma.payment.create({
      data: {
        organizationId: orgId,
        provider: 'RAZORPAY',
        providerOrderId: `order_E2E_SIG_${RUN}`,
        amountMinor: c.amountMinor,
        currency: 'INR',
        status: 'PENDING',
        purpose: 'CASES',
        idempotencyKey: `e2e-rzp-${Date.now()}`,
        allocations: { create: { caseId: c.id, amountMinor: c.amountMinor } },
      },
    });
    const sig = createHmac('sha256', RZP.RAZORPAY_KEY_SECRET)
      .update(`order_E2E_SIG_${RUN}|pay_E2E_SIG_${RUN}`)
      .digest('hex');
    const bad = await h.http
      .post(`/v1/payments/${p.id}/confirm`)
      .set(owner.auth)
      .send({
        providerPayload: {
          razorpay_order_id: `order_E2E_SIG_${RUN}`,
          razorpay_payment_id: `pay_E2E_SIG_${RUN}`,
          razorpay_signature: sig.replace(/^./, (x) => (x === 'a' ? 'b' : 'a')),
        },
      });
    expect(bad.status).toBe(400);
    const otherOrder = await h.http
      .post(`/v1/payments/${p.id}/confirm`)
      .set(owner.auth)
      .send({
        providerPayload: {
          razorpay_order_id: `order_OTHER_${RUN}`,
          razorpay_payment_id: `pay_E2E_SIG_${RUN}`,
          razorpay_signature: sig,
        },
      });
    expect(otherOrder.status).toBe(400);
    const ok = await h.http
      .post(`/v1/payments/${p.id}/confirm`)
      .set(owner.auth)
      .send({
        providerPayload: {
          razorpay_order_id: `order_E2E_SIG_${RUN}`,
          razorpay_payment_id: `pay_E2E_SIG_${RUN}`,
          razorpay_signature: sig,
        },
      })
      .expect(200);
    expect(ok.body.status).toBe('CAPTURED');
    expect((await h.http.get(`/v1/cases/${c.id}`).set(owner.auth)).body.status).toBe(
      'FILES_RELEASED',
    );
  });

  it('razorpay webhook: HMAC over the raw body, idempotent per event id, amount guard, orphans', async () => {
    const c = await awaitingPayment();
    const p = await h.prisma.payment.create({
      data: {
        organizationId: orgId,
        provider: 'RAZORPAY',
        providerOrderId: `order_E2E_WH_${RUN}`,
        amountMinor: c.amountMinor,
        currency: 'INR',
        status: 'PENDING',
        purpose: 'CASES',
        idempotencyKey: `e2e-rzpwh-${Date.now()}`,
        allocations: { create: { caseId: c.id, amountMinor: c.amountMinor } },
      },
    });
    const send = (obj: unknown, eventId: string, opts: { sign?: string; raw?: string } = {}) => {
      const raw = opts.raw ?? JSON.stringify(obj);
      const sig =
        opts.sign ?? createHmac('sha256', RZP.RAZORPAY_WEBHOOK_SECRET).update(raw).digest('hex');
      return h.http
        .post('/v1/payments/webhooks/razorpay')
        .set('content-type', 'application/json')
        .set('x-razorpay-signature', sig)
        .set('x-razorpay-event-id', eventId)
        .send(raw);
    };
    const captured = (orderId: string, amount: number, payId: string) => ({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: { id: payId, order_id: orderId, amount, currency: 'INR', status: 'captured' },
        },
      },
    });

    // bad signature -> 401 and nothing recorded
    const forged = await send(
      captured(`order_E2E_WH_${RUN}`, c.amountMinor, `pay_WH1_${RUN}`),
      `evt_forged_${RUN}`,
      { sign: 'deadbeef'.repeat(8) },
    );
    expect(forged.status).toBe(401);
    // re-serialised body (whitespace) breaks the HMAC: we verify the raw bytes
    const raw = JSON.stringify(captured(`order_E2E_WH_${RUN}`, c.amountMinor, `pay_WH1_${RUN}`));
    const sigOfRaw = createHmac('sha256', RZP.RAZORPAY_WEBHOOK_SECRET).update(raw).digest('hex');
    expect(
      (
        await send(null, `evt_ws_${RUN}`, {
          raw: JSON.stringify(JSON.parse(raw), null, 2),
          sign: sigOfRaw,
        })
      ).status,
    ).toBe(401);

    // amount mismatch -> not captured, parked for review
    const wrong = await send(
      captured(`order_E2E_WH_${RUN}`, c.amountMinor + 1, `pay_WH0_${RUN}`),
      `evt_mismatch_${RUN}`,
    ).expect(200);
    expect(wrong.body).toEqual({ ok: true });
    expect((await h.prisma.payment.findUniqueOrThrow({ where: { id: p.id } })).status).toBe(
      'VERIFYING',
    );
    await h.prisma.payment.update({ where: { id: p.id }, data: { status: 'PENDING' } });

    const first = await send(
      captured(`order_E2E_WH_${RUN}`, c.amountMinor, `pay_WH1_${RUN}`),
      `evt_ok_1_${RUN}`,
    ).expect(200);
    expect(first.body).toEqual({ ok: true });
    expect((await h.prisma.payment.findUniqueOrThrow({ where: { id: p.id } })).status).toBe(
      'CAPTURED',
    );
    const again = await send(
      captured(`order_E2E_WH_${RUN}`, c.amountMinor, `pay_WH1_${RUN}`),
      `evt_ok_1_${RUN}`,
    ).expect(200);
    expect(again.body).toEqual({ ok: true, duplicate: true });
    expect(
      await h.prisma.webhookEvent.count({
        where: { provider: 'RAZORPAY', eventId: `evt_ok_1_${RUN}` },
      }),
    ).toBe(1);
    // a different event id for the same capture is harmless (capture is idempotent)
    await send(
      captured(`order_E2E_WH_${RUN}`, c.amountMinor, `pay_WH1_${RUN}`),
      `evt_ok_2_${RUN}`,
    ).expect(200);
    expect(await h.prisma.invoice.count({ where: { paymentId: p.id } })).toBe(1);
    expect((await h.http.get(`/v1/cases/${c.id}`).set(owner.auth)).body.status).toBe(
      'FILES_RELEASED',
    );

    // money we can't match becomes an ORPHANED payment for finance
    await send(
      captured(`order_UNKNOWN_${RUN}`, 4321, `pay_ORPHAN_${RUN}`),
      `evt_orphan_${RUN}`,
    ).expect(200);
    const orphan = await h.prisma.payment.findFirst({
      where: { provider: 'RAZORPAY', providerRef: `pay_ORPHAN_${RUN}` },
    });
    expect(orphan).toMatchObject({ status: 'ORPHANED', amountMinor: 4321 });
  });

  it('refunds: role limit, remaining amount, audit', async () => {
    const c = await awaitingPayment();
    const pay = await h.http
      .post('/v1/payments')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ caseIds: [c.id] })
      .expect(201);
    await h.http.post(`/v1/payments/${pay.body.id}/confirm`).set(owner.auth).send({}).expect(200);
    // FINANCE may refund up to 10000 US cents per payment: 850000 paise on an INR one.
    // This payment is too small to reach that, so set an exact INR limit for the test.
    const role = await h.prisma.role.findFirstOrThrow({ where: { code: 'FINANCE' } });
    expect(role.limits).toMatchObject({ refundMinor: 10_000 });
    await h.prisma.role.update({
      where: { id: role.id },
      data: { limits: { refundMinor: 10_000, refundMinor_INR: 10_000 } },
    });
    const big = await h.http
      .post(`/v1/admin/payments/${pay.body.id}/refunds`)
      .set(finance.auth)
      .send({ amountMinor: 20_000, reason: 'Goodwill' });
    expect(big.status).toBe(403);
    const small = await h.http
      .post(`/v1/admin/payments/${pay.body.id}/refunds`)
      .set(finance.auth)
      .send({ amountMinor: 5_000, reason: 'Goodwill' })
      .expect(201);
    expect(small.body).toMatchObject({ amountMinor: 5_000, status: 'PROCESSED' });
    // The limit covers the whole payment: it cannot be split into smaller refunds.
    const split = await h.http
      .post(`/v1/admin/payments/${pay.body.id}/refunds`)
      .set(finance.auth)
      .send({ amountMinor: 6_000, reason: 'Again' });
    expect(split.status).toBe(403);
    await h.prisma.role.update({
      where: { id: role.id },
      data: { limits: { refundMinor: 10_000 } },
    });
    const tooMuch = await h.http
      .post(`/v1/admin/payments/${pay.body.id}/refunds`)
      .set(ops.auth)
      .send({ amountMinor: pay.body.amountMinor, reason: 'All of it' });
    expect(tooMuch.status).toBeGreaterThanOrEqual(400);
    expect(
      (
        await h.http
          .post(`/v1/admin/payments/${pay.body.id}/refunds`)
          .set(owner.auth)
          .send({ amountMinor: 100, reason: 'me' })
      ).status,
    ).toBe(403);
    const after = await h.http
      .get(`/v1/admin/payments/${pay.body.id}`)
      .set(finance.auth)
      .expect(200);
    expect(after.body.refundedMinor).toBe(5_000);

    // Two refunds of everything that is left, at the same moment: only one may go through.
    const left = pay.body.amountMinor - 5_000;
    const both = await Promise.all(
      [1, 2].map((n) =>
        h.http
          .post(`/v1/admin/payments/${pay.body.id}/refunds`)
          .set(finance.auth)
          .send({ amountMinor: left, reason: `Race ${n}` }),
      ),
    );
    expect(both.map((r) => r.status).sort()).toEqual([201, 422]);
  });
});
