/**
 * Amazon SQS implementation of JobQueue (the AWS move; JOB_QUEUE_DRIVER=sqs).
 * Callers don't change: enqueue/claim/complete/fail/extendLease map onto SQS.
 *
 *  - enqueue   -> SendMessage. Body = { type, payload, notBefore, maxAttempts, priority }.
 *                 SQS delays max 15 min, so longer runAt values are stored as
 *                 `notBefore`; a claim that sees a not-yet-due message hides it
 *                 again until it is due (ChangeMessageVisibility, max 12 h).
 *                 dedupeKey -> MessageDeduplicationId on FIFO queues (5-min window);
 *                 standard queues ignore it (handlers are idempotent anyway).
 *  - claim     -> ReceiveMessage with VisibilityTimeout = lease. A message of a
 *                 type this worker doesn't handle is released (visibility 0).
 *                 attempts = ApproximateReceiveCount.
 *  - complete  -> DeleteMessage.
 *  - fail      -> retry: ChangeMessageVisibility(backoff). Dead: SendMessage to
 *                 SQS_DLQ_URL (when set) + DeleteMessage; otherwise the queue's
 *                 redrive policy (maxReceiveCount) moves it to the DLQ.
 *  - extendLease -> ChangeMessageVisibility.
 *  - cancel    -> not supported by SQS (returns false); handlers check state.
 *
 * Receipt handles live in memory per process (jobId = MessageId), which is
 * fine because the claimer and completer are always the same JobRunner pass.
 * Known gap vs Postgres: the admin job table / retry button show Postgres
 * jobs only; with SQS use the DLQ + CloudWatch alarms (docs/AWS-MIGRATION.md).
 */
import {
  ChangeMessageVisibilityCommand,
  DeleteMessageCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
  SQSClient,
} from '@aws-sdk/client-sqs';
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
import { errorText } from './postgres-job-queue';

/** SQS limits. */
const MAX_DELAY_S = 900;
const MAX_VISIBILITY_S = 12 * 3600;
const MAX_BATCH = 10;

export type SqsClientLike = Pick<SQSClient, 'send'>;

interface Envelope {
  type: string;
  payload: unknown;
  notBefore?: string;
  maxAttempts: number;
  priority: number;
}

interface Held {
  receiptHandle: string;
  workerId: string;
  body: Envelope;
  attempts: number;
}

export class SqsJobQueue implements JobQueue {
  readonly kind = 'sqs' as const;
  private readonly client: SqsClientLike;
  private readonly held = new Map<string, Held>();
  private readonly fifo: boolean;

  constructor(
    private readonly opts: { region: string; queueUrl: string; dlqUrl?: string },
    client?: SqsClientLike,
  ) {
    this.client = client ?? new SQSClient({ region: opts.region });
    this.fifo = opts.queueUrl.endsWith('.fifo');
  }

  async enqueue<P extends object>(
    type: string,
    payload: P,
    opts: EnqueueOptions = {},
  ): Promise<EnqueueResult> {
    const runAt = opts.runAt ?? new Date(Date.now() + (opts.delayMs ?? 0));
    const delayS = Math.max(0, Math.ceil((runAt.getTime() - Date.now()) / 1000));
    const body: Envelope = {
      type,
      payload,
      maxAttempts: opts.maxAttempts ?? 5,
      priority: opts.priority ?? 0,
      ...(delayS > MAX_DELAY_S ? { notBefore: runAt.toISOString() } : {}),
    };
    const out = await this.client.send(
      new SendMessageCommand({
        QueueUrl: this.opts.queueUrl,
        MessageBody: JSON.stringify(body),
        MessageAttributes: { type: { DataType: 'String', StringValue: type } },
        // FIFO queues don't support per-message delay; standard queues do.
        ...(this.fifo
          ? {
              MessageGroupId: type,
              MessageDeduplicationId: (opts.dedupeKey ?? `${type}:${Date.now()}:${Math.random()}`)
                .replace(/[^\w!"#$%&'()*+,\-./:;<=>?@[\\\]^`{|}~]/g, '_')
                .slice(0, 128),
            }
          : { DelaySeconds: Math.min(delayS, MAX_DELAY_S) }),
      }),
    );
    if (!out.MessageId) throw new Error('SQS did not return a MessageId');
    return { id: out.MessageId, deduped: false };
  }

  async claim<P = unknown>(opts: ClaimOptions): Promise<ClaimedJob<P>[]> {
    const leaseS = Math.min(
      MAX_VISIBILITY_S,
      Math.max(1, Math.ceil((opts.leaseMs ?? 5 * 60_000) / 1000)),
    );
    const out = await this.client.send(
      new ReceiveMessageCommand({
        QueueUrl: this.opts.queueUrl,
        MaxNumberOfMessages: Math.max(1, Math.min(opts.limit ?? 1, MAX_BATCH)),
        VisibilityTimeout: leaseS,
        WaitTimeSeconds: 0,
        MessageSystemAttributeNames: ['ApproximateReceiveCount'],
        MessageAttributeNames: ['type'],
      }),
    );
    const jobs: ClaimedJob<P>[] = [];
    for (const m of out.Messages ?? []) {
      if (!m.MessageId || !m.ReceiptHandle || !m.Body) continue;
      let body: Envelope;
      try {
        body = JSON.parse(m.Body) as Envelope;
      } catch {
        await this.deadLetter(m.ReceiptHandle, m.Body, 'Unparseable message body');
        continue;
      }
      if (opts.types && opts.types.length > 0 && !opts.types.includes(body.type)) {
        await this.setVisibility(m.ReceiptHandle, 0); // someone else's job
        continue;
      }
      if (body.notBefore) {
        const waitS = Math.ceil((Date.parse(body.notBefore) - Date.now()) / 1000);
        if (waitS > 0) {
          await this.setVisibility(m.ReceiptHandle, Math.min(waitS, MAX_VISIBILITY_S));
          continue;
        }
      }
      const attempts = Number(m.Attributes?.ApproximateReceiveCount ?? '1');
      this.held.set(m.MessageId, {
        receiptHandle: m.ReceiptHandle,
        workerId: opts.workerId,
        body,
        attempts,
      });
      jobs.push({
        id: m.MessageId,
        type: body.type,
        payload: body.payload as P,
        attempts,
        maxAttempts: body.maxAttempts,
        lockedUntil: new Date(Date.now() + leaseS * 1000),
      });
    }
    // Highest priority first within the batch (SQS itself has no priority).
    return jobs.sort(
      (a, b) =>
        (this.held.get(b.id)?.body.priority ?? 0) - (this.held.get(a.id)?.body.priority ?? 0),
    );
  }

  private mine(jobId: string, workerId: string): Held | null {
    const h = this.held.get(jobId);
    return h && h.workerId === workerId ? h : null;
  }

  async complete(jobId: string, workerId: string): Promise<boolean> {
    const h = this.mine(jobId, workerId);
    if (!h) return false;
    await this.client.send(
      new DeleteMessageCommand({ QueueUrl: this.opts.queueUrl, ReceiptHandle: h.receiptHandle }),
    );
    this.held.delete(jobId);
    return true;
  }

  async fail(
    jobId: string,
    workerId: string,
    error: unknown,
    opts: { retryable?: boolean } = {},
  ): Promise<FailOutcome | 'LEASE_LOST'> {
    const h = this.mine(jobId, workerId);
    if (!h) return 'LEASE_LOST';
    this.held.delete(jobId);
    const retryable = opts.retryable ?? !(error instanceof PermanentJobError);
    if (!retryable || h.attempts >= h.body.maxAttempts) {
      await this.deadLetter(h.receiptHandle, JSON.stringify(h.body), errorText(error));
      return 'DEAD';
    }
    await this.setVisibility(
      h.receiptHandle,
      Math.min(MAX_VISIBILITY_S, Math.ceil(backoffMs(h.attempts) / 1000)),
    );
    return 'RETRY';
  }

  async extendLease(jobId: string, workerId: string, leaseMs: number): Promise<boolean> {
    const h = this.mine(jobId, workerId);
    if (!h) return false;
    await this.setVisibility(
      h.receiptHandle,
      Math.min(MAX_VISIBILITY_S, Math.ceil(leaseMs / 1000)),
    );
    return true;
  }

  /** SQS cannot delete a message it has not received; job handlers re-check state instead. */
  async cancel(): Promise<boolean> {
    return false;
  }

  private async setVisibility(receiptHandle: string, seconds: number): Promise<void> {
    await this.client.send(
      new ChangeMessageVisibilityCommand({
        QueueUrl: this.opts.queueUrl,
        ReceiptHandle: receiptHandle,
        VisibilityTimeout: seconds,
      }),
    );
  }

  private async deadLetter(receiptHandle: string, body: string, reason: string): Promise<void> {
    if (this.opts.dlqUrl) {
      await this.client.send(
        new SendMessageCommand({
          QueueUrl: this.opts.dlqUrl,
          MessageBody: body,
          MessageAttributes: { error: { DataType: 'String', StringValue: reason.slice(0, 1000) } },
          ...(this.opts.dlqUrl.endsWith('.fifo')
            ? { MessageGroupId: 'dead', MessageDeduplicationId: receiptHandle.slice(0, 128) }
            : {}),
        }),
      );
      await this.client.send(
        new DeleteMessageCommand({ QueueUrl: this.opts.queueUrl, ReceiptHandle: receiptHandle }),
      );
    } else {
      // No explicit DLQ: let the redrive policy (maxReceiveCount) move it after the next receive.
      await this.setVisibility(receiptHandle, 0);
    }
  }
}
