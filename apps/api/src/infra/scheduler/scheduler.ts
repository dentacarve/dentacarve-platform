/**
 * Exact-time wake-ups (SLA due/at-risk moments, delayed jobs) without an
 * always-on poller (Neon cost rule). The job itself is a Postgres Job row
 * with runAt; the scheduler only makes sure something drains the queue at
 * that time:
 *  - QStashScheduler: publishes a delayed HTTP call (Upstash-Not-Before) to
 *    POST /v1/internal/jobs/trigger (production).
 *  - InProcessScheduler: setTimeout in this process (development only).
 *  - otherwise: the hourly cron picks it up (worst case ~1 h late).
 */
export interface WakeUp {
  at: Date;
  /** Job types to drain (default: all). */
  types?: string[];
  reason: string;
  /** Dedupe so the same wake-up isn't published twice. */
  dedupeId?: string;
}

export interface Scheduler {
  readonly kind: 'qstash' | 'in-process' | 'cron-only';
  wake(w: WakeUp): Promise<void>;
}

export const SCHEDULER = Symbol('SCHEDULER');
