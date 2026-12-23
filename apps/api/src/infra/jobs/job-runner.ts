/**
 * Drains the queue for a bounded time budget (fits a serverless invocation).
 * Every attempt writes a JobRun row (run log for the monitoring dashboard).
 */
import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { logger } from '../../common/logger';
import { PRISMA, type Db } from '../../db/prisma.module';
import { type JobHandler, JOB_QUEUE, type JobQueue } from './job-queue';
import { errorText } from './postgres-job-queue';

export interface RunSummary {
  workerId: string;
  claimed: number;
  succeeded: number;
  retried: number;
  dead: number;
}

@Injectable()
export class JobRunner {
  private readonly handlers = new Map<string, JobHandler>();

  constructor(
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @Inject(PRISMA) private readonly prisma: Db,
  ) {}

  register<P>(type: string, handler: JobHandler<P>): void {
    if (this.handlers.has(type)) throw new Error(`Job handler already registered: ${type}`);
    this.handlers.set(type, handler as JobHandler);
  }

  registeredTypes(): string[] {
    return [...this.handlers.keys()];
  }

  async runOnce(
    opts: { budgetMs?: number; batch?: number; leaseMs?: number; types?: string[] } = {},
  ): Promise<RunSummary> {
    const workerId = `w-${randomUUID().slice(0, 8)}`;
    const deadline = Date.now() + (opts.budgetMs ?? 50_000);
    const types = opts.types ?? this.registeredTypes();
    const summary: RunSummary = { workerId, claimed: 0, succeeded: 0, retried: 0, dead: 0 };
    if (types.length === 0) return summary;

    while (Date.now() < deadline) {
      const jobs = await this.queue.claim({
        workerId,
        types,
        limit: opts.batch ?? 5,
        leaseMs: opts.leaseMs ?? 5 * 60_000,
      });
      if (jobs.length === 0) break;
      summary.claimed += jobs.length;
      for (const job of jobs) {
        const handler = this.handlers.get(job.type);
        const run = await this.prisma.jobRun.create({
          data: {
            // SQS message ids are not Job rows (FK); keep the type + worker for the run log.
            jobId: this.queue.kind === 'sqs' ? null : job.id,
            jobType: job.type,
            workerId,
            attempt: job.attempts,
            status: 'RUNNING',
          },
          select: { id: true, startedAt: true },
        });
        const t0 = Date.now();
        try {
          if (!handler) throw new Error(`No handler for job type ${job.type}`);
          const result = await handler(job.payload, {
            workerId,
            attempt: job.attempts,
            extendLease: (ms) => this.queue.extendLease(job.id, workerId, ms),
          });
          await this.queue.complete(job.id, workerId, result);
          summary.succeeded++;
          await this.prisma.jobRun.update({
            where: { id: run.id },
            data: { status: 'SUCCEEDED', finishedAt: new Date(), durationMs: Date.now() - t0 },
          });
        } catch (e) {
          const outcome = await this.queue.fail(job.id, workerId, e);
          if (outcome === 'DEAD') summary.dead++;
          else summary.retried++;
          logger().event(
            'warn',
            'job failed',
            { jobId: job.id, type: job.type, attempt: job.attempts, outcome, error: errorText(e) },
            'JobRunner',
          );
          await this.prisma.jobRun.update({
            where: { id: run.id },
            data: {
              status: 'FAILED',
              error: errorText(e),
              finishedAt: new Date(),
              durationMs: Date.now() - t0,
            },
          });
        }
      }
    }
    return summary;
  }
}
