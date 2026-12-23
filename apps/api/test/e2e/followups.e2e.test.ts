/**
 * Follow-ups for web + mobile: designer "next case", job retry, admin roles list,
 * a case's open payment, and the credits-covered notification.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, type Session, startApp, TEST_DB } from './harness';
import { clinic, readyCase, staff, toPreviewReady, upload } from './helpers';

const suite = TEST_DB ? describe : describe.skip;

suite('follow-ups (e2e)', () => {
  let h: Harness;
  let admin: Session;
  let ops: Session;
  let owner: Session;
  let orgId: string;

  beforeAll(async () => {
    h = await startApp();
    admin = await staff(h, 'ADMIN');
    ops = await staff(h, 'OPERATIONS');
    ({ owner, orgId } = await clinic(h, 'Follow-up Clinic'));
  });
  afterAll(async () => {
    await h?.close();
  });

  it('POST /designer/queue/next assigns the most urgent case I can take; 204 when none; 412 at capacity', async () => {
    const me = await staff(h, 'DESIGNER', { skills: ['crown_bridge'], maxActiveCases: 1 });
    const c = await readyCase(h, owner, orgId, admin);
    // make it the most urgent claimable case in the shared test DB
    await h.prisma.case.update({
      where: { id: c.id },
      data: { slaDueAt: new Date('2000-01-01T00:00:00Z') },
    });

    const r = await h.http.post('/v1/designer/queue/next').set(me.auth).expect(200);
    expect(r.body).toMatchObject({ caseId: c.id, status: 'ASSIGNED', designerUserId: me.userId });
    const audit = await h.prisma.auditLog.findFirst({
      where: { entityId: c.id, action: 'case.assigned' },
    });
    expect(audit).toBeTruthy();
    // capacity 1 is now used
    expect((await h.http.post('/v1/designer/queue/next').set(me.auth)).status).toBe(412);

    // a designer whose skill nothing needs gets 204 and no body
    const nobody = await staff(h, 'DESIGNER', { skills: ['e2e_no_such_skill'] });
    const none = await h.http.post('/v1/designer/queue/next').set(nobody.auth);
    expect(none.status).toBe(204);
    expect(none.text).toBe('');
    // customers can't
    expect((await h.http.post('/v1/designer/queue/next').set(owner.auth)).status).toBe(403);
  });

  it('POST /admin/monitoring/jobs/:id/retry requeues FAILED/DEAD jobs with an audited reason', async () => {
    const job = await h.prisma.job.create({
      data: {
        type: 'e2e.noop',
        status: 'DEAD',
        attempts: 5,
        maxAttempts: 5,
        lastError: 'boom',
        runAt: new Date('2030-01-01'),
      },
    });
    try {
      expect(
        (await h.http.post(`/v1/admin/monitoring/jobs/${job.id}/retry`).set(ops.auth).send({}))
          .status,
      ).toBe(400);
      const designer = await staff(h, 'DESIGNER', { skills: ['ortho'] });
      expect(
        (
          await h.http
            .post(`/v1/admin/monitoring/jobs/${job.id}/retry`)
            .set(designer.auth)
            .send({ reason: 'try again' })
        ).status,
      ).toBe(403);

      const r = await h.http
        .post(`/v1/admin/monitoring/jobs/${job.id}/retry`)
        .set(ops.auth)
        .send({ reason: 'Worker fixed' })
        .expect(200);
      expect(r.body).toMatchObject({ id: job.id, status: 'QUEUED', attempts: 0, type: 'e2e.noop' });
      expect(new Date(r.body.runAt).getTime()).toBeLessThanOrEqual(Date.now());
      const log = await h.prisma.auditLog.findFirst({
        where: { entityId: job.id, action: 'job.retried' },
      });
      expect(log).toMatchObject({ actorUserId: ops.userId, reason: 'Worker fixed' });
      // already queued -> conflict
      expect(
        (
          await h.http
            .post(`/v1/admin/monitoring/jobs/${job.id}/retry`)
            .set(ops.auth)
            .send({ reason: 'again' })
        ).status,
      ).toBe(409);
      expect(
        (
          await h.http
            .post('/v1/admin/monitoring/jobs/nope/retry')
            .set(ops.auth)
            .send({ reason: 'again' })
        ).status,
      ).toBe(404);
    } finally {
      await h.prisma.jobRun.deleteMany({ where: { jobId: job.id } });
      await h.prisma.job.delete({ where: { id: job.id } });
    }
  });

  it('GET /admin/roles lists roles with permissions; customers are refused', async () => {
    const r = await h.http.get('/v1/admin/roles').set(admin.auth).expect(200);
    const byCode = new Map(r.body.map((x: { code: string }) => [x.code, x]));
    expect(byCode.get('OPERATIONS')).toMatchObject({
      scope: 'PLATFORM',
      permissions: expect.arrayContaining(['monitoring.manage', 'case.assign']),
    });
    expect(byCode.get('FINANCE')).toMatchObject({ limits: { refundMinor: 10_000 } });
    expect((byCode.get('ADMIN') as { memberCount: number }).memberCount).toBeGreaterThan(0);
    const org = await h.http
      .get('/v1/admin/roles')
      .query({ scope: 'ORGANIZATION' })
      .set(admin.auth)
      .expect(200);
    expect(org.body.every((x: { scope: string }) => x.scope === 'ORGANIZATION')).toBe(true);
    expect(org.body.map((x: { code: string }) => x.code)).toContain('ORG_OWNER');
    expect((await h.http.get('/v1/admin/roles').set(owner.auth)).status).toBe(403);
  });

  it('exposes the open payment on the case so a bank transfer can be resumed', async () => {
    const c = await toPreviewReady(h, owner, orgId, admin);
    await h.http
      .post(`/v1/cases/${c.id}/approve`)
      .set(owner.auth)
      .send({ designVersionId: c.versionId })
      .expect(200);
    expect((await h.http.get(`/v1/cases/${c.id}`).set(owner.auth)).body.openPayment).toBeNull();
    const pay = await h.http
      .post('/v1/payments')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ caseIds: [c.id], provider: 'BANK_TRANSFER' })
      .expect(201);
    const detail = await h.http.get(`/v1/cases/${c.id}`).set(owner.auth).expect(200);
    expect(detail.body.openPayment).toEqual({
      id: pay.body.id,
      provider: 'BANK_TRANSFER',
      status: 'PENDING',
      amountMinor: pay.body.amountMinor,
      currency: 'INR',
    });
    await h.http
      .post(`/v1/payments/${pay.body.id}/bank-transfer`)
      .set(owner.auth)
      .send({ reference: `UTRFU${Date.now()}` })
      .expect(200);
    const p = await h.http.get(`/v1/cases/${c.id}/payment`).set(owner.auth).expect(200);
    expect(p.body).toEqual({
      openPayment: expect.objectContaining({ id: pay.body.id, status: 'VERIFYING' }),
    });
    const stranger = await clinic(h, 'Stranger Clinic');
    expect([403, 404]).toContain(
      (await h.http.get(`/v1/cases/${c.id}/payment`).set(stranger.owner.auth)).status,
    );
  });

  it('credit-covered approval sends "Covered by plan credits", not "Payment received ₹0.00"', async () => {
    const sub = await h.http
      .post('/v1/subscription')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ planCode: 'CLINIC_STARTER', currency: 'INR', provider: 'TEST' })
      .expect(201);
    await h.http
      .post(`/v1/payments/${sub.body.pendingPayment.id}/confirm`)
      .set(owner.auth)
      .send({})
      .expect(200);
    const c = await toPreviewReady(h, owner, orgId, admin);
    const ap = await h.http
      .post(`/v1/cases/${c.id}/approve`)
      .set(owner.auth)
      .send({ designVersionId: c.versionId })
      .expect(200);
    expect(ap.body.status).toBe('FILES_RELEASED');
    const inbox = await h.http
      .get('/v1/notifications')
      .query({ limit: 50 })
      .set(owner.auth)
      .expect(200);
    const mine = inbox.body.items.filter((n: { caseId: string | null }) => n.caseId === c.id);
    const codes = mine.map((n: { eventCode: string }) => n.eventCode);
    expect(codes).toContain('COVERED_BY_CREDITS');
    expect(codes).not.toContain('PAYMENT_RECEIVED');
    const covered = mine.find((n: { eventCode: string }) => n.eventCode === 'COVERED_BY_CREDITS');
    expect(covered.title).toBe('Covered by plan credits');
    expect(covered.body).not.toContain('0.00');
  });
  it('the assigned designer sends a revision draft straight from REVISION_REQUESTED', async () => {
    const c = await toPreviewReady(h, owner, orgId, admin);
    const designer = await staff(h, 'DESIGNER', { skills: ['crown_bridge'] });
    // Hand the case to a real designer (no case.assign, so it can't move the case itself).
    await h.prisma.assignment.updateMany({
      where: { caseId: c.id, endedAt: null },
      data: { endedAt: new Date() },
    });
    await h.prisma.assignment.create({
      data: { caseId: c.id, userId: designer.userId, role: 'DESIGNER' },
    });
    await h.prisma.case.update({
      where: { id: c.id },
      data: { assignedDesignerId: designer.userId },
    });
    await h.http
      .post(`/v1/cases/${c.id}/request-changes`)
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ designVersionId: c.versionId, comment: 'Open the contact a little' })
      .expect(200);
    const team = await h.prisma.organization.findFirstOrThrow({ where: { isInternal: true } });
    const out = await upload(
      h,
      designer,
      team.id,
      c.id,
      'OUTPUT_RESTORATION',
      undefined,
      'sample-tooth-crown.stl',
    );
    const v = await h.http
      .post(`/v1/cases/${c.id}/design-versions`)
      .set(designer.auth)
      .send({ outputFileIds: [out.id] })
      .expect(201);
    expect(v.body.number).toBe(2);
    const row = await h.prisma.case.findUniqueOrThrow({ where: { id: c.id } });
    expect(['IN_QC', 'PREVIEW_PROCESSING', 'PREVIEW_READY']).toContain(row.status);
  });
  it('designer clarification: hold from design, the dentist answers, it returns to the same designer', async () => {
    const c = await readyCase(h, owner, orgId, admin);
    const designer = await staff(h, 'DESIGNER', { skills: ['crown_bridge'] });
    await h.http
      .post(`/v1/cases/${c.id}/assign`)
      .set(admin.auth)
      .send({ designerUserId: designer.userId })
      .expect(200);
    const move = (s: Session, body: Record<string, unknown>) =>
      h.http.post(`/v1/cases/${c.id}/transition`).set(s.auth).send(body);
    await move(designer, { to: 'IN_DESIGN' }).expect(200);
    const held = await move(designer, {
      to: 'ON_HOLD',
      reasonCode: 'CLARIFICATION',
      note: 'Which shade, A2 or A3?',
    }).expect(200);
    expect(held.body.status).toBe('ON_HOLD');
    // The alert names the reason, not its code.
    const alert = await h.prisma.notification.findFirst({
      where: {
        userId: owner.userId,
        title: { contains: (held.body as { reference: string }).reference },
      },
      orderBy: { createdAt: 'desc' },
    });
    expect(alert?.body).toContain('Clarification needed');
    expect(alert?.body).not.toContain('CLARIFICATION');

    // The dentist sees the question and can send the case back.
    const seen = await h.http
      .get(`/v1/cases/${c.id}`)
      .set(owner.auth)
      .set('x-org-id', orgId)
      .expect(200);
    expect(seen.body.allowedActions).toContain('resubmit');
    const back = await h.http
      .post(`/v1/cases/${c.id}/resubmit`)
      .set(owner.auth)
      .set('x-org-id', orgId)
      .expect(200);
    expect(back.body.status).toBe('IN_DESIGN');
    const row = await h.prisma.case.findUniqueOrThrow({ where: { id: c.id } });
    expect(row.assignedDesignerId).toBe(designer.userId);
    expect(row.slaPausedAt).toBeNull();

    // The designer can also resume on their own (answer came in the chat).
    await move(designer, {
      to: 'ON_HOLD',
      reasonCode: 'CLARIFICATION',
      note: 'Margin on 36?',
    }).expect(200);
    await move(designer, { to: 'IN_DESIGN' }).expect(200);
    await h.prisma.case.update({ where: { id: c.id }, data: { status: 'CANCELLED' } });
  });
});
