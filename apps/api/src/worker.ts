/**
 * Long-running queue worker for container hosts (ECS Fargate "workers"
 * service). NOT used on Vercel + Neon: there the queue is drained by the
 * hourly cron and exact-time triggers (Neon cost rule) — an always-on poller
 * would keep Neon awake. On AWS (RDS / SQS) this loop replaces both:
 *
 *   node dist/worker.js
 *
 * Env: WORKER_POLL_MS (idle wait, default 5000), WORKER_RUN_CRON=true to also
 * run the hourly cron tasks at minute 30 (instead of an EventBridge schedule).
 * SIGTERM finishes the current batch, then exits (ECS stopTimeout).
 */
import 'reflect-metadata';
import { createApp } from './main';
import { logger } from './common/logger';
import { JobRunner } from './infra/jobs/job-runner';
import { CronService } from './modules/internal/cron.service';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runWorker(signal: { stopped: boolean }): Promise<void> {
  const app = await createApp();
  await app.init();
  const runner = app.get(JobRunner);
  const cron = app.get(CronService);
  const pollMs = Number(process.env.WORKER_POLL_MS ?? 5000);
  const runCron = process.env.WORKER_RUN_CRON === 'true';
  let lastCronHour = -1;
  logger().info('queue worker started', { pollMs, runCron }, 'Worker');
  while (!signal.stopped) {
    const now = new Date();
    if (runCron && now.getUTCMinutes() >= 30 && now.getUTCHours() !== lastCronHour) {
      lastCronHour = now.getUTCHours();
      const r = await cron.runHourly(50_000).catch((e: Error) => ({ error: e.message }));
      logger().info('hourly cron ran', { result: r }, 'Worker');
    }
    const s = await runner.runOnce({ budgetMs: 50_000 });
    if (s.claimed === 0) await sleep(pollMs);
  }
  await app.close();
}

if (require.main === module) {
  const signal = { stopped: false };
  for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => (signal.stopped = true));
  runWorker(signal).then(
    () => process.exit(0),
    (e: unknown) => {
      console.error(e);
      process.exit(1);
    },
  );
}
