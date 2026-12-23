/** Shared e2e steps: staff sessions by role, an onboarded clinic, a case driven to a given stage. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { expect } from 'vitest';
import { type Harness, login, type Session, uniqueEmail, uniquePhone } from './harness';

export const FIX = path.join(__dirname, '../../prisma/fixtures');

export async function staff(
  h: Harness,
  roleCode: string,
  profile?: { skills: string[]; maxActiveCases?: number },
): Promise<Session> {
  const s = await login(h, uniqueEmail(roleCode.toLowerCase()));
  const internal = await h.prisma.organization.findFirstOrThrow({ where: { isInternal: true } });
  const role = await h.prisma.role.findUniqueOrThrow({ where: { code: roleCode } });
  await h.prisma.membership.create({
    data: {
      userId: s.userId,
      organizationId: internal.id,
      roleId: role.id,
      status: 'ACTIVE',
      joinedAt: new Date(),
    },
  });
  if (profile)
    await h.prisma.designerProfile.create({
      data: {
        userId: s.userId,
        skills: profile.skills,
        maxActiveCases: profile.maxActiveCases ?? 5,
        isFreelancer: roleCode === 'FREELANCER',
      },
    });
  return s;
}

export async function clinic(
  h: Harness,
  name = 'E2E Clinic',
): Promise<{ owner: Session; orgId: string }> {
  const owner = await login(h, uniquePhone());
  const r = await h.http
    .post('/v1/orgs')
    .set(owner.auth)
    .send({ typeCode: 'CLINIC', displayName: name, countryCode: 'IN', billingCurrency: 'INR' })
    .expect(201);
  return { owner, orgId: r.body.id };
}

export async function upload(
  h: Harness,
  s: Session,
  orgId: string,
  caseId: string,
  kind: string,
  slot: string | undefined,
  file: string,
): Promise<{ id: string }> {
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
  return done.body as { id: string };
}

/** Create + upload + submit a crown case, then intake it to READY_FOR_ASSIGNMENT with the ops session. */
export async function readyCase(
  h: Harness,
  owner: Session,
  orgId: string,
  ops: Session,
): Promise<{ id: string; totalMinor: number }> {
  const q = await h.http
    .post('/v1/quote')
    .set(owner.auth)
    .set('x-org-id', orgId)
    .send({ caseTypeCode: 'CROWN', tierCode: 'STANDARD', teeth: [36] })
    .expect(200);
  const order = await h.http
    .post('/v1/orders')
    .set(owner.auth)
    .set('x-org-id', orgId)
    .set('idempotency-key', `e2e-${Date.now()}-${Math.random()}`)
    .send({
      cases: [
        {
          caseTypeCode: 'CROWN',
          tierCode: 'STANDARD',
          teeth: [{ fdi: 36 }],
          rx: { shade: 'A2', material: 'ZIRCONIA', manufacturingMethod: 'MILL' },
          patientReference: 'PT-E2E',
        },
      ],
    })
    .expect(201);
  const c = order.body.cases[0];
  await upload(h, owner, orgId, c.id, 'SCAN_PREP', 'prep', 'sample-prep-scan.stl');
  await upload(h, owner, orgId, c.id, 'SCAN_OPPOSING', 'opposing', 'sample-opposing-scan.stl');
  await upload(h, owner, orgId, c.id, 'SCAN_BITE', 'bite', 'sample-bite-scan.stl');
  await h.http
    .post(`/v1/cases/${c.id}/submit`)
    .set(owner.auth)
    .send({ expectedTotalMinor: q.body.totalMinor })
    .expect(200);
  const r = await h.http
    .post(`/v1/cases/${c.id}/transition`)
    .set(ops.auth)
    .send({ to: 'READY_FOR_ASSIGNMENT' })
    .expect(200);
  expect(r.body.status).toBe('READY_FOR_ASSIGNMENT');
  return { id: c.id, totalMinor: q.body.totalMinor };
}

/** Ops-driven shortcut to PREVIEW_READY (assign -> design -> version -> QC pass via transition). */
export async function toPreviewReady(
  h: Harness,
  owner: Session,
  orgId: string,
  ops: Session,
): Promise<{ id: string; versionId: string; outputId: string }> {
  const c = await readyCase(h, owner, orgId, ops);
  const t = (to: string, extra: Record<string, unknown> = {}) =>
    h.http
      .post(`/v1/cases/${c.id}/transition`)
      .set(ops.auth)
      .send({ to, ...extra })
      .expect(200);
  await t('ASSIGNED', { assigneeUserId: ops.userId });
  await t('IN_DESIGN');
  const out = await upload(
    h,
    ops,
    orgId,
    c.id,
    'OUTPUT_RESTORATION',
    undefined,
    'sample-tooth-crown.stl',
  );
  const v = await h.http
    .post(`/v1/cases/${c.id}/design-versions`)
    .set(ops.auth)
    .send({ outputFileIds: [out.id] })
    .expect(201);
  const r = await t('PREVIEW_PROCESSING');
  expect(r.body.status).toBe('PREVIEW_READY');
  return { id: c.id, versionId: v.body.id, outputId: out.id };
}

export function binary(req: import('supertest').Test) {
  return req.buffer(true).parse((res, cb) => {
    const chunks: Buffer[] = [];
    res.on('data', (d: Buffer) => chunks.push(d));
    res.on('end', () => cb(null, Buffer.concat(chunks)));
  });
}
