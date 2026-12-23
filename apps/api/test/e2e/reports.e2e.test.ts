/**
 * Phase 4 reports (e2e): permission gating per report, on-screen results,
 * CSV/PDF export, the sync/background split, background runs through the job
 * queue (file in private storage, signed link, REPORT_READY notification,
 * retention), customer monthly statements (incl. IDOR) and designer statements.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, type Session, startApp, TEST_DB } from './harness';
import { binary, clinic, readyCase, staff } from './helpers';

const suite = TEST_DB ? describe : describe.skip;
const CRON = { Authorization: 'Bearer e2e-cron-secret-0123456789abcdef' };
const today = () => new Date().toISOString().slice(0, 10);
const monthStart = () => `${today().slice(0, 7)}-01`;

suite('reports & statements (e2e)', () => {
  let h: Harness;
  let finance: Session;
  let ops: Session;
  let owner: Session;
  let orgId: string;

  beforeAll(async () => {
    h = await startApp();
    finance = await staff(h, 'FINANCE');
    ops = await staff(h, 'OPERATIONS');
    ({ owner, orgId } = await clinic(h, 'Reports Clinic'));
    await readyCase(h, owner, orgId, ops);
    await h.prisma.payment.create({
      data: {
        organizationId: orgId,
        provider: 'TEST',
        amountMinor: 12_345,
        currency: 'INR',
        status: 'CAPTURED',
        idempotencyKey: `rep-e2e-${Date.now()}`,
        confirmedAt: new Date(),
      },
    });
  });
  afterAll(async () => {
    await h?.close();
  });

  it('lists only the reports each role may run', async () => {
    const f = await h.http.get('/v1/admin/reports').set(finance.auth).expect(200);
    expect(f.body.reports.map((r: { type: string }) => r.type)).toEqual([
      'REVENUE',
      'CASE_VOLUME',
      'SLA',
      'DESIGNER_PRODUCTIVITY',
      'CUSTOMERS',
    ]);
    expect(f.body.syncMaxDays).toBeGreaterThan(0);
    const o = await h.http.get('/v1/admin/reports').set(ops.auth).expect(200);
    expect(o.body.reports.map((r: { type: string }) => r.type)).toEqual([
      'CASE_VOLUME',
      'SLA',
      'DESIGNER_PRODUCTIVITY',
    ]);
    await h.http
      .get(`/v1/admin/reports/revenue?from=${monthStart()}&to=${today()}`)
      .set(ops.auth)
      .expect(403);
    await h.http.get('/v1/admin/reports').set(owner.auth).expect(403);
  });

  it('runs every report on screen for a short range', async () => {
    for (const type of ['revenue', 'case_volume', 'sla', 'designer_productivity', 'customers']) {
      const r = await h.http
        .get(`/v1/admin/reports/${type}?from=${monthStart()}&to=${today()}&groupBy=week`)
        .set(finance.auth)
        .expect(200);
      expect(r.body.sections.length).toBeGreaterThan(0);
      expect(r.body.groupBy).toBe('week');
    }
    const rev = await h.http
      .get(`/v1/admin/reports/revenue?from=${monthStart()}&to=${today()}&currency=INR`)
      .set(finance.auth)
      .expect(200);
    const inr = rev.body.sections.find((s: { key: string }) => s.key === 'by_currency').rows[0];
    expect(inr.currency).toBe('INR');
    expect(inr.grossMinor).toBeGreaterThanOrEqual(12_345);
    const vol = await h.http
      .get(`/v1/admin/reports/case_volume?from=${monthStart()}&to=${today()}`)
      .set(ops.auth)
      .expect(200);
    expect(vol.body.kpis[0].value).toBeGreaterThanOrEqual(1);
  });

  it('validates ranges and sends long ranges to the background', async () => {
    await h.http
      .get(`/v1/admin/reports/revenue?from=${today()}&to=2020-01-01`)
      .set(finance.auth)
      .expect(400);
    await h.http
      .get('/v1/admin/reports/nope?from=2026-01-01&to=2026-01-02')
      .set(finance.auth)
      .expect(404);
    const big = await h.http
      .get(`/v1/admin/reports/revenue?from=2024-01-01&to=${today()}`)
      .set(finance.auth)
      .expect(422);
    expect(big.body.error.details.reason).toBe('REPORT_TOO_LARGE');
  });

  it('exports CSV and PDF', async () => {
    const csv = await h.http
      .get(`/v1/admin/reports/sla/export?from=${monthStart()}&to=${today()}&format=csv`)
      .set(ops.auth)
      .expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.headers['content-disposition']).toContain('attachment; filename="dentacarve-sla-');
    expect(csv.text).toContain('By turnaround tier');
    const pdf = await binary(
      h.http
        .get(`/v1/admin/reports/revenue/export?from=${monthStart()}&to=${today()}&format=pdf`)
        .set(finance.auth),
    ).expect(200);
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    const audit = await h.prisma.auditLog.findFirst({
      where: { action: 'report.exported', actorUserId: finance.userId },
    });
    expect(audit).toBeTruthy();
  });

  it('generates long reports in the background, notifies, links and expires them', async () => {
    const body = { type: 'CUSTOMERS', from: '2025-01-01', to: today(), format: 'csv' };
    const run = await h.http.post('/v1/admin/report-runs').set(finance.auth).send(body).expect(202);
    expect(run.body.status).toBe('QUEUED');
    const again = await h.http
      .post('/v1/admin/report-runs')
      .set(finance.auth)
      .send(body)
      .expect(202);
    expect(again.body.id).toBe(run.body.id); // soft-dedupe while open
    await h.http.post('/v1/admin/report-runs').set(ops.auth).send(body).expect(403);

    await h.http
      .post('/v1/internal/jobs/trigger')
      .set(CRON)
      .send({ types: ['reports.generate'] })
      .expect(200);
    const st = await h.http
      .get(`/v1/admin/report-runs/${run.body.id}`)
      .set(finance.auth)
      .expect(200);
    expect(st.body).toMatchObject({ status: 'READY', fileName: expect.stringMatching(/\.csv$/) });
    const url = new URL(st.body.downloadUrl);
    const file = await h.http.get(`${url.pathname}${url.search}`).expect(200);
    expect(String(file.text ?? (file.body as Buffer).toString())).toContain('Cohorts & retention');

    const note = await h.prisma.notification.findFirst({
      where: { userId: finance.userId, eventCode: 'REPORT_READY' },
    });
    expect(note?.title).toContain('Customers, credits & receivables');
    const list = await h.http.get('/v1/admin/report-runs?mine=true').set(finance.auth).expect(200);
    expect(list.body[0].id).toBe(run.body.id);
    // Ops can't see finance-only runs.
    await h.http.get(`/v1/admin/report-runs/${run.body.id}`).set(ops.auth).expect(403);

    await h.prisma.reportRun.update({
      where: { id: run.body.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await h.http.get('/v1/internal/cron/hourly').set(CRON).expect(200);
    const gone = await h.http
      .get(`/v1/admin/report-runs/${run.body.id}`)
      .set(finance.auth)
      .expect(200);
    expect(gone.body).toMatchObject({ status: 'EXPIRED', downloadUrl: null });
  });

  it("customer monthly statement (JSON + PDF), scoped to the caller's organisation", async () => {
    const month = today().slice(0, 7);
    const st = await h.http
      .get(`/v1/statements/monthly?month=${month}`)
      .set(owner.auth)
      .set('x-org-id', orgId)
      .expect(200);
    expect(st.body).toMatchObject({
      organizationId: orgId,
      organizationName: 'Reports Clinic',
      month,
    });
    expect(st.body.summary.casesSubmitted).toBe(1);
    expect(st.body.cases[0].reference).toBeTruthy();
    expect(st.body.cases[0]).not.toHaveProperty('patientReference');
    // Paid in money, so no credits shown even though the case has a credit price.
    expect(st.body.cases[0].creditsCenti).toBe(0);
    // Once credits are actually charged (net of a partial reversal), the row shows them.
    const caseId = st.body.cases[0].id as string;
    await h.prisma.creditLedger.createMany({
      data: [
        { organizationId: orgId, caseId, type: 'DEBIT', amountCenti: -150 },
        { organizationId: orgId, caseId, type: 'REFUND', amountCenti: 50 },
      ],
    });
    const st2 = await h.http
      .get(`/v1/statements/monthly?month=${month}`)
      .set(owner.auth)
      .set('x-org-id', orgId)
      .expect(200);
    expect(st2.body.cases[0].creditsCenti).toBe(100);
    expect(st.body.spend).toEqual([
      { currency: 'INR', payments: 1, paidMinor: 12_345, refundedMinor: 0, netMinor: 12_345 },
    ]);
    const pdf = await binary(
      h.http
        .get(`/v1/statements/monthly/pdf?month=${month}`)
        .set(owner.auth)
        .set('x-org-id', orgId),
    ).expect(200);
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    // Another clinic can't read it.
    const other = await clinic(h, 'Other Clinic');
    await h.http
      .get(`/v1/statements/monthly?month=${month}`)
      .set(other.owner.auth)
      .set('x-org-id', orgId)
      .expect(403);
    await h.http
      .get('/v1/statements/monthly?month=2999-01')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .expect(400);
  });

  it('designer earnings statement (own + admin view)', async () => {
    const designer = await staff(h, 'DESIGNER', { skills: ['CROWN'] });
    await h.prisma.designerEarning.createMany({
      data: [
        {
          designerUserId: designer.userId,
          type: 'CASE',
          creditsCenti: 100,
          amountMinor: 25_000,
          currency: 'INR',
          status: 'PENDING',
        },
        {
          designerUserId: designer.userId,
          type: 'ADJUSTMENT',
          amountMinor: -5_000,
          currency: 'INR',
          status: 'APPROVED',
          note: 'rework',
        },
        {
          designerUserId: designer.userId,
          type: 'CASE',
          creditsCenti: 100,
          amountMinor: 99_999,
          currency: 'INR',
          status: 'VOID',
        },
      ],
    });
    const month = today().slice(0, 7);
    const st = await h.http
      .get(`/v1/designer/statement?month=${month}`)
      .set(designer.auth)
      .expect(200);
    expect(st.body.lines).toHaveLength(3);
    expect(st.body.totals).toEqual([
      {
        currency: 'INR',
        earnedMinor: 25_000,
        adjustmentsMinor: -5_000,
        reversalsMinor: 0,
        netMinor: 20_000,
        pendingMinor: 25_000,
        approvedMinor: -5_000,
        paidMinor: 0,
      },
    ]);
    const pdf = await binary(
      h.http.get(`/v1/designer/statement/pdf?month=${month}`).set(designer.auth),
    ).expect(200);
    expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
    await h.http
      .get(`/v1/admin/designers/${designer.userId}/statement?month=${month}`)
      .set(finance.auth)
      .expect(200);
    await h.http
      .get(`/v1/admin/designers/${designer.userId}/statement?month=${month}`)
      .set(designer.auth)
      .expect(403);
    await h.http.get(`/v1/designer/statement?month=${month}`).set(owner.auth).expect(403);
  });
});
