import { Global, Injectable, Module, type OnApplicationShutdown } from '@nestjs/common';
import { logger } from '../../common/logger';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { JobRunner } from '../jobs/job-runner';
import { SCHEDULER, type Scheduler, type WakeUp } from './scheduler';

/** QStash (Upstash) delayed publish: exact-time callback into /v1/internal/jobs/trigger. */
@Injectable()
export class QStashScheduler implements Scheduler {
  readonly kind = 'qstash' as const;
  constructor(private readonly config: AppConfig) {}

  async wake(w: WakeUp): Promise<void> {
    const target = `${(this.config.PUBLIC_API_URL ?? '').replace(/\/+$/, '')}/v1/internal/jobs/trigger`;
    try {
      const res = await fetch(
        `${this.config.QSTASH_URL.replace(/\/+$/, '')}/v2/publish/${target}`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(5000),
          headers: {
            authorization: `Bearer ${this.config.QSTASH_TOKEN}`,
            'content-type': 'application/json',
            'upstash-not-before': String(Math.max(0, Math.floor(w.at.getTime() / 1000))),
            ...(w.dedupeId
              ? { 'upstash-deduplication-id': w.dedupeId.replace(/[^\w.-]/g, '_') }
              : {}),
          },
          body: JSON.stringify({ types: w.types ?? null, reason: w.reason }),
        },
      );
      if (!res.ok) throw new Error(`QStash ${res.status}`);
    } catch (e) {
      // Never fail the caller: the hourly cron is the safety net.
      logger().event(
        'warn',
        'qstash wake failed',
        { error: (e as Error).message, reason: w.reason },
        'Scheduler',
      );
    }
  }
}

/** Development: a timer in this process. Not for serverless (the process freezes). */
@Injectable()
export class InProcessScheduler implements Scheduler, OnApplicationShutdown {
  readonly kind = 'in-process' as const;
  private timers = new Map<string, NodeJS.Timeout>();
  constructor(private readonly runner: JobRunner) {}

  async wake(w: WakeUp): Promise<void> {
    const id = w.dedupeId ?? `${w.reason}:${w.at.getTime()}`;
    if (this.timers.has(id)) return;
    // setTimeout caps at ~24.8 days; later wake-ups are left to the cron.
    const delay = Math.min(Math.max(0, w.at.getTime() - Date.now()) + 250, 2_147_000_000);
    const t = setTimeout(() => {
      this.timers.delete(id);
      void this.runner
        .runOnce({ budgetMs: 30_000, types: w.types })
        .catch((e: unknown) =>
          logger().event(
            'warn',
            'in-process wake failed',
            { error: (e as Error).message },
            'Scheduler',
          ),
        );
    }, delay);
    t.unref();
    this.timers.set(id, t);
  }

  onApplicationShutdown(): void {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
  }
}

@Injectable()
export class CronOnlyScheduler implements Scheduler {
  readonly kind = 'cron-only' as const;
  async wake(): Promise<void> {
    /* picked up by the hourly cron */
  }
}

@Global()
@Module({
  providers: [
    {
      provide: SCHEDULER,
      inject: [APP_CONFIG, JobRunner],
      useFactory: (config: AppConfig, runner: JobRunner): Scheduler => {
        if (config.QSTASH_TOKEN && config.PUBLIC_API_URL) return new QStashScheduler(config);
        if (
          !config.isProduction &&
          !config.isServerless &&
          !config.DISABLE_INPROCESS_SCHEDULER &&
          config.NODE_ENV !== 'test'
        )
          return new InProcessScheduler(runner);
        return new CronOnlyScheduler();
      },
    },
  ],
  exports: [SCHEDULER],
})
export class SchedulerModule {}
