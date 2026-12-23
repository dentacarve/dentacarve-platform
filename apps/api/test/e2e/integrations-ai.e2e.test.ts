/**
 * Phase 4 (integrations-ai): scanner-cloud MOCK connector end to end, share-link
 * dedupe, webhooks, email-in, scan pre-check after upload (in-process engine,
 * no worker), the submit gate, AI prep package and the admin pages' APIs.
 */
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JobRunner } from '../../src/infra/jobs/job-runner';
import { AI_DRAFT_JOB } from '../../src/modules/scan-analysis/ai-draft.service';
import { SCAN_ANALYZE_JOB } from '../../src/modules/scan-analysis/scan-analysis.service';
import { type Harness, type Session, startApp, TEST_DB } from './harness';
import { clinic, FIX, staff, upload } from './helpers';

const suite = TEST_DB ? describe : describe.skip;
const SECRET = 'e2e-scanner-webhook-secret-0123456789';
const sign = (raw: string) => createHmac('sha256', SECRET).update(raw).digest('hex');

suite('integrations + AI pre-check (e2e)', () => {
  let h: Harness;
  let admin: Session;
  let designer: Session;
  let owner: Session;
  let orgId: string;
  let drain: (types: string[]) => Promise<void>;

  beforeAll(async () => {
    h = await startApp({ SCANNER_WEBHOOK_SECRET: SECRET, AI_DRAFT_PROVIDER: 'local' });
    admin = await staff(h, 'ADMIN');
    designer = await staff(h, 'DESIGNER', { skills: ['crown_bridge'] });
    ({ owner, orgId } = await clinic(h, 'Scanner Clinic'));
    const runner = h.app.get(JobRunner);
    drain = async (types) => {
      await runner.runOnce({ types, budgetMs: 20_000 });
    };
  });
  afterAll(async () => {
    await h?.close();
  });

  const as = (s: Session) => ({ ...s.auth, 'x-org-id': orgId });

  it('connect the demo scanner → first sync imports, second sync dedupes, logs written', async () => {
    const list = await h.http.get('/v1/integrations/connectors').set(as(owner)).expect(200);
    const codes = list.body.map((c: { code: string }) => c.code);
    expect(codes).toEqual(expect.arrayContaining(['MOCK', 'SHARE_LINK']));
    expect(codes).not.toContain('THREESHAPE'); // partner-gated, off by default

    const c = await h.http
      .post('/v1/integrations/connections')
      .set(as(owner))
      .send({ connector: 'MOCK', accountLabel: 'Front desk' })
      .expect(201);
    const conn = c.body.connection;
    expect(conn).toMatchObject({
      connector: 'MOCK',
      status: 'ACTIVE',
      lastSyncStatus: 'SUCCEEDED',
      importsCount: 2,
    });
    // tokens never leave the server and are encrypted at rest
    const row = await h.prisma.scannerConnection.findUniqueOrThrow({ where: { id: conn.id } });
    expect(row.credentials).not.toContain('mock_');

    const again = await h.http
      .post(`/v1/integrations/connections/${conn.id}/sync`)
      .set(as(owner))
      .expect(200);
    expect(again.body).toMatchObject({ status: 'SUCCEEDED', imported: 0 });

    const sim = await h.http
      .post(`/v1/integrations/connections/${conn.id}/mock/simulate`)
      .set(as(owner))
      .expect(200);
    expect(sim.body).toMatchObject({ imported: 1 });

    const imports = await h.http.get('/v1/integrations/imports').set(as(owner)).expect(200);
    expect(imports.body).toHaveLength(3);
    expect(new Set(imports.body.map((i: { externalId: string }) => i.externalId)).size).toBe(3);

    const logs = await h.http
      .get('/v1/admin/integrations/sync-logs')
      .query({ connector: 'MOCK' })
      .set(admin.auth)
      .expect(200);
    expect(
      logs.body.items.filter((l: { connectionId: string }) => l.connectionId === conn.id).length,
    ).toBeGreaterThanOrEqual(3);
  });

  it('import → DRAFT order with slotted scans, idempotent, pre-check runs', async () => {
    const imports = (await h.http.get('/v1/integrations/imports').set(as(owner)).expect(200)).body;
    const imp = imports.find((i: { status: string }) => i.status === 'NEW');
    const r = await h.http
      .post(`/v1/integrations/imports/${imp.id}/case`)
      .set(as(owner))
      .send({ teeth: [36] })
      .expect(200);
    expect(r.body.status).toBe('IMPORTED');
    expect(r.body.caseId).toBeTruthy();
    const again = await h.http
      .post(`/v1/integrations/imports/${imp.id}/case`)
      .set(as(owner))
      .send({ teeth: [36] })
      .expect(200);
    expect(again.body.caseId).toBe(r.body.caseId);

    const kase = await h.prisma.case.findUniqueOrThrow({
      where: { id: r.body.caseId },
      include: { files: true },
    });
    expect(kase.status).toBe('DRAFT');
    expect(kase.files.length).toBeGreaterThanOrEqual(3);
    expect(kase.files.every((f) => f.slot)).toBe(true);

    await drain([SCAN_ANALYZE_JOB]);
    const q = await h.http
      .get(`/v1/cases/${r.body.caseId}/scan-quality`)
      .set(owner.auth)
      .expect(200);
    expect(q.body.pending).toBe(false);
    expect(q.body.files.length).toBeGreaterThanOrEqual(3);
    expect(q.body.files[0]).toMatchObject({ status: 'DONE', engine: 'in-process' });
    expect(q.body.files[0].report).toBeUndefined(); // full report is staff-only
  });

  it('upload → automatic pre-check; admin threshold blocks submit; AI prep package after submit', async () => {
    const order = await h.http
      .post('/v1/orders')
      .set(as(owner))
      .set('idempotency-key', `e2e-ai-${Date.now()}`)
      .send({
        cases: [
          {
            caseTypeCode: 'CROWN',
            tierCode: 'STANDARD',
            teeth: [{ fdi: 46 }],
            rx: { shade: 'A2', material: 'ZIRCONIA', manufacturingMethod: 'MILL' },
          },
        ],
      })
      .expect(201);
    const caseId = order.body.cases[0].id;
    await upload(h, owner, orgId, caseId, 'SCAN_PREP', 'prep', 'sample-prep-scan.stl');
    await upload(h, owner, orgId, caseId, 'SCAN_OPPOSING', 'opposing', 'sample-opposing-scan.stl');
    await upload(h, owner, orgId, caseId, 'SCAN_BITE', 'bite', 'sample-bite-scan.stl');
    expect(
      (await h.http.get(`/v1/cases/${caseId}/scan-quality`).set(owner.auth).expect(200)).body
        .pending,
    ).toBe(true);
    await drain([SCAN_ANALYZE_JOB]);
    const q = (await h.http.get(`/v1/cases/${caseId}/scan-quality`).set(owner.auth).expect(200))
      .body;
    expect(q.pending).toBe(false);
    expect(q.files).toHaveLength(3);
    expect(typeof q.estimatedDesignerMinutes).toBe('number');

    // The demo fixtures are single-tooth, low-poly meshes (score < 40 → BLOCK verdict).
    expect(q.verdict).toBe('BLOCK');
    expect(q.submitBlocked).toBe(false); // default: warn only
    // Admin turns the gate on for this org → submit refused with a clear message.
    await h.http
      .put('/v1/admin/settings/scans.quality')
      .set(admin.auth)
      .send({
        scopeType: 'ORGANIZATION',
        scopeId: orgId,
        value: {
          analyzeOnUpload: true,
          warnBelowScore: 75,
          blockBelowScore: 40,
          blockSubmit: true,
          blockOnErrorIssues: false,
        },
      })
      .expect(200);
    const quote = await h.http
      .post('/v1/quote')
      .set(as(owner))
      .send({ caseTypeCode: 'CROWN', tierCode: 'STANDARD', teeth: [46] })
      .expect(200);
    const blocked = await h.http
      .post(`/v1/cases/${caseId}/submit`)
      .set(owner.auth)
      .send({ expectedTotalMinor: quote.body.totalMinor });
    expect(blocked.status).toBe(422);
    expect(blocked.body.error?.message ?? blocked.body.message).toMatch(/scan/i);

    await h.http
      .put('/v1/admin/settings/scans.quality')
      .set(admin.auth)
      .send({
        scopeType: 'ORGANIZATION',
        scopeId: orgId,
        value: {
          analyzeOnUpload: true,
          warnBelowScore: 75,
          blockBelowScore: 20,
          blockSubmit: true,
          blockOnErrorIssues: false,
        },
      })
      .expect(200);
    await h.http
      .post(`/v1/cases/${caseId}/submit`)
      .set(owner.auth)
      .send({ expectedTotalMinor: quote.body.totalMinor })
      .expect(200);

    await drain([AI_DRAFT_JOB]);
    const pre = await h.http
      .get(`/v1/designer/cases/${caseId}/ai-precheck`)
      .set(admin.auth)
      .expect(200);
    expect(pre.body.draft).toMatchObject({ provider: 'LOCAL_PREP', status: 'READY' });
    expect(pre.body.quality.files[0].report).toBeTruthy();
    // a designer not on the case cannot read it
    expect([403, 404]).toContain(
      (await h.http.get(`/v1/designer/cases/${caseId}/ai-precheck`).set(designer.auth)).status,
    );
  });

  it('share link: download once, dedupe the same link', async () => {
    // local dev rule: http + loopback allowed outside production; the API itself serves the fixture via a local-storage presign
    const buf = readFileSync(path.join(FIX, 'sample-prep-scan.stl'));
    const { createServer } = await import('node:http');
    const srv = createServer((_q, res) => {
      res.writeHead(200, {
        'content-type': 'model/stl',
        'content-disposition': 'attachment; filename="LowerJaw.stl"',
      });
      res.end(buf);
    });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${(srv.address() as { port: number }).port}/scan.stl`;
    try {
      const a = await h.http
        .post('/v1/integrations/share-link')
        .set(as(owner))
        .send({ url })
        .expect(200);
      expect(a.body).toMatchObject({ connector: 'SHARE_LINK', status: 'NEW' });
      expect(a.body.files[0]).toMatchObject({ name: 'LowerJaw.stl', kind: 'SCAN_ARCH' });
      const b = await h.http
        .post('/v1/integrations/share-link')
        .set(as(owner))
        .send({ url })
        .expect(200);
      expect(b.body.id).toBe(a.body.id);
    } finally {
      srv.close();
    }
  });

  it('email-in: signed inbound mail stages scans; bad signature rejected', async () => {
    const conns = (await h.http.get('/v1/integrations/connections').set(as(owner)).expect(200))
      .body;
    const share = conns.find((c: { connector: string }) => c.connector === 'SHARE_LINK');
    const rotated = await h.http
      .post(`/v1/integrations/connections/${share.id}/inbound-address`)
      .set(as(owner))
      .expect(200);
    const token = /^scans\+([^@]+)@/.exec(rotated.body.inboundAddress)![1]!;
    const raw = JSON.stringify({
      messageId: `<e2e-${Date.now()}@mail>`,
      subject: 'Patient X crown 36',
      attachments: [
        {
          filename: 'UpperJaw.stl',
          contentBase64: readFileSync(path.join(FIX, 'sample-opposing-scan.stl')).toString(
            'base64',
          ),
        },
        { filename: 'notes.exe', contentBase64: 'AAAA' },
      ],
    });
    expect(
      (
        await h.http
          .post(`/v1/integrations/email-in/${token}`)
          .set('content-type', 'application/json')
          .set('x-dd-signature', 'bad')
          .send(raw)
      ).status,
    ).toBe(401);
    const ok = await h.http
      .post(`/v1/integrations/email-in/${token}`)
      .set('content-type', 'application/json')
      .set('x-dd-signature', sign(raw))
      .send(raw)
      .expect(200);
    expect(ok.body).toMatchObject({ deduped: false, files: 1 });
    const dup = await h.http
      .post(`/v1/integrations/email-in/${token}`)
      .set('content-type', 'application/json')
      .set('x-dd-signature', sign(raw))
      .send(raw)
      .expect(200);
    expect(dup.body.deduped).toBe(true);
    const imp = await h.prisma.scannerImport.findUniqueOrThrow({ where: { id: ok.body.importId } });
    expect(imp.patientRef).not.toContain('Patient'); // encrypted
  });

  it('vendor webhook (MOCK): signature checked, queues a sync', async () => {
    const conn = await h.prisma.scannerConnection.findFirstOrThrow({
      where: { organizationId: orgId, connector: 'MOCK' },
    });
    const raw = JSON.stringify({ accountId: conn.externalAccountId, orderIds: ['x'] });
    expect(
      (
        await h.http
          .post('/v1/integrations/webhooks/mock')
          .set('content-type', 'application/json')
          .set('x-mock-signature', 'nope')
          .send(raw)
      ).status,
    ).toBe(401);
    const r = await h.http
      .post('/v1/integrations/webhooks/mock')
      .set('content-type', 'application/json')
      .set('x-mock-signature', sign(raw))
      .send(raw)
      .expect(200);
    expect(r.body.queued).toBe(1);
  });

  it('admin: overview, toggle a connector, AI settings', async () => {
    const o = await h.http.get('/v1/admin/integrations').set(admin.auth).expect(200);
    expect(o.body.connectors.map((c: { code: string }) => c.code)).toEqual(
      expect.arrayContaining(['MOCK', 'THREESHAPE', 'MEDIT', 'ITERO', 'DEXIS', 'SHARE_LINK']),
    );
    expect(o.body.connectors.find((c: { code: string }) => c.code === 'ITERO')).toMatchObject({
      availability: 'PARTNER_REQUIRED',
      configured: false,
    });
    expect((await h.http.get('/v1/admin/integrations').set(owner.auth)).status).toBe(403);

    const ai = await h.http.get('/v1/admin/ai').set(admin.auth).expect(200);
    expect(ai.body.providers.map((p: { code: string }) => p.code)).toEqual(
      expect.arrayContaining(['LOCAL_PREP', 'DENTBIRD']),
    );
    const upd = await h.http
      .put('/v1/admin/ai')
      .set(admin.auth)
      .send({
        draft: { ...ai.body.draft, caseTypes: { ...ai.body.draft.caseTypes, VENEER: false } },
      })
      .expect(200);
    expect(upd.body.draft.caseTypes.VENEER).toBe(false);
    await h.http.put('/v1/admin/ai').set(admin.auth).send({ draft: ai.body.draft }).expect(200);
  });

  it('disconnect hides the connection and wipes credentials', async () => {
    const conn = await h.prisma.scannerConnection.findFirstOrThrow({
      where: { organizationId: orgId, connector: 'MOCK' },
    });
    await h.http.delete(`/v1/integrations/connections/${conn.id}`).set(as(owner)).expect(204);
    const row = await h.prisma.scannerConnection.findUniqueOrThrow({ where: { id: conn.id } });
    expect(row).toMatchObject({ status: 'DISCONNECTED', credentials: null });
    const list = (await h.http.get('/v1/integrations/connections').set(as(owner)).expect(200)).body;
    expect(list.find((c: { id: string }) => c.id === conn.id)).toBeUndefined();
  });
});
