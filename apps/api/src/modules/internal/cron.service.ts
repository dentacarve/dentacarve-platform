/**
 * Cron registry (the earlier app vercel.json pattern: one hourly cron at :30 — never more
 * often, Neon cost rule). Modules register named tasks at init; the hourly
 * endpoint runs each (JobRun row per task, cronName set), then drains the
 * job queue for the remaining budget.
 */
import { Inject, Injectable } from '@nestjs/common';
import { logger } from '../../common/logger';
import { PRISMA, type Db } from '../../db/prisma.module';
import { JobRunner, type RunSummary } from '../../infra/jobs/job-runner';
import { errorText } from '../../infra/jobs/postgres-job-queue';

export type CronTask = () => Promise<Record<string, unknown> | void>;

export interface CronReport {
  tasks: {
    name: string;
    status: 'SUCCEEDED' | 'FAILED';
    durationMs: number;
    result?: unknown;
    error?: string;
  }[];
  jobs: RunSummary;
}

@Injectable()
export class CronService {
  private readonly tasks = new Map<string, CronTask>();

  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly runner: JobRunner,
  ) {}

  register(name: string, task: CronTask): void {
    if (this.tasks.has(name)) throw new Error(`Cron task already registered: ${name}`);
    this.tasks.set(name, task);
  }

  names(): string[] {
    return [...this.tasks.keys()];
  }

  async runTask(name: string): Promise<CronReport['tasks'][number]> {
    const task = this.tasks.get(name);
    if (!task) throw new Error(`Unknown cron task ${name}`);
    const run = await this.prisma.jobRun.create({
      data: { jobType: 'cron', cronName: name, status: 'RUNNING' },
      select: { id: true },
    });
    const t0 = Date.now();
    try {
      const result = (await task()) ?? {};
      const durationMs = Date.now() - t0;
      await this.prisma.jobRun.update({
        where: { id: run.id },
        data: { status: 'SUCCEEDED', finishedAt: new Date(), durationMs },
      });
      return { name, status: 'SUCCEEDED', durationMs, result };
    } catch (e) {
      const durationMs = Date.now() - t0;
      logger().event('error', 'cron task failed', { name, error: errorText(e) }, 'Cron');
      await this.prisma.jobRun.update({
        where: { id: run.id },
        data: { status: 'FAILED', error: errorText(e), finishedAt: new Date(), durationMs },
      });
      return { name, status: 'FAILED', durationMs, error: errorText(e) };
    }
  }

  async runHourly(budgetMs = 50_000): Promise<CronReport> {
    const started = Date.now();
    const tasks: CronReport['tasks'] = [];
    for (const name of this.tasks.keys()) tasks.push(await this.runTask(name));
    const jobs = await this.runner.runOnce({
      budgetMs: Math.max(5_000, budgetMs - (Date.now() - started)),
    });
    return { tasks, jobs };
  }
}
