/**
 * Postgres job queue: FOR UPDATE SKIP LOCKED claims, leases, retries with
 * exponential backoff, dead-letter (status DEAD), JobRun log.
 *
 * A simple queue would pick the oldest QUEUED row without a
 * lock (two crons could grab the same row) and recovered stuck GENERATING
 * rows by time threshold. Here claims are atomic and lease expiry hands a
 * crashed job to the next worker; jobs whose final attempt's lease expired
 * are dead-lettered instead of looping forever.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PRISMA, type Db } from '../../db/prisma.module';
import { backoffMs } from './backoff';
import {
  type ClaimedJob,
  type ClaimOptions,
  type EnqueueOptions,
  type EnqueueResult,
  type FailOutcome,
  type JobQueue,
  PermanentJobError,
} from './job-queue';

const DEFAULT_LEASE_MS = 5 * 60_000;
const MAX_ERROR_LEN = 2000;

export function errorText(error: unknown): string {
  const e = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return e.slice(0, MAX_ERROR_LEN);
}

@Injectable()
export class PostgresJobQueue implements JobQueue {
  readonly kind = 'postgres' as const;
  constructor(@Inject(PRISMA) private readonly prisma: Db) {}

  async enqueue<P extends object>(
    type: string,
    payload: P,
    opts: EnqueueOptions = {},
  ): Promise<EnqueueResult> {
    const runAt = opts.runAt ?? new Date(Date.now() + (opts.delayMs ?? 0));
    if (opts.dedupeKey) {
      // Cheap pre-check (the partial unique index still decides under races).
      const live = await this.prisma.job.findFirst({
        where: { dedupeKey: opts.dedupeKey, status: { in: ['QUEUED', 'RUNNING'] } },
        select: { id: true },
      });
      if (live) return { id: live.id, deduped: true };
    }
    try {
      const job = await this.prisma.job.create({
        data: {
          type,
          payload: payload as Prisma.InputJsonValue,
          runAt,
          priority: opts.priority ?? 0,
          maxAttempts: opts.maxAttempts ?? 5,
          dedupeKey: opts.dedupeKey ?? null,
        },
        select: { id: true },
      });
      return { id: job.id, deduped: false };
    } catch (e) {
      if (
        opts.dedupeKey &&
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        const live = await this.prisma.job.findFirst({
          where: { dedupeKey: opts.dedupeKey, status: { in: ['QUEUED', 'RUNNING'] } },
          select: { id: true },
        });
        if (live) return { id: live.id, deduped: true };
      }
      throw e;
    }
  }

  async claim<P = unknown>(opts: ClaimOptions): Promise<ClaimedJob<P>[]> {
    const limit = Math.max(1, Math.min(opts.limit ?? 1, 100));
    const leaseMs = opts.leaseMs ?? DEFAULT_LEASE_MS;
    const types = opts.types && opts.types.length > 0 ? opts.types : null;

    // Dead-letter jobs whose FINAL attempt's lease expired (worker crashed / timed out).
    await this.prisma.$executeRaw`
      UPDATE "Job"
         SET "status" = 'DEAD', "lockedUntil" = NULL, "lockedBy" = NULL, "completedAt" = now(), "updatedAt" = now(),
             "lastError" = COALESCE("lastError", 'Lease expired on final attempt (worker crashed or timed out)')
       WHERE "status" = 'RUNNING' AND "lockedUntil" < now() AND "attempts" >= "maxAttempts"`;

    const rows = await this.prisma.$queryRaw<
      {
        id: string;
        type: string;
        payload: unknown;
        attempts: number;
        maxAttempts: number;
        lockedUntil: Date;
      }[]
    >`
      WITH next AS (
        SELECT "id" FROM "Job"
         WHERE (("status" = 'QUEUED' AND "runAt" <= now())
             OR ("status" = 'RUNNING' AND "lockedUntil" < now()))
           AND (${types}::text[] IS NULL OR "type" = ANY(${types}::text[]))
         ORDER BY "priority" DESC, "runAt" ASC
         LIMIT ${limit}
         FOR UPDATE SKIP LOCKED
      )
      UPDATE "Job" AS j
         SET "status" = 'RUNNING',
             "lockedBy" = ${opts.workerId},
             "lockedUntil" = now() + (${leaseMs}::int * interval '1 millisecond'),
             "attempts" = j."attempts" + 1,
             "startedAt" = COALESCE(j."startedAt", now()),
             "updatedAt" = now()
        FROM next
       WHERE j."id" = next."id"
   RETURNING j."id", j."type", j."payload", j."attempts", j."maxAttempts", j."lockedUntil"`;

    return rows.map((r) => ({ ...r, payload: r.payload as P }));
  }

  async complete(jobId: string, workerId: string, result?: unknown): Promise<boolean> {
    const { count } = await this.prisma.job.updateMany({
      where: { id: jobId, lockedBy: workerId, status: 'RUNNING' },
      data: {
        status: 'SUCCEEDED',
        completedAt: new Date(),
        lockedUntil: null,
        result: result === undefined ? Prisma.JsonNull : (result as Prisma.InputJsonValue),
      },
    });
    return count === 1;
  }

  async fail(
    jobId: string,
    workerId: string,
    error: unknown,
    opts: { retryable?: boolean } = {},
  ): Promise<FailOutcome | 'LEASE_LOST'> {
    const job = await this.prisma.job.findFirst({
      where: { id: jobId, lockedBy: workerId, status: 'RUNNING' },
      select: { attempts: true, maxAttempts: true },
    });
    if (!job) return 'LEASE_LOST';
    const retryable = opts.retryable ?? !(error instanceof PermanentJobError);
    const dead = !retryable || job.attempts >= job.maxAttempts;
    await this.prisma.job.updateMany({
      where: { id: jobId, lockedBy: workerId, status: 'RUNNING' },
      data: dead
        ? {
            status: 'DEAD',
            lastError: errorText(error),
            lockedUntil: null,
            completedAt: new Date(),
          }
        : {
            status: 'QUEUED',
            lastError: errorText(error),
            lockedUntil: null,
            lockedBy: null,
            runAt: new Date(Date.now() + backoffMs(job.attempts)),
          },
    });
    return dead ? 'DEAD' : 'RETRY';
  }

  async extendLease(jobId: string, workerId: string, leaseMs: number): Promise<boolean> {
    const { count } = await this.prisma.job.updateMany({
      where: { id: jobId, lockedBy: workerId, status: 'RUNNING' },
      data: { lockedUntil: new Date(Date.now() + leaseMs) },
    });
    return count === 1;
  }

  async cancel(jobId: string): Promise<boolean> {
    const { count } = await this.prisma.job.updateMany({
      where: { id: jobId, status: 'QUEUED' },
      data: { status: 'CANCELLED', completedAt: new Date() },
    });
    return count === 1;
  }
}
