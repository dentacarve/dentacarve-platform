/**
 * Security review 2026-12 (e2e): security headers, CORS allowlist, rate
 * limits on public + per-user routes, upload content sniffing (magic bytes,
 * zip-bomb guard), JWT key ids, uptime probe without the database.
 */
import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { signJwt } from '../../src/common/crypto';
import { buildZip } from '../../src/common/zip';
import { APP_CONFIG, type AppConfig } from '../../src/config/config.module';
import { type Harness, login, type Session, startApp, TEST_DB, uniquePhone } from './harness';
import { clinic } from './helpers';

const suite = TEST_DB ? describe : describe.skip;

suite('security controls (e2e)', () => {
  let h: Harness;
  let owner: Session;
  let orgId: string;
  let caseId: string;

  beforeAll(async () => {
    h = await startApp({
      RATE_LIMIT_MULTIPLIER: '1',
      CORS_ORIGINS: 'https://portal.example.test',
    });
    ({ owner, orgId } = await clinic(h, 'Security Clinic'));
    const order = await h.http
      .post('/v1/orders')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .set('idempotency-key', `sec-${Date.now()}`)
      .send({
        cases: [
          {
            caseTypeCode: 'CROWN',
            tierCode: 'STANDARD',
            teeth: [{ fdi: 36 }],
            rx: {
              shade: 'A2',
              material: 'ZIRCONIA',
              manufacturingMethod: 'MILL',
              notes: 'Pt allergic to X',
            },
            patientReference: 'PT-SEC',
          },
        ],
      })
      .expect(201);
    caseId = order.body.cases[0].id;
  });
  afterAll(async () => {
    await h?.close();
  });

  it('sends security headers and no fingerprinting header', async () => {
    const r = await h.http.get('/v1/health/live').expect(200);
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['x-frame-options']).toBe('DENY');
    expect(r.headers['referrer-policy']).toBe('no-referrer');
    expect(r.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(r.headers['x-powered-by']).toBeUndefined();
    const authed = await h.http.get('/v1/me').set(owner.auth).expect(200);
    expect(authed.headers['cache-control']).toContain('no-store');
  });

  it('CORS only answers allow-listed origins', async () => {
    const ok = await h.http
      .options('/v1/me')
      .set('Origin', 'https://portal.example.test')
      .set('Access-Control-Request-Method', 'GET');
    expect(ok.headers['access-control-allow-origin']).toBe('https://portal.example.test');
    const evil = await h.http
      .options('/v1/me')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'GET');
    expect(evil.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('rate-limits public client-error ingestion per IP', async () => {
    let last = 0;
    let retryAfter: string | undefined;
    for (let i = 0; i < 31; i++) {
      const r = await h.http.post('/v1/client-errors').send({ events: [] });
      last = r.status;
      retryAfter = r.headers['retry-after'];
    }
    expect(last).toBe(429);
    expect(Number(retryAfter)).toBeGreaterThan(0);
  });

  it('rate-limits expensive per-user routes (data export)', async () => {
    const u = await login(h, uniquePhone());
    const codes: number[] = [];
    for (let i = 0; i < 6; i++) codes.push((await h.http.post('/v1/me/export').set(u.auth)).status);
    expect(codes.slice(0, 5).every((c) => c === 202)).toBe(true);
    expect(codes[5]).toBe(429);
    // Another user has their own budget.
    const v = await login(h, uniquePhone());
    await h.http.post('/v1/me/export').set(v.auth).expect(202);
  });

  it('stores Rx clinical notes encrypted, returns them decrypted', async () => {
    const [raw] = await h.prisma.$queryRaw<{ rx: { notes: string } }[]>`
      SELECT "rx" FROM "Case" WHERE "id" = ${caseId}`;
    expect(raw!.rx.notes.startsWith('enc:v1:')).toBe(true);
    const d = await h.http.get(`/v1/cases/${caseId}`).set(owner.auth).expect(200);
    expect(d.body.rx.notes).toBe('Pt allergic to X');
  });

  async function uploadBytes(fileName: string, kind: string, slot: string, buf: Buffer) {
    const sha256 = createHash('sha256').update(buf).digest('hex');
    const p = await h.http
      .post('/v1/files/presign')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ caseId, kind, slot, fileName, sizeBytes: buf.length, sha256 });
    expect(p.status, JSON.stringify(p.body)).toBe(201);
    const url = new URL(p.body.parts[0].url);
    const put = await h.http
      .put(`${url.pathname}${url.search}`)
      .set('content-type', 'application/octet-stream')
      .send(buf)
      .expect(200);
    return h.http
      .post(`/v1/files/uploads/${p.body.fileId}/complete`)
      .set(owner.auth)
      .send({ parts: [{ partNumber: 1, etag: put.headers.etag }], sha256, sizeBytes: buf.length });
  }

  it('refuses executables disguised as scans (magic bytes)', async () => {
    const exe = Buffer.concat([Buffer.from('MZ'), Buffer.alloc(200, 1)]);
    const r = await uploadBytes('scan.stl', 'SCAN_PREP', 'prep', exe);
    expect(r.status).toBe(422);
    expect(r.body.error.message).toMatch(/executable/i);
    const fake = Buffer.alloc(300, 7); // not a valid binary STL (size/triangle count mismatch)
    expect((await uploadBytes('scan2.stl', 'SCAN_PREP', 'prep', fake)).status).toBe(422);
    const failed = await h.prisma.caseFile.count({ where: { caseId, uploadStatus: 'FAILED' } });
    expect(failed).toBeGreaterThanOrEqual(2);
  });

  it('refuses zip bombs and path traversal at upload time (worker parity)', async () => {
    const bomb = buildZip([{ name: 'scan.stl', data: Buffer.alloc(4 * 1024 * 1024) }]);
    const r = await uploadBytes('export.zip', 'SCAN_PREP', 'prep', bomb);
    if (r.status === 201 || r.status === 200) throw new Error('zip bomb accepted');
    expect(r.status).toBe(422);
    expect(r.body.error.message).toMatch(/zip bomb/);
    const trav = buildZip([{ name: '../../etc/passwd', data: 'x' }]);
    const t = await uploadBytes('export2.zip', 'SCAN_PREP', 'prep', trav);
    expect(t.status).toBe(422);
    expect(t.body.error.message).toMatch(/unsafe path/);
  });

  it('accepts tokens by key id and rejects unknown kids', async () => {
    const cfg = h.app.get<AppConfig>(APP_CONFIG);
    const s = await h.prisma.session.findFirstOrThrow({
      where: { userId: owner.userId, revokedAt: null },
    });
    const legacy = signJwt(
      { sub: owner.userId, sid: s.id, typ: 'access' },
      cfg.JWT_ACCESS_SECRET,
      60,
    ).token;
    await h.http.get('/v1/me').set('Authorization', `Bearer ${legacy}`).expect(200);
    const withKid = signJwt(
      { sub: owner.userId, sid: s.id, typ: 'access' },
      cfg.JWT_ACCESS_SECRET,
      60,
      cfg.JWT_ACCESS_KID,
    ).token;
    await h.http.get('/v1/me').set('Authorization', `Bearer ${withKid}`).expect(200);
    const unknown = signJwt(
      { sub: owner.userId, sid: s.id, typ: 'access' },
      cfg.JWT_ACCESS_SECRET,
      60,
      'retired-kid',
    ).token;
    expect((await h.http.get('/v1/me').set('Authorization', `Bearer ${unknown}`)).status).toBe(401);
    // Issued tokens carry the kid.
    const header = JSON.parse(
      Buffer.from(owner.accessToken.split('.')[0]!, 'base64url').toString('utf8'),
    ) as { kid?: string };
    expect(header.kid).toBe(cfg.JWT_ACCESS_KID);
  });

  it('uptime probe answers without the database', async () => {
    const r = await h.http.get('/v1/health/uptime').expect(200);
    expect(r.body).toMatchObject({ status: 'ok', checks: { api: 'ok', worker: 'not_configured' } });
  });
});
