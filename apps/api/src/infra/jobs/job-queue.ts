/**
 * JobQueue seam. Postgres implementation today (postgres-job-queue.ts);
 * swap for BullMQ / SQS later without touching callers.
 *
 * Draining model (Neon cost rule): there is NO always-on poller in
 * production. The queue is drained by (a) the hourly cron at :30, (b) an
 * exact-time trigger from a delayed-message service (e.g. QStash) for
 * SLA-critical jobs, and (c) an opportunistic `runOnce` right after enqueue
 * inside the request when the job is urgent.
 */
export interface EnqueueOptions {
  /** Run no earlier than this time. */
  runAt?: Date;
  delayMs?: number;
  /** Higher runs first. */
  priority?: number;
  maxAttempts?: number;
  /** At most one QUEUED/RUNNING job per key (partial unique index). */
  dedupeKey?: string;
}

export interface EnqueueResult {
  id: string;
  /** True when a live job with the same dedupeKey already existed. */
  deduped: boolean;
}

export interface ClaimedJob<P = unknown> {
  id: string;
  type: string;
  payload: P;
  attempts: number;
  maxAttempts: number;
  lockedUntil: Date;
}

export interface ClaimOptions {
  workerId: string;
  types?: string[];
  limit?: number;
  /** Lease length; a crashed worker's job becomes claimable after it expires. */
  leaseMs?: number;
}

export type FailOutcome = 'RETRY' | 'DEAD';

export interface JobQueue {
  /** Backend (sqs jobs have no Postgres Job row, so run logs don't link to one). */
  readonly kind?: 'postgres' | 'sqs';
  enqueue<P extends object>(
    type: string,
    payload: P,
    opts?: EnqueueOptions,
  ): Promise<EnqueueResult>;
  claim<P = unknown>(opts: ClaimOptions): Promise<ClaimedJob<P>[]>;
  complete(jobId: string, workerId: string, result?: unknown): Promise<boolean>;
  fail(
    jobId: string,
    workerId: string,
    error: unknown,
    opts?: { retryable?: boolean },
  ): Promise<FailOutcome | 'LEASE_LOST'>;
  extendLease(jobId: string, workerId: string, leaseMs: number): Promise<boolean>;
  cancel(jobId: string): Promise<boolean>;
}

export interface JobContext {
  workerId: string;
  attempt: number;
  extendLease(ms: number): Promise<boolean>;
}

export type JobHandler<P = unknown> = (payload: P, ctx: JobContext) => Promise<unknown>;

/** Throw to fail without retrying (bad payload etc). */
export class PermanentJobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PermanentJobError';
  }
}

export const JOB_QUEUE = Symbol('JOB_QUEUE');
