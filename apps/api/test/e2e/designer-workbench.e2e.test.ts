/**
 * Designer dashboard: automatic assignment (skill + load) puts a new case in
 * the designer's own queue, waiting cases are handed out when capacity frees
 * up, and the designer brief is complete but de-identified (FR-026).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SettingsService } from '../../src/modules/config-centre/settings.service';
import { DesignersService } from '../../src/modules/designers/designers.service';
import { type Harness, type Session, startApp, TEST_DB } from './harness';
import { clinic, staff, upload } from './helpers';

const suite = TEST_DB ? describe : describe.skip;
const KEY = 'designers.assignment';
/** Earlier than any real lastAssignedAt, so this designer wins SKILL_CAPACITY ties in the shared DB. */
const LONG_AGO = new Date('1950-01-01T00:00:00Z');

/**
 * Earlier than every designer's lastAssignedAt in the shared test DB (designers
 * left by earlier runs keep their old timestamps), so this designer wins the tie.
 */
async function firstInLine(h: Harness): Promise<Date> {
  const min = await h.prisma.designerProfile.aggregate({ _min: { lastAssignedAt: true } });
  const t = Math.min(min._min.lastAssignedAt?.getTime() ?? LONG_AGO.getTime(), LONG_AGO.getTime());
  return new Date(t - 86_400_000);
}

suite('designer dashboard (e2e)', () => {
  let h: Harness;
  let ops: Session;
  let owner: Session;
  let orgId: string;

  const setStrategy = async (strategy: 'MANUAL' | 'SKILL_CAPACITY') => {
    const value = { strategy, allowSelfClaim: true, respectShifts: false };
    await h.prisma.setting.upsert({
      where: { key_scopeType_scopeId: { key: KEY, scopeType: 'GLOBAL', scopeId: '*' } },
      create: { key: KEY, scopeType: 'GLOBAL', scopeId: '*', value },
      update: { value },
    });
    h.app.get(SettingsService).invalidate();
  };

  /** readyCase without its READY_FOR_ASSIGNMENT assertion (auto-assign moves the case on). */
  const releasedCase = async (): Promise<string> => {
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
      .set('idempotency-key', `e2e-dd-${Date.now()}-${Math.random()}`)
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
    const id: string = order.body.cases[0].id;
    await upload(h, owner, orgId, id, 'SCAN_PREP', 'prep', 'sample-prep-scan.stl');
    await upload(h, owner, orgId, id, 'SCAN_OPPOSING', 'opposing', 'sample-opposing-scan.stl');
    await upload(h, owner, orgId, id, 'SCAN_BITE', 'bite', 'sample-bite-scan.stl');
    await h.http
      .post(`/v1/cases/${id}/submit`)
      .set(owner.auth)
      .send({ expectedTotalMinor: q.body.totalMinor })
      .expect(200);
    await h.http
      .post(`/v1/cases/${id}/transition`)
      .set(ops.auth)
      .send({ to: 'READY_FOR_ASSIGNMENT' })
      .expect(200);
    return id;
  };

  beforeAll(async () => {
    h = await startApp();
    ops = await staff(h, 'OPERATIONS');
    ({ owner, orgId } = await clinic(h, 'Designer Dashboard Clinic'));
  });
  afterAll(async () => {
    if (h) await setStrategy('MANUAL');
    await h?.close();
  });

  it('auto-assigns a released case to the least-loaded designer; it shows in their queue', async () => {
    // Waiting cases left in the shared test DB by earlier runs would be handed out
    // first (most urgent first) and take this designer's slot; park them.
    await h.prisma.case.updateMany({
      where: { status: 'READY_FOR_ASSIGNMENT' },
      data: { status: 'ON_HOLD' },
    });
    await setStrategy('SKILL_CAPACITY');
    const me = await staff(h, 'DESIGNER', { skills: ['crown_bridge'], maxActiveCases: 3 });
    await h.prisma.designerProfile.update({
      where: { userId: me.userId },
      data: { lastAssignedAt: await firstInLine(h) },
    });
    const c = { id: await releasedCase() };
    const row = await h.prisma.case.findUniqueOrThrow({ where: { id: c.id } });
    expect(row).toMatchObject({ status: 'ASSIGNED', assignedDesignerId: me.userId });

    const q = await h.http.get('/v1/designer/queue?scope=mine').set(me.auth).expect(200);
    expect(q.body.items.map((i: { caseId: string }) => i.caseId)).toContain(c.id);
    const profile = await h.http.get('/v1/designer/me').set(me.auth).expect(200);
    expect(profile.body).toMatchObject({ activeCases: 1, maxActiveCases: 3 });
  });

  it('hands waiting cases out once someone can take them', async () => {
    await setStrategy('MANUAL');
    const c = { id: await releasedCase() };
    expect((await h.prisma.case.findUniqueOrThrow({ where: { id: c.id } })).status).toBe(
      'READY_FOR_ASSIGNMENT',
    );
    // most urgent waiting case in the shared test DB
    await h.prisma.case.update({
      where: { id: c.id },
      data: { slaDueAt: new Date('1990-01-01T00:00:00Z') },
    });
    await setStrategy('SKILL_CAPACITY');
    const late = await staff(h, 'DESIGNER', { skills: ['crown_bridge'], maxActiveCases: 2 });
    await h.prisma.designerProfile.update({
      where: { userId: late.userId },
      data: { lastAssignedAt: LONG_AGO },
    });
    const n = await h.app.get(DesignersService).assignWaiting();
    expect(n).toBeGreaterThanOrEqual(1);
    const row = await h.prisma.case.findUniqueOrThrow({ where: { id: c.id } });
    expect(row.status).toBe('ASSIGNED');
    expect(row.assignedDesignerId).toBeTruthy();
  });

  it('never auto-assigns to an admin (has case.design via its role, but no designer profile)', async () => {
    await setStrategy('MANUAL');
    const c = { id: await releasedCase() };
    await setStrategy('SKILL_CAPACITY');
    const admin = await staff(h, 'SUPER_ADMIN');
    // Leave only the admin in the pool: every real designer is excluded.
    const designers = await h.prisma.designerProfile.findMany({ select: { userId: true } });
    await expect(
      h.app.get(DesignersService).autoAssign(
        c.id,
        null,
        new Set(),
        designers.map((d) => d.userId),
      ),
    ).rejects.toMatchObject({ code: 'UNPROCESSABLE' });
    const row = await h.prisma.case.findUniqueOrThrow({ where: { id: c.id } });
    expect(row.assignedDesignerId).not.toBe(admin.userId);
    // Park it so it doesn't take a later test's designer slot.
    await h.prisma.case.update({ where: { id: c.id }, data: { status: 'ON_HOLD' } });
  });

  it('GET /designer/cases/:id/brief: doctor comment, voice notes, Rx labels, SLA; no patient data or price', async () => {
    await setStrategy('SKILL_CAPACITY');
    const me = await staff(h, 'DESIGNER', { skills: ['crown_bridge'], maxActiveCases: 3 });
    await h.prisma.designerProfile.update({
      where: { userId: me.userId },
      data: { lastAssignedAt: LONG_AGO },
    });
    const c = { id: await releasedCase() };
    expect(
      (await h.prisma.case.findUniqueOrThrow({ where: { id: c.id } })).assignedDesignerId,
    ).toBe(me.userId);
    await h.prisma.case.update({
      where: { id: c.id },
      data: { intakeNote: 'Please keep the contacts light' },
    });
    await h.prisma.caseFile.create({
      data: {
        caseId: c.id,
        kind: 'VOICE_NOTE',
        storageKey: `e2e/voice/${c.id}.m4a`,
        displayName: 'voice_1.m4a',
        contentType: 'audio/mp4',
        sizeBytes: 2048n,
        uploadStatus: 'UPLOADED',
        uploadedById: owner.userId,
        meta: { durationSeconds: 9 },
      },
    });

    const r = await h.http.get(`/v1/designer/cases/${c.id}/brief`).set(me.auth).expect(200);
    const b = r.body;
    expect(b.intakeNote).toBe('Please keep the contacts light');
    expect(b.assignment).toMatchObject({ assignedToMe: true, myActiveCases: 1 });
    expect(b.sla.tierCode).toBe('STANDARD');
    expect(b.sla.dueAt).toBeTruthy();
    expect(b.teeth).toEqual([36]);
    expect(b.doctorUploads.scans).toHaveLength(3);
    expect(b.doctorUploads.voiceNotes).toEqual([
      expect.objectContaining({ kind: 'VOICE_NOTE', durationSeconds: 9 }),
    ]);
    expect(b.rxAnswers.find((a: { key: string }) => a.key === 'shade')?.value).toBe('A2');
    expect(b.approval.status).toBe('NOT_SENT');
    expect(b.final).toEqual({ versionNumber: null, stl: [], html: null });
    // FR-026: nothing identifying, no price
    const text = JSON.stringify(b);
    expect(text).not.toContain('PT-E2E');
    expect(text).not.toContain('Designer Dashboard Clinic');
    expect(b).not.toHaveProperty('amountMinor');
    expect(b).not.toHaveProperty('patientReference');

    // Another designer can't read it (BR-18), customers neither.
    const other = await staff(h, 'DESIGNER', { skills: ['crown_bridge'] });
    expect((await h.http.get(`/v1/designer/cases/${c.id}/brief`).set(other.auth)).status).toBe(404);
    expect((await h.http.get(`/v1/designer/cases/${c.id}/brief`).set(owner.auth)).status).toBe(403);
  });
});
