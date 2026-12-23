/**
 * Real Python worker, end to end: designer uploads a design version ->
 * preview.generate job -> POST {WORKER_URL}/api/preview (signed GET in, signed
 * PUT out as model/gltf-binary) -> GLB PREVIEW_MESH -> customer sees a GLB preview.
 *
 * Spawns workers/python/.venv's devserver on a free port with a throwaway
 * secret, and serves the API on a real port so the worker can reach the signed
 * local-storage URLs. Skipped when the venv is missing or DD_SKIP_REAL_WORKER=1.
 */
import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JobRunner } from '../../src/infra/jobs/job-runner';
import { PREVIEW_JOB } from '../../src/modules/cases/preview.service';
import { type Harness, type Session, startApp, TEST_DB } from './harness';
import { binary, clinic, readyCase, staff, upload } from './helpers';

const WORKERS = path.resolve(__dirname, '../../../../workers/python');
const PY = path.join(WORKERS, '.venv/bin/python');
const enabled = Boolean(TEST_DB) && existsSync(PY) && process.env.DD_SKIP_REAL_WORKER !== '1';
const suite = enabled ? describe : describe.skip;
const SECRET = `e2e-worker-secret-${Date.now()}-0123456789`;

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => resolve(port));
    });
  });
}

async function waitHealthy(url: string, ms: number): Promise<void> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const r = await fetch(`${url}/api/health`);
      if (r.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`worker did not become healthy at ${url}`);
}

suite('real worker preview (e2e)', () => {
  let h: Harness;
  let worker: ChildProcess;
  let ops: Session;
  let owner: Session;
  let orgId: string;

  beforeAll(async () => {
    const [wPort, aPort] = [await freePort(), await freePort()];
    const workerUrl = `http://127.0.0.1:${wPort}`;
    worker = spawn(PY, ['-m', 'dd_workers.devserver', '--port', String(wPort)], {
      cwd: WORKERS,
      env: { ...process.env, WORKER_SHARED_SECRET: SECRET, PYTHONDONTWRITEBYTECODE: '1' },
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    await waitHealthy(workerUrl, 20_000);
    h = await startApp({
      WORKER_URL: workerUrl,
      WORKER_SHARED_SECRET: SECRET,
      PUBLIC_API_URL: `http://127.0.0.1:${aPort}`,
    });
    await h.app.listen(aPort, '127.0.0.1');
    ops = await staff(h, 'ADMIN');
    ({ owner, orgId } = await clinic(h, 'Worker Clinic'));
  }, 60_000);
  afterAll(async () => {
    await h?.close();
    worker?.kill('SIGTERM');
  });

  it('designer upload -> preview.generate -> GLB PREVIEW_MESH -> customer preview', async () => {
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

    // Drain the preview job (an opportunistic runner may already have taken it).
    const runner = h.app.get(JobRunner);
    let mesh = null as null | { id: string; storageKey: string; contentType: string | null };
    for (let i = 0; i < 40 && !mesh; i++) {
      await runner.runOnce({ types: [PREVIEW_JOB], budgetMs: 20_000 });
      mesh = await h.prisma.caseFile.findFirst({
        where: { designVersionId: v.body.id, kind: 'PREVIEW_MESH' },
        select: { id: true, storageKey: true, contentType: true },
      });
      if (!mesh) await new Promise((r) => setTimeout(r, 250));
    }
    expect(mesh).toBeTruthy();
    expect(mesh!.contentType).toBe('model/gltf-binary');
    expect(mesh!.storageKey).toMatch(/\.glb$/);
    const job = await h.prisma.job.findFirst({
      where: { type: PREVIEW_JOB, payload: { path: ['designVersionId'], equals: v.body.id } },
      orderBy: { createdAt: 'desc' },
    });
    expect(job?.status).toBe('SUCCEEDED');
    const run = await h.prisma.jobRun.findFirst({ where: { jobId: job!.id, status: 'SUCCEEDED' } });
    expect(run).toBeTruthy();

    // QC passes -> preview already built -> PREVIEW_READY; the customer gets the GLB, not the STL.
    const r = await t('PREVIEW_PROCESSING');
    expect(r.body.status).toBe('PREVIEW_READY');
    const dv = await h.http
      .get(`/v1/cases/${c.id}/design-versions/${v.body.id}`)
      .set(owner.auth)
      .expect(200);
    expect(dv.body.preview).toMatchObject({ format: 'glb', watermarked: true });
    const u = new URL(dv.body.preview.url);
    const glb = await binary(h.http.get(`${u.pathname}${u.search}`)).expect(200);
    const buf = glb.body as Buffer;
    expect(buf.subarray(0, 4).toString('latin1')).toBe('glTF');
    expect(buf.readUInt32LE(4)).toBe(2); // glTF 2.0
    expect(buf.readUInt32LE(8)).toBe(buf.length);
  }, 120_000);
});
