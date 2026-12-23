/**
 * Phase 3 data rights + PHI controls (e2e): consent records, personal-data
 * export (async ZIP + signed link), account deletion (grace period, cancel,
 * last-owner block + ownership transfer, anonymisation by the hourly cron,
 * financial records kept), PHI column encryption, PHI access log.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, login, type Session, startApp, TEST_DB, uniquePhone } from './harness';
import { binary, clinic, readyCase, staff } from './helpers';

const suite = TEST_DB ? describe : describe.skip;
const CRON = { Authorization: 'Bearer e2e-cron-secret-0123456789abcdef' };

suite('privacy / data rights (e2e)', () => {
  let h: Harness;
  let ops: Session;

  beforeAll(async () => {
    h = await startApp();
    ops = await staff(h, 'ADMIN');
  });
  afterAll(async () => {
    await h?.close();
  });

  it('publishes the deletion policy without a session (Play Data-safety page)', async () => {
    const r = await h.http.get('/v1/public/account-deletion').expect(200);
    expect(r.body).toMatchObject({
      graceDays: expect.any(Number),
      outputsDays: expect.any(Number),
      caseFilesDays: expect.any(Number),
    });
  });

  it('records consents append-only and reports what still needs accepting', async () => {
    const u = await login(h, uniquePhone());
    const first = await h.http.get('/v1/me/consents').set(u.auth).expect(200);
    expect(first.body.needsAcceptance).toBe(true);
    const { terms, privacy } = first.body.required;
    const bad = await h.http
      .post('/v1/me/consents')
      .set(u.auth)
      .send({ consents: [{ kind: 'TERMS', granted: true }] });
    expect(bad.status).toBe(400);
    const r = await h.http
      .post('/v1/me/consents')
      .set(u.auth)
      .send({
        source: 'signup',
        consents: [
          { kind: 'TERMS', version: terms, granted: true },
          { kind: 'PRIVACY', version: privacy, granted: true },
          { kind: 'MARKETING', granted: true },
        ],
      })
      .expect(200);
    expect(r.body.needsAcceptance).toBe(false);
    await h.http
      .post('/v1/me/consents')
      .set(u.auth)
      .send({ consents: [{ kind: 'MARKETING', granted: false }] })
      .expect(200);
    const now = await h.http.get('/v1/me/consents').set(u.auth).expect(200);
    expect(now.body.current.find((c: { kind: string }) => c.kind === 'MARKETING').granted).toBe(
      false,
    );
    expect(await h.prisma.consentRecord.count({ where: { userId: u.userId } })).toBe(4);
    // Hundreds of later cookie choices must not make the app ask for the terms again.
    await h.prisma.consentRecord.createMany({
      data: Array.from({ length: 250 }, () => ({
        userId: u.userId,
        kind: 'ANALYTICS',
        version: '1',
        granted: false,
      })),
    });
    const later = await h.http.get('/v1/me/consents').set(u.auth).expect(200);
    expect(later.body.needsAcceptance).toBe(now.body.needsAcceptance);
    expect(later.body.current.some((c: { kind: string }) => c.kind === 'TERMS')).toBe(true);
    // Evidence is append-only at the database.
    await expect(
      h.prisma.consentRecord.updateMany({ where: { userId: u.userId }, data: { granted: false } }),
    ).rejects.toThrow(/append-only/);
  });

  it('exports personal data as an async ZIP behind a short-lived link', async () => {
    const { owner } = await clinic(h, 'Export Clinic');
    const none = await h.http.get('/v1/me/export').set(owner.auth).expect(200);
    expect(none.body.export).toBeNull();
    const req = await h.http.post('/v1/me/export').set(owner.auth).expect(202);
    expect(req.body.status).toBe('QUEUED');
    // Asking again while queued returns the same export.
    const again = await h.http.post('/v1/me/export').set(owner.auth).expect(202);
    expect(again.body.id).toBe(req.body.id);
    await h.http
      .post('/v1/internal/jobs/trigger')
      .set(CRON)
      .send({ types: ['privacy.export'] })
      .expect(200);
    const st = await h.http.get(`/v1/me/export/${req.body.id}`).set(owner.auth).expect(200);
    expect(st.body.status).toBe('READY');
    expect(st.body.sizeBytes).toBeGreaterThan(100);
    const url = new URL(st.body.downloadUrl);
    const zip = await binary(h.http.get(`${url.pathname}${url.search}`)).expect(200);
    const buf = zip.body as Buffer;
    expect(buf.subarray(0, 2).toString()).toBe('PK');
    for (const f of ['profile.json', 'organisations.json', 'cases.json', 'invoices.json'])
      expect(buf.includes(Buffer.from(f))).toBe(true);
    // Someone else can't see it.
    const other = await login(h, uniquePhone());
    expect((await h.http.get(`/v1/me/export/${req.body.id}`).set(other.auth)).status).toBe(404);
  });

  it('encrypts patient references at rest and logs PHI access', async () => {
    const { owner, orgId } = await clinic(h, 'PHI Clinic');
    const c = await readyCase(h, owner, orgId, ops);
    const [raw] = await h.prisma.$queryRaw<{ patientReference: string; rx: { notes?: string } }[]>`
      SELECT "patientReference", "rx" FROM "Case" WHERE "id" = ${c.id}`;
    expect(raw!.patientReference.startsWith('enc:v1:')).toBe(true);
    expect(raw!.patientReference).not.toContain('PT-E2E');
    const detail = await h.http.get(`/v1/cases/${c.id}`).set(owner.auth).expect(200);
    expect(detail.body.patientReference).toBe('PT-E2E');
    const found = await h.http
      .get('/v1/cases')
      .query({ q: 'pt-e2e' })
      .set(owner.auth)
      .set('x-org-id', orgId)
      .expect(200);
    expect(found.body.items.map((x: { id: string }) => x.id)).toContain(c.id);
    // Staff without case.patient_reference.view never see it.
    const designer = await staff(h, 'DESIGNER');
    await h.http
      .post(`/v1/cases/${c.id}/transition`)
      .set(ops.auth)
      .send({ to: 'ASSIGNED', assigneeUserId: designer.userId })
      .expect(200);
    const asDesigner = await h.http.get(`/v1/cases/${c.id}`).set(designer.auth).expect(200);
    expect(asDesigner.body.patientReference).toBeUndefined();
    await new Promise((r) => setTimeout(r, 50));
    const logs = await h.prisma.phiAccessLog.findMany({ where: { caseId: c.id } });
    expect(logs.some((l) => l.userId === owner.userId && l.action === 'CASE_VIEW')).toBe(true);
    expect(logs.some((l) => l.userId === designer.userId && l.action === 'CASE_VIEW')).toBe(true);
    await expect(h.prisma.phiAccessLog.deleteMany({ where: { caseId: c.id } })).rejects.toThrow(
      /retained/,
    );
  });

  it('account deletion: last-owner block, transfer, grace period, cancel, anonymise', async () => {
    const { owner, orgId } = await clinic(h, 'Deletion Clinic');
    const phone = (
      await h.prisma.userIdentifier.findFirstOrThrow({ where: { userId: owner.userId } })
    ).value;
    await readyCase(h, owner, orgId, ops); // an active case

    const st0 = await h.http.get('/v1/me/deletion-request').set(owner.auth).expect(200);
    expect(st0.body).toMatchObject({ request: null, graceDays: 30 });
    expect(st0.body.blockers).toHaveLength(1);
    const blocked = await h.http.post('/v1/me/deletion-request').set(owner.auth).send({});
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.details.code).toBe('LAST_OWNER');

    // Bring in a colleague and hand the clinic over.
    const colleague = await login(h, uniquePhone());
    const colleaguePhone = (
      await h.prisma.userIdentifier.findFirstOrThrow({ where: { userId: colleague.userId } })
    ).value;
    await h.http
      .post(`/v1/orgs/${orgId}/invitations`)
      .set(owner.auth)
      .send({ identifier: colleaguePhone, roleCode: 'ORG_ADMIN' })
      .expect(201);
    const req = await h.http
      .post('/v1/me/deletion-request')
      .set(owner.auth)
      .send({
        reason: 'closing practice',
        transfers: [{ organizationId: orgId, toUserId: colleague.userId }],
      })
      .expect(200);
    expect(req.body.request.status).toBe('REQUESTED');
    const days = (Date.parse(req.body.request.scheduledFor) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29.9);
    expect(req.body.blockers).toEqual([]);

    // Cancel, then request again.
    const cancelled = await h.http
      .post('/v1/me/deletion-request/cancel')
      .set(owner.auth)
      .expect(200);
    expect(cancelled.body.request.status).toBe('CANCELLED');
    await h.http.post('/v1/me/deletion-request/cancel').set(owner.auth).expect(404);
    const again = await h.http.post('/v1/me/deletion-request').set(owner.auth).send({}).expect(200);

    // Not due yet: the cron leaves it alone.
    await h.http.get('/v1/internal/cron/hourly').set(CRON).expect(200);
    await h.http.get('/v1/me').set(owner.auth).expect(200);

    // Grace period over → anonymised by the hourly cron.
    await h.prisma.deletionRequest.update({
      where: { id: again.body.request.id },
      data: { scheduledFor: new Date(Date.now() - 1000) },
    });
    const cron = await h.http.get('/v1/internal/cron/hourly').set(CRON).expect(200);
    const task = cron.body.tasks.find((t: { name: string }) => t.name === 'privacy.deletions');
    expect(task.result.completed).toBeGreaterThanOrEqual(1);

    expect((await h.http.get('/v1/me').set(owner.auth)).status).toBe(401);
    const u = await h.prisma.user.findUniqueOrThrow({ where: { id: owner.userId } });
    expect(u).toMatchObject({ name: 'Deleted user', status: 'DELETED' });
    expect(await h.prisma.userIdentifier.count({ where: { userId: owner.userId } })).toBe(0);
    expect(await h.prisma.session.count({ where: { userId: owner.userId, revokedAt: null } })).toBe(
      0,
    );
    const m = await h.prisma.membership.findFirstOrThrow({
      where: { userId: owner.userId, organizationId: orgId },
    });
    expect(m.status).toBe('REMOVED');
    // The clinic and its cases live on under the new owner.
    const org = await h.prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
    expect(org.deletedAt).toBeNull();
    expect(await h.prisma.case.count({ where: { organizationId: orgId } })).toBe(1);
    const audit = await h.prisma.auditLog.findFirst({
      where: { action: 'user.anonymised', entityId: owner.userId },
    });
    expect(audit).not.toBeNull();
    expect(JSON.stringify(audit!.after)).not.toContain(phone);
    // The phone number is free again: signing in creates a brand-new account.
    const fresh = await login(h, phone);
    expect(fresh.userId).not.toBe(owner.userId);
  });

  it('a sole owner without cases or members can delete; invoices are retained', async () => {
    const { owner, orgId } = await clinic(h, 'Solo Clinic');
    await h.prisma.invoice.create({
      data: {
        organizationId: orgId,
        number: `E2E-PRIV-${Date.now()}`,
        sellerEntity: 'DC',
        status: 'PAID',
        currency: 'INR',
        subtotalMinor: 100,
        taxMinor: 0,
        totalMinor: 100,
        lines: [],
        buyer: { name: 'Solo Clinic' },
      },
    });
    const r = await h.http.post('/v1/me/deletion-request').set(owner.auth).send({}).expect(200);
    await h.prisma.deletionRequest.update({
      where: { id: r.body.request.id },
      data: { scheduledFor: new Date(Date.now() - 1000) },
    });
    await h.http.get('/v1/internal/cron/hourly').set(CRON).expect(200);
    const org = await h.prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
    expect(org.deletedAt).not.toBeNull();
    expect(await h.prisma.invoice.count({ where: { organizationId: orgId } })).toBe(1);
  });
});
