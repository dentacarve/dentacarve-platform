/**
 * Phase 4 (reports-infra): AWS adapters behind the existing seams, tested with
 * mocked SDK clients (no AWS account, no network). Switching = env change only.
 */
import {
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  type S3Client as S3ClientType,
} from '@aws-sdk/client-s3';
import { SendEmailCommand } from '@aws-sdk/client-sesv2';
import {
  ChangeMessageVisibilityCommand,
  DeleteMessageCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
} from '@aws-sdk/client-sqs';
import { describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../src/config/env';
import { LogEmailSender, ResendEmailSender } from '../src/infra/email/email-sender';
import { createEmailSender } from '../src/infra/email/email.module';
import { SesEmailSender } from '../src/infra/email/ses-email-sender';
import { PermanentJobError } from '../src/infra/jobs/job-queue';
import { createJobQueue } from '../src/infra/jobs/jobs.module';
import { PostgresJobQueue } from '../src/infra/jobs/postgres-job-queue';
import { SqsJobQueue } from '../src/infra/jobs/sqs-job-queue';
import { R2Storage } from '../src/infra/storage/r2-storage';
import { S3Storage } from '../src/infra/storage/s3-storage';
import { pickDriver } from '../src/infra/storage/storage.module';
import { type Db } from '../src/db/prisma.module';

const base = { DATABASE_URL: 'postgresql://localhost/x', NODE_ENV: 'test' };
const cfg = (extra: Record<string, string> = {}) => loadEnv({ ...base, ...extra });

/** Real S3Client (local SigV4 presigning) with `send` mocked. */
function fakeS3(region: string, endpoint?: string) {
  const client = new S3Client({
    region,
    endpoint,
    forcePathStyle: Boolean(endpoint),
    credentials: { accessKeyId: 'AKIDTEST', secretAccessKey: 'secret-test' },
  });
  const send = vi.fn();
  (client as unknown as { send: typeof send }).send = send;
  return { client: client as S3ClientType, send };
}

describe('storage: S3 driver (shares the R2 code path)', () => {
  it('is selected by env and configured by bucket + region only', () => {
    const s3cfg = cfg({ S3_BUCKET: 'df-prod', AWS_REGION: 'ap-south-1' });
    const s3 = new S3Storage(s3cfg);
    const r2 = new R2Storage(s3cfg);
    expect(s3.isConfigured()).toBe(true);
    expect(r2.isConfigured()).toBe(false);
    expect(pickDriver(s3cfg, r2, s3)).toBe('s3');
    expect(pickDriver(cfg({ STORAGE_DRIVER: 's3' }), r2, s3)).toBe('s3');
    expect(pickDriver(cfg(), new R2Storage(cfg()), new S3Storage(cfg()))).toBe('local');
    const both = cfg({
      R2_ACCOUNT_ID: 'acc',
      R2_ACCESS_KEY_ID: 'k',
      R2_SECRET_ACCESS_KEY: 's',
      R2_BUCKET: 'b',
      S3_BUCKET: 'df-prod',
      AWS_REGION: 'ap-south-1',
    });
    // R2 stays the default while its keys exist; STORAGE_DRIVER=s3 flips it.
    expect(pickDriver(both, new R2Storage(both), new S3Storage(both))).toBe('r2');
  });

  it('refuses to run unconfigured', async () => {
    await expect(new S3Storage(cfg()).getObject('k')).rejects.toThrow(/S3_BUCKET/);
  });

  it('writes, heads and presigns against the configured bucket', async () => {
    const c = cfg({ S3_BUCKET: 'df-prod', AWS_REGION: 'ap-south-1' });
    const { client, send } = fakeS3('ap-south-1');
    const s3 = new S3Storage(c).useClient(client);
    send.mockResolvedValueOnce({});
    await s3.putObject('exports/reports/r1.csv', Buffer.from('a,b'), 'text/csv');
    const put = send.mock.calls[0]![0] as PutObjectCommand;
    expect(put).toBeInstanceOf(PutObjectCommand);
    expect(put.input).toMatchObject({
      Bucket: 'df-prod',
      Key: 'exports/reports/r1.csv',
      ContentType: 'text/csv',
    });

    send.mockRejectedValueOnce(
      Object.assign(new Error('NotFound'), { $metadata: { httpStatusCode: 404 } }),
    );
    expect(await s3.head('missing')).toBeNull();
    send.mockResolvedValueOnce({ ContentLength: 42, ETag: '"e"', ContentType: 'text/csv' });
    expect(await s3.head('present')).toMatchObject({ sizeBytes: 42, etag: '"e"' });
    expect(send.mock.calls[2]![0]).toBeInstanceOf(HeadObjectCommand);

    const url = new URL(
      await s3.presignGet({
        key: 'org/o/case/c/outputs/f.stl',
        expiresInSeconds: 300,
        downloadFileName: 'crown "x".stl',
      }),
    );
    expect(url.hostname).toBe('df-prod.s3.ap-south-1.amazonaws.com');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
    expect(url.searchParams.get('response-content-disposition')).toBe(
      'attachment; filename="crown _x_.stl"',
    );
  });

  it('caps presign expiry at 7 days (S3 limit) and uses the R2 endpoint for R2', async () => {
    const c = cfg({
      R2_ACCOUNT_ID: 'acc',
      R2_ACCESS_KEY_ID: 'k',
      R2_SECRET_ACCESS_KEY: 's',
      R2_BUCKET: 'df',
    });
    const { client } = fakeS3('auto', 'https://acc.r2.cloudflarestorage.com');
    const r2 = new R2Storage(c).useClient(client);
    const url = new URL(await r2.presignPut({ key: 'k', expiresInSeconds: 30 * 86400 }));
    expect(url.hostname).toBe('acc.r2.cloudflarestorage.com');
    expect(url.searchParams.get('X-Amz-Expires')).toBe(String(7 * 86400));
  });
});

/** Minimal in-memory SQS: records commands and replays queued messages. */
function fakeSqs() {
  const sent: SendMessageCommand[] = [];
  const calls: unknown[] = [];
  let inbox: {
    MessageId: string;
    ReceiptHandle: string;
    Body: string;
    Attributes: Record<string, string>;
  }[] = [];
  const send = vi.fn(async (cmd: unknown) => {
    calls.push(cmd);
    if (cmd instanceof SendMessageCommand) {
      sent.push(cmd);
      return { MessageId: `m${sent.length}` };
    }
    if (cmd instanceof ReceiveMessageCommand) {
      const out = inbox.slice(0, cmd.input.MaxNumberOfMessages ?? 1);
      inbox = inbox.slice(out.length);
      return { Messages: out };
    }
    return {};
  });
  return {
    client: { send } as never,
    sent,
    calls,
    deliver(id: string, body: object, receiveCount = 1) {
      inbox.push({
        MessageId: id,
        ReceiptHandle: `rh-${id}`,
        Body: JSON.stringify(body),
        Attributes: { ApproximateReceiveCount: String(receiveCount) },
      });
    },
  };
}

describe('job queue: SQS adapter', () => {
  const opts = {
    region: 'ap-south-1',
    queueUrl: 'https://sqs.ap-south-1.amazonaws.com/000000000000/df-jobs',
    dlqUrl: 'https://sqs.ap-south-1.amazonaws.com/000000000000/df-jobs-dlq',
  };

  it('is selected by env only', () => {
    const prisma = {} as Db;
    expect(createJobQueue(cfg(), prisma)).toBeInstanceOf(PostgresJobQueue);
    expect(
      createJobQueue(
        cfg({ JOB_QUEUE_DRIVER: 'sqs', SQS_QUEUE_URL: opts.queueUrl, AWS_REGION: 'ap-south-1' }),
        prisma,
      ),
    ).toBeInstanceOf(SqsJobQueue);
    expect(() => loadEnv({ ...base, NODE_ENV: 'production', JOB_QUEUE_DRIVER: 'sqs' })).toThrow(
      /SQS_QUEUE_URL/,
    );
  });

  it('enqueues with a delay (<= 15 min) or a notBefore for longer waits', async () => {
    const f = fakeSqs();
    const q = new SqsJobQueue(opts, f.client);
    const r = await q.enqueue(
      'reports.generate',
      { runId: 'r1' },
      { delayMs: 60_000, maxAttempts: 3 },
    );
    expect(r).toEqual({ id: 'm1', deduped: false });
    expect(f.sent[0]!.input.DelaySeconds).toBe(60);
    expect(JSON.parse(f.sent[0]!.input.MessageBody!)).toMatchObject({
      type: 'reports.generate',
      payload: { runId: 'r1' },
      maxAttempts: 3,
    });
    expect(f.sent[0]!.input.MessageAttributes?.type?.StringValue).toBe('reports.generate');

    await q.enqueue('sla.check', {}, { runAt: new Date(Date.now() + 3 * 3600_000) });
    expect(f.sent[1]!.input.DelaySeconds).toBe(900);
    expect(JSON.parse(f.sent[1]!.input.MessageBody!).notBefore).toBeTruthy();
  });

  it('uses MessageDeduplicationId on FIFO queues', async () => {
    const f = fakeSqs();
    const q = new SqsJobQueue({ ...opts, queueUrl: `${opts.queueUrl}.fifo` }, f.client);
    await q.enqueue('privacy.export', { exportId: 'e1' }, { dedupeKey: 'export:e1' });
    expect(f.sent[0]!.input).toMatchObject({
      MessageGroupId: 'privacy.export',
      MessageDeduplicationId: 'export:e1',
    });
    expect(f.sent[0]!.input.DelaySeconds).toBeUndefined();
  });

  it('claims with a lease, skips foreign and not-yet-due jobs, completes by deleting', async () => {
    const f = fakeSqs();
    const q = new SqsJobQueue(opts, f.client);
    f.deliver('a', {
      type: 'reports.generate',
      payload: { runId: 'r1' },
      maxAttempts: 3,
      priority: 0,
    });
    f.deliver('b', { type: 'other.type', payload: {}, maxAttempts: 3, priority: 0 });
    f.deliver('c', {
      type: 'reports.generate',
      payload: {},
      maxAttempts: 3,
      priority: 0,
      notBefore: new Date(Date.now() + 600_000).toISOString(),
    });
    const jobs = await q.claim({
      workerId: 'w1',
      types: ['reports.generate'],
      limit: 10,
      leaseMs: 120_000,
    });
    expect(jobs.map((j) => j.id)).toEqual(['a']);
    const recv = f.calls.find((c) => c instanceof ReceiveMessageCommand) as ReceiveMessageCommand;
    expect(recv.input.VisibilityTimeout).toBe(120);
    const vis = f.calls.filter(
      (c) => c instanceof ChangeMessageVisibilityCommand,
    ) as ChangeMessageVisibilityCommand[];
    expect(vis.map((v) => [v.input.ReceiptHandle, v.input.VisibilityTimeout])).toEqual([
      ['rh-b', 0],
      ['rh-c', 600],
    ]);
    expect(await q.complete('a', 'other-worker')).toBe(false);
    expect(await q.complete('a', 'w1')).toBe(true);
    const del = f.calls.at(-1) as DeleteMessageCommand;
    expect(del).toBeInstanceOf(DeleteMessageCommand);
    expect(del.input.ReceiptHandle).toBe('rh-a');
  });

  it('retries with backoff, then dead-letters to the DLQ', async () => {
    const f = fakeSqs();
    const q = new SqsJobQueue(opts, f.client);
    f.deliver('a', { type: 't', payload: {}, maxAttempts: 3, priority: 0 }, 1);
    await q.claim({ workerId: 'w', limit: 1 });
    expect(await q.fail('a', 'w', new Error('boom'))).toBe('RETRY');
    expect(f.calls.at(-1)).toBeInstanceOf(ChangeMessageVisibilityCommand);

    f.deliver('a', { type: 't', payload: {}, maxAttempts: 3, priority: 0 }, 3);
    await q.claim({ workerId: 'w', limit: 1 });
    expect(await q.fail('a', 'w', new Error('boom'))).toBe('DEAD');
    const dlq = f.sent.at(-1)!;
    expect(dlq.input.QueueUrl).toBe(opts.dlqUrl);
    expect(dlq.input.MessageAttributes?.error?.StringValue).toContain('boom');
    expect(f.calls.at(-1)).toBeInstanceOf(DeleteMessageCommand);

    f.deliver('p', { type: 't', payload: {}, maxAttempts: 5, priority: 0 }, 1);
    await q.claim({ workerId: 'w', limit: 1 });
    expect(await q.fail('p', 'w', new PermanentJobError('bad payload'))).toBe('DEAD');
    expect(await q.fail('p', 'w', new Error('again'))).toBe('LEASE_LOST');
    expect(await q.cancel()).toBe(false);
  });
});

describe('email: SES adapter', () => {
  it('is selected by EMAIL_PROVIDER=ses (Resend / log unchanged)', () => {
    expect(createEmailSender(cfg())).toBeInstanceOf(LogEmailSender);
    expect(createEmailSender(cfg({ RESEND_API_KEY: 're_x' }))).toBeInstanceOf(ResendEmailSender);
    expect(
      createEmailSender(cfg({ EMAIL_PROVIDER: 'ses', AWS_REGION: 'ap-south-1' })),
    ).toBeInstanceOf(SesEmailSender);
    expect(
      createEmailSender(cfg({ EMAIL_PROVIDER: 'log', RESEND_API_KEY: 're_x' })),
    ).toBeInstanceOf(LogEmailSender);
    expect(() => loadEnv({ ...base, NODE_ENV: 'production', EMAIL_PROVIDER: 'ses' })).toThrow(
      /AWS_REGION/,
    );
  });

  it('sends a simple UTF-8 message with the configuration set and an idempotency tag', async () => {
    const send = vi.fn().mockResolvedValue({ MessageId: 'ses-1' });
    const s = new SesEmailSender(
      {
        region: 'ap-south-1',
        from: 'DentaCarve <no-reply@dentaforge.test>',
        configurationSet: 'df-default',
      },
      { send } as never,
    );
    const r = await s.send({
      to: 'a@b.test',
      subject: 'Report ready',
      text: 'Hi',
      html: '<p>Hi</p>',
      idempotencyKey: 'report:r1',
    });
    expect(r.id).toBe('ses-1');
    const cmd = send.mock.calls[0]![0] as SendEmailCommand;
    expect(cmd).toBeInstanceOf(SendEmailCommand);
    expect(cmd.input).toMatchObject({
      FromEmailAddress: 'DentaCarve <no-reply@dentaforge.test>',
      Destination: { ToAddresses: ['a@b.test'] },
      ConfigurationSetName: 'df-default',
      Content: {
        Simple: {
          Subject: { Data: 'Report ready' },
          Body: { Text: { Data: 'Hi' }, Html: { Data: '<p>Hi</p>' } },
        },
      },
      EmailTags: [{ Name: 'idempotency', Value: 'report_r1' }],
    });
  });
});
