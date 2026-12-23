import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PRISMA, type Db } from '../../db/prisma.module';
import { JOB_QUEUE, type JobQueue } from './job-queue';
import { JobRunner } from './job-runner';
import { PostgresJobQueue } from './postgres-job-queue';
import { SqsJobQueue } from './sqs-job-queue';

/** JOB_QUEUE_DRIVER=postgres (default) | sqs — env-only switch. */
export function createJobQueue(c: AppConfig, prisma: Db): JobQueue {
  if (c.JOB_QUEUE_DRIVER === 'sqs' && c.SQS_QUEUE_URL && c.AWS_REGION)
    return new SqsJobQueue({
      region: c.AWS_REGION,
      queueUrl: c.SQS_QUEUE_URL,
      dlqUrl: c.SQS_DLQ_URL,
    });
  return new PostgresJobQueue(prisma);
}

@Global()
@Module({
  providers: [
    { provide: JOB_QUEUE, inject: [APP_CONFIG, PRISMA], useFactory: createJobQueue },
    JobRunner,
  ],
  exports: [JOB_QUEUE, JobRunner],
})
export class JobsModule {}
