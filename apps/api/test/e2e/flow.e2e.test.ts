/**
 * Customer happy path end to end with local drivers:
 * onboarding org -> quote -> create order -> upload (presigned local URLs) ->
 * submit -> staff intake/assign/design/QC -> preview -> approve -> pay (Test)
 * -> bundle download; plus permission denials and the payment gate.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type Harness,
  login,
  type Session,
  startApp,
  TEST_DB,
  uniqueEmail,
  uniquePhone,
} from './harness';

const suite = TEST_DB ? describe : describe.skip;
const FIX = path.join(__dirname, '../../prisma/fixtures');

async function upload(
  h: Harness,
  s: Session,
  orgId: string,
  caseId: string,
  kind: string,
  slot: string | undefined,
  file: string,
) {
  const buf = readFileSync(path.join(FIX, file));
  const sha256 = createHash('sha256').update(buf).digest('hex');
  const p = await h.http
    .post('/v1/files/presign')
    .set(s.auth)
    .set('x-org-id', orgId)
    .send({
      caseId,
      kind,
      slot,
      fileName: file,
      sizeBytes: buf.length,
      contentType: 'model/stl',
      sha256,
    })
    .expect(201);
  expect(p.body.parts).toHaveLength(1);
  const url = new URL(p.body.parts[0].url);
  const put = await h.http
    .put(`${url.pathname}${url.search}`)
    .set('content-type', 'application/octet-stream')
    .send(buf)
    .expect(200);
  const done = await h.http
    .post(`/v1/files/uploads/${p.body.fileId}/complete`)
    .set(s.auth)
    .send({ parts: [{ partNumber: 1, etag: put.headers.etag }], sha256, sizeBytes: buf.length })
    .expect(200);
  expect(done.body).toMatchObject({
    uploadStatus: 'UPLOADED',
    sha256,
    locked: kind.startsWith('OUTPUT_'),
  });
  return done.body as { id: string };
}

suite('order -> pay -> download (e2e)', () => {
  let h: Harness;
  let customer: Session;
  let designer: Session;
  let orgId: string;

  beforeAll(async () => {
    h = await startApp();
    customer = await login(h, uniquePhone());
    // A platform designer with ops powers for intake/assign/QC (staff side is stubbed by permissions).
    const email = uniqueEmail('designer');
    designer = await login(h, email);
    const internal = await h.prisma.organization.findFirstOrThrow({ where: { isInternal: true } });
    const ops = await h.prisma.role.findUniqueOrThrow({ where: { code: 'ADMIN' } });
    await h.prisma.membership.create({
      data: {
        userId: designer.userId,
        organizationId: internal.id,
        roleId: ops.id,
        status: 'ACTIVE',
        joinedAt: new Date(),
      },
    });
  });
  afterAll(async () => {
    await h?.close();
  });

  it('onboards an organisation', async () => {
    const r = await h.http
      .post('/v1/orgs')
      .set(customer.auth)
      .send({
        typeCode: 'CLINIC',
        displayName: 'Smile Clinic',
        countryCode: 'IN',
        billingCurrency: 'INR',
      })
      .expect(201);
    orgId = r.body.id;
    const me = await h.http.get('/v1/me').set(customer.auth).expect(200);
    expect(me.body.memberships[0]).toMatchObject({ organizationId: orgId, roleCode: 'ORG_OWNER' });
    expect(me.body.memberships[0].permissions).toContain('case.create');
  });

  it('runs the whole flow and the quote equals the charged price', async () => {
    const types = await h.http.get('/v1/case-types').set(customer.auth).expect(200);
    const crown = types.body.find((t: { code: string }) => t.code === 'CROWN');
    expect(crown.rxForm.fields.length).toBeGreaterThan(0);
    expect(crown.inputs.filter((i: { required: boolean }) => i.required).length).toBeGreaterThan(0);

    const q = await h.http
      .post('/v1/quote')
      .set(customer.auth)
      .set('x-org-id', orgId)
      .send({ caseTypeCode: 'CROWN', tierCode: 'STANDARD', teeth: [36] })
      .expect(200);
    expect(q.body.currency).toBe('INR');
    expect(q.body.snapshot.lines.length).toBeGreaterThan(0);

    const order = await h.http
      .post('/v1/orders')
      .set(customer.auth)
      .set('x-org-id', orgId)
      .set('idempotency-key', `e2e-${Date.now()}`)
      .send({
        cases: [
          {
            caseTypeCode: 'CROWN',
            tierCode: 'STANDARD',
            teeth: [{ fdi: 36 }],
            rx: { shade: 'A2', material: 'ZIRCONIA', manufacturingMethod: 'MILL' },
            patientReference: 'PT-1',
          },
        ],
      })
      .expect(201);
    const c = order.body.cases[0];
    expect(c).toMatchObject({
      status: 'DRAFT',
      amountMinor: q.body.totalMinor,
      reference: expect.stringMatching(/^DC-\d+$/),
    });

    // submit without files -> 422
    const early = await h.http
      .post(`/v1/cases/${c.id}/submit`)
      .set(customer.auth)
      .send({ expectedTotalMinor: q.body.totalMinor });
    expect(early.status).toBe(422);

    // bad extension -> 400 validation
    const bad = await h.http
      .post('/v1/files/presign')
      .set(customer.auth)
      .send({ caseId: c.id, kind: 'SCAN_PREP', slot: 'prep', fileName: 'scan.exe', sizeBytes: 10 });
    expect(bad.status).toBe(400);

    await upload(h, customer, orgId, c.id, 'SCAN_PREP', 'prep', 'sample-prep-scan.stl');
    await upload(h, customer, orgId, c.id, 'SCAN_OPPOSING', 'opposing', 'sample-opposing-scan.stl');
    await upload(h, customer, orgId, c.id, 'SCAN_BITE', 'bite', 'sample-bite-scan.stl');

    // stale price -> 412
    const stale = await h.http
      .post(`/v1/cases/${c.id}/submit`)
      .set(customer.auth)
      .send({ expectedTotalMinor: q.body.totalMinor + 1 });
    expect(stale.status).toBe(412);
    const sub = await h.http
      .post(`/v1/cases/${c.id}/submit`)
      .set(customer.auth)
      .send({ expectedTotalMinor: q.body.totalMinor })
      .expect(200);
    expect(sub.body.status).toBe('INTAKE_REVIEW');
    expect(sub.body.slaDueAt).toBeTruthy();
    expect(sub.body.priceSnapshot.totalMinor).toBe(q.body.totalMinor);

    // staff side
    const t = (to: string, extra: Record<string, unknown> = {}) =>
      h.http
        .post(`/v1/cases/${c.id}/transition`)
        .set(designer.auth)
        .send({ to, ...extra });
    expect((await t('READY_FOR_ASSIGNMENT')).body.status).toBe('READY_FOR_ASSIGNMENT');
    expect((await t('ASSIGNED', { assigneeUserId: designer.userId })).body.status).toBe('ASSIGNED');
    expect((await t('IN_DESIGN')).body.status).toBe('IN_DESIGN');
    const out = await upload(
      h,
      designer,
      orgId,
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
    expect(v.body.number).toBe(1);
    const qc = await t('PREVIEW_PROCESSING');
    expect(qc.body.status).toBe('PREVIEW_READY');

    // customer sees a watermarked preview, not the final file
    const dv = await h.http
      .get(`/v1/cases/${c.id}/design-versions/${v.body.id}`)
      .set(customer.auth)
      .expect(200);
    expect(dv.body.preview).toMatchObject({ format: 'stl', watermarked: true });
    expect(dv.body.preview.fileId).not.toBe(out.id);
    expect(dv.body.canApprove).toBe(true);
    const pUrl = new URL(dv.body.preview.url);
    const mesh = await h.http
      .get(`${pUrl.pathname}${pUrl.search}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (d: Buffer) => chunks.push(d));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect((mesh.body as Buffer).subarray(0, 29).toString()).toBe('PREVIEW - not for manufacture');
    // final file locked until paid
    const locked = await h.http.get(`/v1/files/${out.id}/download-link`).set(customer.auth);
    expect(locked.status).toBe(402);
    expect((await h.http.get(`/v1/cases/${c.id}/bundle`).set(customer.auth)).status).toBe(402);

    const ap = await h.http
      .post(`/v1/cases/${c.id}/approve`)
      .set(customer.auth)
      .send({ designVersionId: v.body.id })
      .expect(200);
    expect(ap.body.status).toBe('AWAITING_PAYMENT');
    expect(ap.body.allowedActions).toContain('pay');

    const pay = await h.http
      .post('/v1/payments')
      .set(customer.auth)
      .set('x-org-id', orgId)
      .send({ caseIds: [c.id] })
      .expect(201);
    expect(pay.body).toMatchObject({
      provider: 'TEST',
      amountMinor: q.body.totalMinor,
      currency: 'INR',
      status: 'PENDING',
    });
    const conf = await h.http
      .post(`/v1/payments/${pay.body.id}/confirm`)
      .set(customer.auth)
      .send({})
      .expect(200);
    expect(conf.body.status).toBe('CAPTURED');
    // idempotent
    await h.http
      .post(`/v1/payments/${pay.body.id}/confirm`)
      .set(customer.auth)
      .send({})
      .expect(200);

    const detail = await h.http.get(`/v1/cases/${c.id}`).set(customer.auth).expect(200);
    expect(detail.body).toMatchObject({ status: 'FILES_RELEASED', filesReleased: true });
    expect(detail.body.timeline.map((e: { toStatus: string }) => e.toStatus)).toEqual([
      'DRAFT',
      'SUBMITTED',
      'VALIDATING',
      'INTAKE_REVIEW',
      'READY_FOR_ASSIGNMENT',
      'ASSIGNED',
      'IN_DESIGN',
      'IN_QC',
      'PREVIEW_PROCESSING',
      'PREVIEW_READY',
      'APPROVED',
      'AWAITING_PAYMENT',
      'PAID',
      'FILES_RELEASED',
    ]);

    const bundle = await h.http.get(`/v1/cases/${c.id}/bundle`).set(customer.auth).expect(200);
    expect(bundle.body.files).toHaveLength(1);
    const fUrl = new URL(bundle.body.files[0].url);
    const final = await h.http
      .get(`${fUrl.pathname}${fUrl.search}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (d: Buffer) => chunks.push(d));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(
      createHash('sha256')
        .update(final.body as Buffer)
        .digest('hex'),
    ).toBe(
      createHash('sha256')
        .update(readFileSync(path.join(FIX, 'sample-tooth-crown.stl')))
        .digest('hex'),
    );
    expect(
      await h.prisma.downloadEvent.count({ where: { caseId: c.id, fileId: out.id } }),
    ).toBeGreaterThan(0);

    const inbox = await h.http.get('/v1/notifications').set(customer.auth).expect(200);
    expect(inbox.body.items.map((n: { eventCode: string }) => n.eventCode)).toEqual(
      expect.arrayContaining(['CASE_SUBMITTED', 'PREVIEW_READY', 'PAYMENT_DUE', 'FILES_RELEASED']),
    );
    const unread = await h.http
      .get('/v1/notifications/unread-count')
      .set(customer.auth)
      .expect(200);
    expect(unread.body.count).toBeGreaterThan(0);
    await h.http.post('/v1/notifications/read').set(customer.auth).send({ all: true }).expect(204);
    expect((await h.http.get('/v1/notifications/unread-count').set(customer.auth)).body.count).toBe(
      0,
    );
  });

  it('denies what the caller may not do', async () => {
    const outsider = await login(h, uniquePhone());
    const myCase = await h.prisma.case.findFirstOrThrow({ where: { organizationId: orgId } });
    // not a member: case is invisible, org routes forbidden
    expect((await h.http.get(`/v1/cases/${myCase.id}`).set(outsider.auth)).status).toBe(404);
    expect((await h.http.get('/v1/cases').set(outsider.auth).set('x-org-id', orgId)).status).toBe(
      403,
    );
    // a member without case.create (ORG_BILLING) can't create cases
    const billing = await login(h, uniqueEmail('billing'));
    await h.http
      .post(`/v1/orgs/${orgId}/invitations`)
      .set(customer.auth)
      .send({
        identifier: (
          await h.prisma.userIdentifier.findFirstOrThrow({ where: { userId: billing.userId } })
        ).value,
        roleCode: 'ORG_BILLING',
      })
      .expect(201);
    const denied = await h.http
      .post('/v1/orders')
      .set(billing.auth)
      .set('x-org-id', orgId)
      .send({ cases: [{ caseTypeCode: 'CROWN', tierCode: 'STANDARD', teeth: [{ fdi: 11 }] }] });
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe('FORBIDDEN');
    // customers can't use staff transitions or admin endpoints
    expect(
      (
        await h.http
          .post(`/v1/cases/${myCase.id}/transition`)
          .set(customer.auth)
          .send({ to: 'COMPLETED' })
      ).status,
    ).toBe(403);
    expect((await h.http.get('/v1/admin/settings').set(customer.auth)).status).toBe(403);
    // a pure designer only sees cases assigned to them (BR-18)
    const d2 = await login(h, uniqueEmail('designer2'));
    const internal = await h.prisma.organization.findFirstOrThrow({ where: { isInternal: true } });
    const role = await h.prisma.role.findUniqueOrThrow({ where: { code: 'DESIGNER' } });
    await h.prisma.membership.create({
      data: {
        userId: d2.userId,
        organizationId: internal.id,
        roleId: role.id,
        status: 'ACTIVE',
        joinedAt: new Date(),
      },
    });
    expect((await h.http.get(`/v1/cases/${myCase.id}`).set(d2.auth)).status).toBe(404);
    expect(
      (
        await h.http
          .post('/v1/orders')
          .set(d2.auth)
          .set('x-org-id', orgId)
          .send({ cases: [{ caseTypeCode: 'CROWN', tierCode: 'STANDARD', teeth: [{ fdi: 11 }] }] })
      ).status,
    ).toBe(403);
  });

  it('config centre: validates settings and switches modules off', async () => {
    const admin = designer; // ADMIN role
    const bad = await h.http
      .put('/v1/admin/settings/files.rules')
      .set(admin.auth)
      .send({ value: { maxFileBytes: 'big' } });
    expect(bad.status).toBe(400);
    const ok = await h.http
      .put('/v1/admin/settings/files.rules')
      .set(admin.auth)
      .send({
        value: { maxFileBytes: 2 * 1024 ** 3, maxCaseBytes: 4 * 1024 ** 3, signedUrlMinutes: 10 },
      })
      .expect(200);
    expect(ok.body.effective.signedUrlMinutes).toBe(10);
    const logs = await h.http
      .get('/v1/admin/audit-logs')
      .query({ action: 'config.setting' })
      .set(admin.auth)
      .expect(200);
    expect(logs.body.items[0].action).toBe('config.setting.updated');
    await h.http.delete('/v1/admin/settings/files.rules').set(admin.auth).expect(204);
  });
});
