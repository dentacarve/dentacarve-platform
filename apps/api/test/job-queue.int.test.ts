/**
 * Integration test against a real Postgres (TEST_DATABASE_URL). Skipped when
 * not set. Setup once:
 *   createdb dentacarve_test
 *   DATABASE_URL=postgresql://$USER@localhost:5432/dentacarve_test pnpm --filter @dd/api exec prisma migrate deploy
 */
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PermanentJobError } from '../src/infra/jobs/job-queue';
import { PostgresJobQueue } from '../src/infra/jobs/postgres-job-queue';

const url = process.env.TEST_DATABASE_URL;
const suite = url ? describe : describe.skip;

suite('PostgresJobQueue (integration)', () => {
  let prisma: PrismaClient;
  let q: PostgresJobQueue;
  const T = `test.${Date.now()}`;

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: url });
    q = new PostgresJobQueue(prisma);
  });
  afterAll(async () => {
    await prisma.job.deleteMany({ where: { type: { startsWith: T } } });
    await prisma.$disconnect();
  });

  it('dedupes live jobs by key', async () => {
    const a = await q.enqueue(`${T}.dedupe`, { n: 1 }, { dedupeKey: `${T}-k1` });
    const b = await q.enqueue(`${T}.dedupe`, { n: 2 }, { dedupeKey: `${T}-k1` });
    expect(b).toEqual({ id: a.id, deduped: true });
  });

  it('claims atomically with SKIP LOCKED (no double claim)', async () => {
    const type = `${T}.claim`;
    for (let i = 0; i < 6; i++) await q.enqueue(type, { i });
    const [w1, w2] = await Promise.all([
      q.claim({ workerId: 'w1', types: [type], limit: 4 }),
      q.claim({ workerId: 'w2', types: [type], limit: 4 }),
    ]);
    const ids = [...w1, ...w2].map((j) => j.id);
    expect(ids.length).toBe(6);
    expect(new Set(ids).size).toBe(6);
    expect(w1.every((j) => j.attempts === 1)).toBe(true);
  });

  it('retries with backoff, then dead-letters', async () => {
    const type = `${T}.retry`;
    const { id } = await q.enqueue(type, {}, { maxAttempts: 2 });
    const [j1] = await q.claim({ workerId: 'w', types: [type] });
    expect(await q.fail(j1!.id, 'w', new Error('boom'))).toBe('RETRY');
    const row = await prisma.job.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe('QUEUED');
    expect(row.runAt.getTime()).toBeGreaterThan(Date.now());
    // Make it due now and fail the final attempt.
    await prisma.job.update({ where: { id }, data: { runAt: new Date() } });
    const [j2] = await q.claim({ workerId: 'w', types: [type] });
    expect(j2!.attempts).toBe(2);
    expect(await q.fail(j2!.id, 'w', new Error('boom again'))).toBe('DEAD');
  });

  it('dead-letters permanent errors immediately', async () => {
    const type = `${T}.perm`;
    await q.enqueue(type, {});
    const [j] = await q.claim({ workerId: 'w', types: [type] });
    expect(await q.fail(j!.id, 'w', new PermanentJobError('bad payload'))).toBe('DEAD');
  });

  it('re-claims a job whose lease expired (crashed worker)', async () => {
    const type = `${T}.lease`;
    const { id } = await q.enqueue(type, {});
    await q.claim({ workerId: 'crashed', types: [type], leaseMs: 1 });
    await new Promise((r) => setTimeout(r, 20));
    const [again] = await q.claim({ workerId: 'w2', types: [type] });
    expect(again?.id).toBe(id);
    expect(await q.complete(id, 'crashed')).toBe(false); // lost lease
    expect(await q.complete(id, 'w2', { ok: true })).toBe(true);
  });
});
