/**
 * Upload-first intake: POST /cases/intake makes a draft with no case type
 * (hidden UNSPECIFIED type), files go into the universal scan / other slots
 * with per-slot size caps, a VOICE_NOTE can be attached, the case type is set
 * later with PATCH, and submit refuses until it is.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Harness, startApp, TEST_DB } from './harness';
import { clinic, staff, upload } from './helpers';

const suite = TEST_DB ? describe : describe.skip;
const MB = 1024 * 1024;

suite('upload-first intake', () => {
  let h: Harness;
  let owner: Awaited<ReturnType<typeof clinic>>['owner'];
  let orgId: string;

  beforeAll(async () => {
    h = await startApp();
    ({ owner, orgId } = await clinic(h, 'Intake Clinic'));
  });
  afterAll(async () => {
    await h?.close();
  });

  const presign = (caseId: string, body: Record<string, unknown>) =>
    h.http
      .post('/v1/files/presign')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ caseId, contentType: 'application/octet-stream', ...body });

  it('creates a draft without a case type, then sets it later and submits', async () => {
    const key = `intake-${Date.now()}`;
    const r = await h.http
      .post('/v1/cases/intake')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .set('idempotency-key', key)
      .send({ intakeNote: '  Crown on 36, check margin  ' })
      .expect(201);
    expect(r.body.status).toBe('DRAFT');
    expect(r.body.caseTypeCode).toBe('UNSPECIFIED');
    expect(r.body.intakeNote).toBe('Crown on 36, check margin');
    const id = r.body.id as string;

    // Same idempotency key → same draft.
    const again = await h.http
      .post('/v1/cases/intake')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .set('idempotency-key', key)
      .send({})
      .expect(201);
    expect(again.body.id).toBe(id);

    // The hidden type is never offered.
    const types = await h.http.get('/v1/case-types').set(owner.auth).set('x-org-id', orgId);
    if (types.status === 200)
      expect((types.body as { code: string }[]).map((t) => t.code)).not.toContain('UNSPECIFIED');

    // Scan into the universal slot (the case type is still unknown).
    await upload(h, owner, orgId, id, 'SCAN_ARCH', 'scan', 'sample-prep-scan.stl');

    // Submit refuses while the case type is unspecified.
    const early = await h.http
      .post(`/v1/cases/${id}/submit`)
      .set(owner.auth)
      .send({ expectedTotalMinor: 0 })
      .expect(412);
    expect(early.body.error?.message ?? early.body.message).toMatch(/Choose what we are designing/);

    // Intake-only PATCH (no case type) updates the note without pricing.
    const n = await h.http
      .patch(`/v1/cases/${id}`)
      .set(owner.auth)
      .send({ intakeNote: 'Updated note' })
      .expect(200);
    expect(n.body.intakeNote).toBe('Updated note');

    // Set the case type later: teeth + Rx + tier on one PATCH.
    const set = await h.http
      .patch(`/v1/cases/${id}`)
      .set(owner.auth)
      .send({
        caseTypeCode: 'CROWN',
        tierCode: 'STANDARD',
        teeth: [{ fdi: 36, role: 'PREP' }],
        rx: { shade: 'A2', material: 'ZIRCONIA', manufacturingMethod: 'MILL' },
      })
      .expect(200);
    expect(set.body.caseTypeCode).toBe('CROWN');
    expect(set.body.teeth).toEqual([36]);
    expect(set.body.intakeNote).toBe('Updated note');

    const q = await h.http
      .post('/v1/quote')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({ caseTypeCode: 'CROWN', tierCode: 'STANDARD', teeth: [36] })
      .expect(200);
    // A single 'scan' upload covers prep / opposing / bite for the crown.
    const done = await h.http
      .post(`/v1/cases/${id}/submit`)
      .set(owner.auth)
      .send({ expectedTotalMinor: q.body.totalMinor })
      .expect(200);
    expect(done.body.status).not.toBe('DRAFT');
  });

  it('enforces 150 MB on scans, 50 MB on other attachments, and audio-only voice notes', async () => {
    const r = await h.http
      .post('/v1/cases/intake')
      .set(owner.auth)
      .set('x-org-id', orgId)
      .send({})
      .expect(201);
    const id = r.body.id as string;

    const scanBig = await presign(id, {
      kind: 'SCAN_ARCH',
      slot: 'scan',
      fileName: 'upper.stl',
      sizeBytes: 151 * MB,
    }).expect(400);
    expect(JSON.stringify(scanBig.body)).toMatch(/at most 150 MB/);
    await presign(id, {
      kind: 'SCANNER_EXPORT_ZIP',
      slot: 'scan',
      fileName: 'export.zip',
      sizeBytes: 65 * MB,
    }).expect(201);

    const otherBig = await presign(id, {
      kind: 'ATTACHMENT',
      slot: 'other',
      fileName: 'rx.pdf',
      sizeBytes: 51 * MB,
    }).expect(400);
    expect(JSON.stringify(otherBig.body)).toMatch(/at most 50 MB/);
    await presign(id, {
      kind: 'PHOTO',
      slot: 'other',
      fileName: 'smile.jpg',
      sizeBytes: MB,
    }).expect(201);
    await presign(id, {
      kind: 'ATTACHMENT',
      slot: 'other',
      fileName: 'x.stl',
      sizeBytes: MB,
    }).expect(400);

    await presign(id, { kind: 'VOICE_NOTE', fileName: 'note.m4a', sizeBytes: MB }).expect(201);
    await presign(id, { kind: 'VOICE_NOTE', fileName: 'note.exe', sizeBytes: MB }).expect(400);
    await presign(id, { kind: 'VOICE_NOTE', fileName: 'note.m4a', sizeBytes: 25 * MB }).expect(400);
  });

  it('serves the files.intake limits and enforces an admin change', async () => {
    // Defaults = the founder's original numbers.
    const d = await h.http.get('/v1/files/intake-limits').set(owner.auth).expect(200);
    expect(d.body).toMatchObject({
      scanMaxMb: 150,
      scanMaxFiles: 5,
      otherMaxMb: 50,
      otherMaxFiles: 10,
      voiceMaxMb: 20,
      voiceMaxSeconds: 120,
    });
    const admin = await staff(h, 'ADMIN');
    // Out-of-bounds values are refused (scan at most 2048 MB).
    await h.http
      .put('/v1/admin/settings/files.intake')
      .set(admin.auth)
      .send({ value: { ...d.body, scanMaxMb: 5000 }, reason: 'e2e' })
      .expect(400);
    await h.http
      .put('/v1/admin/settings/files.intake')
      .set(admin.auth)
      .send({
        value: { ...d.body, scanMaxMb: 40, scanMaxFiles: 1, voiceMaxMb: 2 },
        reason: 'e2e: tighter intake limits',
      })
      .expect(200);
    try {
      const live = await h.http.get('/v1/files/intake-limits').set(owner.auth).expect(200);
      expect(live.body.scanMaxMb).toBe(40);
      const r = await h.http
        .post('/v1/cases/intake')
        .set(owner.auth)
        .set('x-org-id', orgId)
        .send({})
        .expect(201);
      const id = r.body.id as string;
      const big = await presign(id, {
        kind: 'SCAN_ARCH',
        slot: 'scan',
        fileName: 'upper.stl',
        sizeBytes: 41 * MB,
      }).expect(400);
      expect(JSON.stringify(big.body)).toMatch(/at most 40 MB/);
      await presign(id, {
        kind: 'SCAN_ARCH',
        slot: 'scan',
        fileName: 'upper.stl',
        sizeBytes: 39 * MB,
      }).expect(201);
      const second = await presign(id, {
        kind: 'SCAN_ARCH',
        slot: 'scan',
        fileName: 'lower.stl',
        sizeBytes: MB,
      }).expect(409);
      expect(JSON.stringify(second.body)).toMatch(/at most 1 file\b/);
      // Two uploads started at the same moment must not both take the only place.
      const other = await h.http
        .post('/v1/cases/intake')
        .set(owner.auth)
        .set('x-org-id', orgId)
        .send({})
        .expect(201);
      const race = await Promise.all(
        ['upper.stl', 'lower.stl'].map((fileName) =>
          presign(other.body.id as string, {
            kind: 'SCAN_ARCH',
            slot: 'scan',
            fileName,
            sizeBytes: MB,
          }),
        ),
      );
      expect(race.map((x) => x.status).sort()).toEqual([201, 409]);
      const voice = await presign(id, {
        kind: 'VOICE_NOTE',
        fileName: 'note.m4a',
        sizeBytes: 3 * MB,
      }).expect(400);
      expect(JSON.stringify(voice.body)).toMatch(/at most 2 MB/);
    } finally {
      await h.http.delete('/v1/admin/settings/files.intake').set(admin.auth).expect(204);
    }
  });

  // Real doctor export (gitignored patient data, read in place — never copied into fixtures):
  // a ~33 MB ZIP holding upper + lower jaw as both STL and PLY. Multipart upload with
  // per-part progress, accepted by the 'scan' slot, passes the 150 MB cap and the ZIP guards.
  const REAL = path.join(__dirname, '../../../../sample-data/real-cases/19b-M_scan-input.zip');
  (existsSync(REAL) ? it : it.skip)(
    'uploads a real scanner ZIP into the scan slot in parts with rising progress',
    async () => {
      const r = await h.http
        .post('/v1/cases/intake')
        .set(owner.auth)
        .set('x-org-id', orgId)
        .send({})
        .expect(201);
      const buf = readFileSync(REAL);
      const sha256 = createHash('sha256').update(buf).digest('hex');
      const p = await presign(r.body.id, {
        kind: 'SCANNER_EXPORT_ZIP',
        slot: 'scan',
        fileName: '19b-M_scan-input.zip',
        sizeBytes: buf.length,
        contentType: 'application/zip',
        sha256,
      }).expect(201);
      const partSize = p.body.partSize as number;
      expect(p.body.parts.length).toBe(Math.ceil(buf.length / partSize));
      const seen: number[] = [];
      const parts: { partNumber: number; etag: string }[] = [];
      let sent = 0;
      for (const part of p.body.parts as { partNumber: number; url: string }[]) {
        const chunk = buf.subarray((part.partNumber - 1) * partSize, part.partNumber * partSize);
        const url = new URL(part.url);
        const put = await h.http
          .put(`${url.pathname}${url.search}`)
          .set('content-type', 'application/octet-stream')
          .send(chunk)
          .expect(200);
        parts.push({ partNumber: part.partNumber, etag: String(put.headers.etag) });
        sent += chunk.length;
        seen.push(Math.round((sent / buf.length) * 100));
      }
      expect(seen.at(-1)).toBe(100);
      expect(seen).toEqual([...seen].sort((a, b) => a - b));
      const done = await h.http
        .post(`/v1/files/uploads/${p.body.fileId}/complete`)
        .set(owner.auth)
        .send({ parts, sha256, sizeBytes: buf.length })
        .expect(200);
      expect(done.body.uploadStatus).toBe('UPLOADED');
      expect(done.body.slot).toBe('scan');
    },
  );
});
