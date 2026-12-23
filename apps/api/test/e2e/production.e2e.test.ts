/**
 * Phase 2 production path: subscribe (credits) -> designer claim -> version ->
 * QC fail (rework) -> v2 -> QC pass -> approve consumes credits -> earnings;
 * partial cover + staff cancel refunds the credits.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, type Session, startApp, TEST_DB } from './harness';
import { clinic, readyCase, staff, toPreviewReady, upload } from './helpers';

const suite = TEST_DB ? describe : describe.skip;
const ALL_SKILLS = [
  'crown_bridge',
  'implant',
  'aesthetic',
  'guided_surgery',
  'removable',
  'denture',
  'ortho',
];

suite('designer + QC + credits (e2e)', () => {
  let h: Harness;
  let ops: Session;
  let designer: Session;
  let qc: Session;
  let owner: Session;
  let orgId: string;

  beforeAll(async () => {
    h = await startApp();
    ops = await staff(h, 'ADMIN');
    designer = await staff(h, 'DESIGNER', { skills: ['crown_bridge'] });
    qc = await staff(h, 'QC_REVIEWER', { skills: ALL_SKILLS });
    ({ owner, orgId } = await clinic(h, 'Credits Clinic'));
  });
  afterAll(async () => {
    await h?.close();
  });

  it('returns JSON null (not an empty body) before the org subscribes', async () => {
    const r = await h.http.get('/v1/subscription').set(owner.auth).expect(200);
    expect(r.headers['content-type']).toMatch(/application\/json/);
    expect(r.text).toBe('null');
  });

  it('lists public plans without a session, safe fields only, in the asked currency', async () => {
    const r = await h.http.get('/v1/public/plans?currency=inr').expect(200);
    const starter = r.body.find((p: { code: string }) => p.code === 'CLINIC_STARTER');
    expect(starter).toMatchObject({ currency: 'INR', priceMinor: starter.prices.INR });
    expect(starter.monthlyCreditsCenti).toBeGreaterThan(0);
    expect(Array.isArray(starter.highlights)).toBe(true);
    for (const leaked of ['id', 'organizationId', 'visibility', 'providerPlanIds', 'meta'])
      expect(starter).not.toHaveProperty(leaked);
    const usd = await h.http.get('/v1/public/plans').expect(200);
    expect(usd.body.length).toBe(r.body.length);
    await h.http.get('/v1/public/plans?currency=rupees').expect(400);
  });

  it('serves the public catalogue (case types, tiers, list prices) without a session', async () => {
    const r = await h.http.get('/v1/public/catalog?currency=inr').expect(200);
    expect(r.body.currency).toBe('INR');
    expect(r.body.tiers.map((t: { code: string }) => t.code)).toEqual(
      expect.arrayContaining(['STANDARD', 'EXPRESS', 'RUSH']),
    );
    const crown = r.body.caseTypes.find((c: { code: string }) => c.code === 'CROWN');
    expect(crown).toMatchObject({ basis: 'PER_UNIT', units: 1 });
    if (r.body.priced) {
      const std = crown.prices.find((p: { tierCode: string }) => p.tierCode === 'STANDARD');
      const rush = crown.prices.find((p: { tierCode: string }) => p.tierCode === 'RUSH');
      expect(std.totalMinor).toBeGreaterThan(0);
      expect(rush.totalMinor).toBeGreaterThan(std.totalMinor);
    }
    for (const leaked of ['id', 'inputs', 'rxForm', 'regulatoryNotes', 'skill'])
      expect(crown).not.toHaveProperty(leaked);
    await h.http.get('/v1/public/catalog?currency=rupees').expect(400);
  });

  it('subscribes with the Test provider and receives the plan credits', async () => {
    const plans = await h.http.get('/v1/plans').set(owner.auth).expect(200);
    const starter = plans.body.find((p: { code: string }) => p.code === 'CLINIC_STARTER');
    expect(starter.prices.INR).toBeGreaterThan(0);
    const sub = await h.http
      .post('/v1/subscription')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ planCode: 'CLINIC_STARTER', currency: 'INR', provider: 'TEST' })
      .expect(201);
    expect(sub.body).toMatchObject({
      status: 'PENDING',
      currency: 'INR',
      pendingPayment: { provider: 'TEST', amountMinor: starter.prices.INR },
    });
    // A second subscribe while one is pending replaces it (no double plans).
    await h.http
      .post(`/v1/payments/${sub.body.pendingPayment.id}/confirm`)
      .set(owner.auth)
      .send({})
      .expect(200);
    const cur = await h.http.get('/v1/subscription').set(owner.auth).expect(200);
    expect(cur.body).toMatchObject({
      status: 'ACTIVE',
      creditsBalanceCenti: starter.includedCreditsCenti,
      pendingPayment: null,
    });
    const credits = await h.http.get('/v1/credits').set(owner.auth).expect(200);
    expect(credits.body.entries[0]).toMatchObject({
      type: 'GRANT',
      amountCenti: starter.includedCreditsCenti,
    });
    // invoice issued for the subscription payment
    const inv = await h.http.get('/v1/invoices').set(owner.auth).expect(200);
    expect(inv.body.items[0]).toMatchObject({
      totalMinor: starter.prices.INR,
      currency: 'INR',
      number: expect.stringMatching(/^DC\/\d{4}-\d{2}\/\d{5}$/),
    });
    // quote now says "covered by credits"
    const q = await h.http
      .post('/v1/quote')
      .set(owner.auth)
      .send({ caseTypeCode: 'CROWN', tierCode: 'STANDARD', teeth: [36] })
      .expect(200);
    expect(q.body.coverage).toMatchObject({
      status: 'COVERED',
      coveredByCredits: true,
      payMinor: 0,
    });
  });

  it('claim -> design -> QC fail -> rework -> QC pass -> approve (credits) -> earnings', async () => {
    const c = await readyCase(h, owner, orgId, ops);
    // The test DB keeps cases from earlier runs and the queue is SLA-sorted, so
    // page through it rather than assume the new case lands on page 1.
    let row: { caseId: string; reference: string } | undefined;
    let cursor: string | undefined;
    for (let page = 0; page < 50 && !row; page++) {
      const queue = await h.http
        .get('/v1/designer/queue')
        .query({ scope: 'unassigned', limit: 100, ...(cursor ? { cursor } : {}) })
        .set(designer.auth)
        .expect(200);
      row = queue.body.items.find((i: { caseId: string }) => i.caseId === c.id);
      cursor = queue.body.nextCursor ?? undefined;
      if (!cursor) break;
    }
    expect(row).toBeTruthy();
    expect(JSON.stringify(row)).not.toContain('PT-E2E'); // de-identified queue

    const claim = await h.http
      .post(`/v1/designer/cases/${c.id}/claim`)
      .set(designer.auth)
      .expect(200);
    expect(claim.body).toMatchObject({ status: 'ASSIGNED', designerUserId: designer.userId });
    // someone else can't claim it now
    const other = await staff(h, 'DESIGNER', { skills: ['crown_bridge'] });
    expect((await h.http.post(`/v1/designer/cases/${c.id}/claim`).set(other.auth)).status).toBe(
      409,
    );

    await h.http
      .post(`/v1/cases/${c.id}/transition`)
      .set(designer.auth)
      .send({ to: 'IN_DESIGN' })
      .expect(200);
    // The assigned designer loads the real self-check list; another designer can't.
    const self = await h.http
      .get(`/v1/designer/cases/${c.id}/self-check`)
      .set(designer.auth)
      .expect(200);
    expect(self.body.map((r: { code: string }) => r.code)).toEqual(
      expect.arrayContaining(['MARGIN', 'CONTACTS', 'OCCLUSION']),
    );
    expect([403, 404]).toContain(
      (await h.http.get(`/v1/designer/cases/${c.id}/self-check`).set(other.auth)).status,
    );
    const out1 = await upload(
      h,
      designer,
      orgId,
      c.id,
      'OUTPUT_RESTORATION',
      undefined,
      'sample-tooth-crown.stl',
    );
    const v1 = await h.http
      .post(`/v1/cases/${c.id}/design-versions`)
      .set(designer.auth)
      .send({ outputFileIds: [out1.id], notes: 'First pass' })
      .expect(201);
    expect((await h.http.get(`/v1/cases/${c.id}`).set(designer.auth).expect(200)).body.status).toBe(
      'IN_QC',
    );

    // designer can't QC
    expect(
      (
        await h.http
          .post(`/v1/qc/cases/${c.id}/review`)
          .set(designer.auth)
          .send({ designVersionId: v1.body.id, result: 'PASS' })
      ).status,
    ).toBe(403);

    // A new QC case is in the reviewer's "waiting" list, not yet in their own list.
    const has = (b: { items: { caseId: string }[] }) => b.items.some((i) => i.caseId === c.id);
    const pool = await h.http
      .get('/v1/qc/queue')
      .query({ scope: 'unassigned', q: row!.reference })
      .set(qc.auth)
      .expect(200);
    expect(has(pool.body)).toBe(true);
    expect(has((await h.http.get('/v1/qc/queue').set(qc.auth).expect(200)).body)).toBe(false);
    const qq = await h.http
      .get('/v1/qc/queue')
      .query({ scope: 'all', q: row!.reference })
      .set(qc.auth)
      .expect(200);
    expect(qq.body.items.some((i: { caseId: string }) => i.caseId === c.id)).toBe(true);
    const view = await h.http.post(`/v1/qc/cases/${c.id}/claim`).set(qc.auth).expect(200);
    const required = view.body.checklist
      .filter((r: { required: boolean }) => r.required)
      .map((r: { code: string }) => r.code);
    expect(required).toEqual(expect.arrayContaining(['MARGIN', 'CONTACTS', 'OCCLUSION']));
    // missing required rows on PASS -> 400
    const incomplete = await h.http
      .post(`/v1/qc/cases/${c.id}/review`)
      .set(qc.auth)
      .send({ designVersionId: v1.body.id, result: 'PASS', checklist: { MARGIN: true } });
    expect(incomplete.status).toBe(400);

    const fail = await h.http
      .post(`/v1/qc/cases/${c.id}/review`)
      .set(qc.auth)
      .send({
        designVersionId: v1.body.id,
        result: 'FAIL',
        checklist: { MARGIN: false },
        reasonCodes: ['MARGIN'],
        notes: 'Open margin distal',
      })
      .expect(200);
    expect(fail.body.reviews[0]).toMatchObject({
      result: 'FAIL',
      reasonCodes: expect.arrayContaining(['MARGIN']),
    });
    const afterFail = await h.http.get(`/v1/cases/${c.id}`).set(designer.auth).expect(200);
    expect(afterFail.body.status).toBe('IN_DESIGN');
    expect(
      afterFail.body.designerNotes.some(
        (n: { visibility: string; body: string }) =>
          n.visibility === 'INTERNAL' && n.body.includes('Open margin'),
      ),
    ).toBe(true);
    // the customer never sees internal QC notes
    const cust = await h.http.get(`/v1/cases/${c.id}`).set(owner.auth).expect(200);
    expect(
      cust.body.designerNotes.every((n: { visibility: string }) => n.visibility === 'CUSTOMER'),
    ).toBe(true);
    expect(JSON.stringify(cust.body)).not.toContain('Open margin');
    const notes = await h.http.get('/v1/notifications').set(designer.auth).expect(200);
    expect(notes.body.items.map((n: { eventCode: string }) => n.eventCode)).toEqual(
      expect.arrayContaining(['CASE_ASSIGNED', 'QC_FAILED']),
    );
    // customer can't write internal notes; designer can
    expect(
      (
        await h.http
          .post(`/v1/cases/${c.id}/notes`)
          .set(owner.auth)
          .send({ body: 'x', visibility: 'INTERNAL' })
      ).status,
    ).toBe(403);
    await h.http
      .post(`/v1/cases/${c.id}/notes`)
      .set(designer.auth)
      .send({ body: 'Fixed the distal margin', visibility: 'INTERNAL' })
      .expect(201);

    const out2 = await upload(
      h,
      designer,
      orgId,
      c.id,
      'OUTPUT_RESTORATION',
      undefined,
      'sample-tooth-crown.stl',
    );
    const v2 = await h.http
      .post(`/v1/cases/${c.id}/design-versions`)
      .set(designer.auth)
      .send({ outputFileIds: [out2.id] })
      .expect(201);
    expect(v2.body.number).toBe(2);
    const pass = await h.http
      .post(`/v1/qc/cases/${c.id}/review`)
      .set(qc.auth)
      .send({
        designVersionId: v2.body.id,
        result: 'PASS',
        checklist: Object.fromEntries(required.map((r: string) => [r, true])),
      })
      .expect(200);
    expect(pass.body.reviews.map((r: { result: string }) => r.result)).toEqual(['FAIL', 'PASS']);
    const ready = await h.http.get(`/v1/cases/${c.id}`).set(owner.auth).expect(200);
    expect(ready.body).toMatchObject({ status: 'PREVIEW_READY', coveredByCredits: null }); // decided at approval

    const before = (await h.http.get('/v1/credits').set(owner.auth)).body.balanceCenti as number;
    const ap = await h.http
      .post(`/v1/cases/${c.id}/approve`)
      .set(owner.auth)
      .send({ designVersionId: v2.body.id })
      .expect(200);
    expect(ap.body.status).toBe('FILES_RELEASED'); // fully covered: nothing to pay
    const after = await h.http.get('/v1/credits').set(owner.auth).expect(200);
    expect(after.body.balanceCenti).toBe(before - 100);
    expect(after.body.entries[0]).toMatchObject({ type: 'DEBIT', amountCenti: -100, caseId: c.id });

    const earn = await h.http.get('/v1/designer/earnings').set(designer.auth).expect(200);
    expect(earn.body.items).toHaveLength(1);
    expect(earn.body.items[0]).toMatchObject({
      caseId: c.id,
      type: 'CASE',
      creditsCenti: 100,
      amountMinor: 25_000,
      status: 'PENDING',
    });
    // finance pays it out
    const paid = await h.http
      .post('/v1/admin/designer-earnings/mark-paid')
      .set(ops.auth)
      .send({ ids: [earn.body.items[0].id] })
      .expect(200);
    expect(paid.body.updated).toBe(1);
  });

  it('partial cover debits what is left; a staff cancel refunds it', async () => {
    const bal = (await h.http.get('/v1/credits').set(owner.auth)).body.balanceCenti as number;
    await h.http
      .post(`/v1/admin/orgs/${orgId}/credits/adjust`)
      .set(ops.auth)
      .send({
        amountCenti: -(bal - 30),
        reason: 'e2e: leave 0.3 credits',
        idempotencyKey: `drain-${Date.now()}`,
      })
      .expect(201);
    // can't overdraw
    expect(
      (
        await h.http
          .post(`/v1/admin/orgs/${orgId}/credits/adjust`)
          .set(ops.auth)
          .send({ amountCenti: -1000, reason: 'too much' })
      ).status,
    ).toBe(422);
    const c = await toPreviewReady(h, owner, orgId, ops);
    const ap = await h.http
      .post(`/v1/cases/${c.id}/approve`)
      .set(owner.auth)
      .send({ designVersionId: c.versionId })
      .expect(200);
    expect(ap.body.status).toBe('AWAITING_PAYMENT');
    expect(ap.body.amountMinor).toBeGreaterThan(0);
    expect((await h.http.get('/v1/credits').set(owner.auth)).body.balanceCenti).toBe(0);

    await h.http
      .post(`/v1/cases/${c.id}/transition`)
      .set(ops.auth)
      .send({ to: 'CANCELLED', reasonCode: 'CUSTOMER_REQUEST', note: 'e2e' })
      .expect(200);
    const credits = await h.http.get('/v1/credits').set(owner.auth).expect(200);
    expect(credits.body.balanceCenti).toBe(30);
    expect(credits.body.entries[0]).toMatchObject({
      type: 'REFUND',
      amountCenti: 30,
      caseId: c.id,
    });
    // idempotent: a second cancel attempt changes nothing
    await h.http
      .post(`/v1/cases/${c.id}/transition`)
      .set(ops.auth)
      .send({ to: 'CANCELLED', reasonCode: 'CUSTOMER_REQUEST' });
    expect((await h.http.get('/v1/credits').set(owner.auth)).body.balanceCenti).toBe(30);
  });

  it('assigns by strategy, unassigns and reassigns', async () => {
    await h.prisma.creditLedger.create({
      data: { organizationId: orgId, type: 'ADJUSTMENT', amountCenti: 1000, reason: 'e2e top-up' },
    });
    const c = await readyCase(h, owner, orgId, ops);
    const auto = await h.http.post(`/v1/cases/${c.id}/assign`).set(ops.auth).send({}).expect(200);
    expect(auto.body.status).toBe('ASSIGNED');
    expect(auto.body.designerUserId).toBeTruthy();
    const un = await h.http
      .post(`/v1/cases/${c.id}/unassign`)
      .set(ops.auth)
      .send({ reasonCode: 'REBALANCE', note: 'e2e' })
      .expect(200);
    expect(un.body).toMatchObject({ status: 'READY_FOR_ASSIGNMENT', designerUserId: null });
    const re = await h.http
      .post(`/v1/cases/${c.id}/assign`)
      .set(ops.auth)
      .send({ designerUserId: designer.userId })
      .expect(200);
    expect(re.body.designerUserId).toBe(designer.userId);
    // only designers can be assignees
    expect(
      (
        await h.http
          .post(`/v1/cases/${c.id}/assign`)
          .set(ops.auth)
          .send({ designerUserId: owner.userId })
      ).status,
    ).toBe(400);
    const profiles = await h.http.get('/v1/admin/designers').set(ops.auth).expect(200);
    expect(profiles.body.some((p: { userId: string }) => p.userId === designer.userId)).toBe(true);
  });
});
