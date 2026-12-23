/**
 * Security review 2026-12 — authorisation / IDOR: a member of clinic A must
 * not read or change clinic B's cases, files, payments, invoices or receipts,
 * whether by guessing ids, by sending B's id in x-org-id, or via list filters.
 * Denials look like "not found" (no existence oracle) except org-scoped routes.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, type Session, startApp, TEST_DB } from './harness';
import { binary, clinic, staff, toPreviewReady } from './helpers';

const suite = TEST_DB ? describe : describe.skip;

suite('authorisation / IDOR (e2e)', () => {
  let h: Harness;
  let ops: Session;
  let a: { owner: Session; orgId: string };
  let b: { owner: Session; orgId: string };
  let bCase: { id: string; versionId: string; outputId: string };
  let bInputFileId: string;
  let bPaymentId: string;
  let bInvoiceId: string | undefined;

  beforeAll(async () => {
    h = await startApp();
    ops = await staff(h, 'ADMIN');
    a = await clinic(h, 'IDOR Clinic A');
    b = await clinic(h, 'IDOR Clinic B');
    bCase = await toPreviewReady(h, b.owner, b.orgId, ops);
    await h.http
      .post(`/v1/cases/${bCase.id}/approve`)
      .set(b.owner.auth)
      .send({ designVersionId: bCase.versionId })
      .expect(200);
    const pay = await h.http
      .post('/v1/payments')
      .set(b.owner.auth)
      .set('x-org-id', b.orgId)
      .send({ caseIds: [bCase.id] })
      .expect(201);
    bPaymentId = pay.body.id;
    await h.http.post(`/v1/payments/${bPaymentId}/confirm`).set(b.owner.auth).send({}).expect(200);
    const input = await h.prisma.caseFile.findFirstOrThrow({
      where: { caseId: bCase.id, kind: 'SCAN_PREP' },
    });
    bInputFileId = input.id;
    bInvoiceId = (
      await h.prisma.invoice.findFirst({ where: { organizationId: b.orgId }, select: { id: true } })
    )?.id;
  });
  afterAll(async () => {
    await h?.close();
  });

  it("cannot read or change another clinic's case", async () => {
    const A = a.owner.auth;
    for (const [i, res] of [
      await h.http.get(`/v1/cases/${bCase.id}`).set(A),
      await h.http.get(`/v1/cases/${bCase.id}/design-versions/${bCase.versionId}`).set(A),
      await h.http.get(`/v1/cases/${bCase.id}/bundle`).set(A),
      await h.http.get(`/v1/cases/${bCase.id}/payment`).set(A),
      await h.http.patch(`/v1/cases/${bCase.id}`).set(A).send({ patientReference: 'X' }),
      await h.http.post(`/v1/cases/${bCase.id}/cancel`).set(A).send({ reasonCode: 'OTHER' }),
      await h.http.post(`/v1/cases/${bCase.id}/notes`).set(A).send({ body: 'hi' }),
      await h.http.post(`/v1/cases/${bCase.id}/request-changes`).set(A).send({ comment: 'x' }),
    ].entries())
      expect(res.status, `check #${i}`).toBe(404);
    // Even pointing x-org-id at B: not a member → 403, and B's case never shows up in A's list.
    const asB = await h.http.get('/v1/cases').set(A).set('x-org-id', b.orgId);
    expect(asB.status).toBe(403);
    const mine = await h.http.get('/v1/cases').set(A).set('x-org-id', a.orgId).expect(200);
    expect(mine.body.items.map((c: { id: string }) => c.id)).not.toContain(bCase.id);
    const filtered = await h.http
      .get('/v1/cases')
      .query({ organizationId: b.orgId })
      .set(A)
      .set('x-org-id', a.orgId);
    expect(filtered.status).toBe(400); // header and query disagree
  });

  it("cannot reach another clinic's files", async () => {
    const A = a.owner.auth;
    for (const [i, res] of [
      await h.http.get(`/v1/files/${bInputFileId}/download-link`).set(A),
      await h.http.post(`/v1/files/${bCase.outputId}/download-link`).set(A),
      await h.http.delete(`/v1/files/${bInputFileId}`).set(A),
      await h.http
        .post(`/v1/files/uploads/${bInputFileId}/complete`)
        .set(A)
        .send({ parts: [{ partNumber: 1, etag: 'x' }] }),
    ].entries())
      expect(res.status, `check #${i}`).toBe(404);
    // Presign into B's case
    const p = await h.http.post('/v1/files/presign').set(A).set('x-org-id', a.orgId).send({
      caseId: bCase.id,
      kind: 'SCAN_PREP',
      slot: 'prep',
      fileName: 'x.stl',
      sizeBytes: 100,
      contentType: 'model/stl',
    });
    expect(p.status).toBe(404);
  });

  it("cannot see or pay another clinic's payments, invoices or receipts", async () => {
    const A = a.owner.auth;
    for (const [i, res] of [
      await h.http.get(`/v1/payments/${bPaymentId}`).set(A),
      await h.http.post(`/v1/payments/${bPaymentId}/confirm`).set(A).send({}),
      await h.http.get(`/v1/payments/${bPaymentId}/bank-details`).set(A),
      await binary(h.http.get(`/v1/payments/${bPaymentId}/receipt`).set(A)),
    ].entries())
      expect(res.status, `check #${i}`).toBe(404);
    // Paying for B's case from A's org
    const pay = await h.http
      .post('/v1/payments')
      .set(A)
      .set('x-org-id', a.orgId)
      .send({ caseIds: [bCase.id] });
    expect([404, 422, 400]).toContain(pay.status);
    expect(bInvoiceId, 'a paid case issues an invoice').toBeDefined();
    if (bInvoiceId) {
      const inv = await h.http.get(`/v1/invoices/${bInvoiceId}`).set(A).set('x-org-id', a.orgId);
      expect(inv.status).toBe(404);
      const pdf = await binary(
        h.http.get(`/v1/invoices/${bInvoiceId}/pdf`).set(A).set('x-org-id', a.orgId),
      );
      expect(pdf.status).toBe(404);
      const list = await h.http.get('/v1/invoices').set(A).set('x-org-id', a.orgId).expect(200);
      expect(list.body.items.map((i: { id: string }) => i.id)).not.toContain(bInvoiceId);
    }
    // B's own owner can (sanity check that the ids are real).
    await h.http.get(`/v1/payments/${bPaymentId}`).set(b.owner.auth).expect(200);
  });

  it("cannot manage another clinic's organisation", async () => {
    const A = a.owner.auth;
    expect((await h.http.get(`/v1/orgs/${b.orgId}`).set(A)).status).toBe(403);
    expect((await h.http.get(`/v1/orgs/${b.orgId}/members`).set(A)).status).toBe(403);
    expect(
      (await h.http.patch(`/v1/orgs/${b.orgId}`).set(A).send({ displayName: 'pwned' })).status,
    ).toBe(403);
    expect(
      (
        await h.http
          .post(`/v1/orgs/${b.orgId}/invitations`)
          .set(A)
          .send({ identifier: 'x@e2e.test', roleCode: 'ORG_ADMIN' })
      ).status,
    ).toBe(403);
  });

  it('customers cannot reach platform admin routes', async () => {
    const A = a.owner.auth;
    for (const path of [
      '/v1/admin/payments',
      '/v1/admin/users',
      '/v1/admin/audit-logs',
      '/v1/admin/alert-rules',
      '/v1/admin/monitoring/errors',
    ])
      expect((await h.http.get(path).set(A)).status, path).toBe(403);
  });
});
