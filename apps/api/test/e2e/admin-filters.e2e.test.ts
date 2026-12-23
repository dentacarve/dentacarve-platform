/** Admin list filters: "All cases" by any status, monitoring by source. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, type Session, startApp, TEST_DB } from './harness';
import { clinic, readyCase, staff } from './helpers';

const suite = TEST_DB ? describe : describe.skip;

suite('admin filters (e2e)', () => {
  let h: Harness;
  let admin: Session;
  let owner: Session;
  let orgId: string;
  beforeAll(async () => {
    h = await startApp();
    admin = await staff(h, 'ADMIN');
    ({ owner, orgId } = await clinic(h, 'Filter Clinic'));
  });
  afterAll(async () => {
    await h?.close();
  });

  it('"All cases" filtered by status returns cases outside the production pipeline', async () => {
    // Park a case outside the production pipeline (only the admin list shows those).
    const base = await h.prisma.case.findFirstOrThrow({ orderBy: { createdAt: 'desc' } });
    const status = 'AWAITING_PAYMENT';
    await h.prisma.case.update({ where: { id: base.id }, data: { status } });
    // Page through: the shared test database can hold more than one page of these.
    const seen: { caseId: string; status: string }[] = [];
    let cursor: string | null = null;
    do {
      const r = await h.http
        .get('/v1/designer/queue')
        .query({ scope: 'all', status, limit: 100, ...(cursor ? { cursor } : {}) })
        .set(admin.auth)
        .expect(200);
      seen.push(...(r.body.items as { caseId: string; status: string }[]));
      cursor = r.body.nextCursor as string | null;
    } while (cursor);
    for (const i of seen) expect(i.status).toBe(status);
    expect(seen.some((i) => i.caseId === base.id)).toBe(true);
    // Without a status filter, "all" stays the production pipeline.
    const plain = await h.http
      .get('/v1/designer/queue')
      .query({ scope: 'all', limit: 100 })
      .set(admin.auth)
      .expect(200);
    for (const i of plain.body.items as { status: string }[]) expect(i.status).not.toBe(status);
  });

  it('finds one case by number, finished ones included', async () => {
    const base = await h.prisma.case.findFirstOrThrow({ orderBy: { createdAt: 'desc' } });
    await h.prisma.case.update({ where: { id: base.id }, data: { status: 'FILES_RELEASED' } });
    const r = await h.http
      .get('/v1/designer/queue')
      .query({ scope: 'all', q: base.reference.toLowerCase(), limit: 100 })
      .set(admin.auth)
      .expect(200);
    const found = r.body.items as { caseId: string; reference: string }[];
    expect(found.some((i) => i.caseId === base.id)).toBe(true);
    for (const i of found) expect(i.reference).toContain(base.reference);
  });

  it('opens photos sent with a change request from the chat', async () => {
    const base = await h.prisma.case.findFirstOrThrow({ orderBy: { createdAt: 'desc' } });
    const file = await h.prisma.caseFile.create({
      data: {
        caseId: base.id,
        kind: 'ATTACHMENT',
        slot: 'change-request',
        storageKey: `e2e/${base.id}/bite-${Date.now()}.png`,
        displayName: `${base.reference}_bite.png`,
        contentType: 'image/png',
        sizeBytes: 10n,
        uploadStatus: 'UPLOADED',
        uploadedById: base.createdById,
      },
    });
    const link = () => h.http.get(`/v1/chat/attachments/${file.id}/link`).set(admin.auth);
    // Not part of any message yet: stays hidden.
    await link().expect(404);
    await h.prisma.comment.create({
      data: {
        caseId: base.id,
        authorId: base.createdById,
        body: 'Please check the bite',
        visibility: 'CUSTOMER',
        attachments: [{ fileId: file.id, kind: 'IMAGE' }],
      },
    });
    const r = await link().expect(200);
    expect(r.body.url).toContain('token=');
  });

  it('monitoring source filter matches whatever case the client sends', async () => {
    const fp = `e2e-src-${Date.now()}`;
    await h.prisma.errorEvent.create({
      data: { source: 'WEB', message: 'Web boom', fingerprint: fp, route: '/x' },
    });
    const r = await h.http
      .get('/v1/admin/monitoring/errors')
      .query({ source: 'web' })
      .set(admin.auth)
      .expect(200);
    const rows = (Array.isArray(r.body) ? r.body : r.body.items) as { fingerprint: string }[];
    expect(rows.some((g) => g.fingerprint === fp)).toBe(true);
  });

  it('case Activity: the clinic sees its own steps, staff also see internal ones', async () => {
    const c = await readyCase(h, owner, orgId, admin);
    await h.prisma.auditLog.createMany({
      data: ['case.qc.failed', 'case.note.internal', 'chat.warn'].map((action) => ({
        action,
        entityType: 'Case',
        entityId: c.id,
      })),
    });
    const actions = async (s: Session) =>
      (
        (await h.http.get(`/v1/cases/${c.id}`).set(s.auth).expect(200)).body.activity as {
          action: string;
        }[]
      ).map((a) => a.action);
    const mine = await actions(owner);
    expect(mine).toContain('case.created');
    for (const hidden of ['case.qc.failed', 'case.note.internal', 'chat.warn'])
      expect(mine).not.toContain(hidden);
    expect(await actions(admin)).toEqual(expect.arrayContaining(['case.qc.failed', 'chat.warn']));
  });
});
