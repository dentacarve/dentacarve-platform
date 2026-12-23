/**
 * In-house monitoring hook: buffers error events and writes ErrorEvent rows
 * in batches (protects Neon compute — no timer runs while the buffer is
 * empty, so an idle API never wakes the DB). Never throws: a monitoring
 * outage must not break requests (the earlier app lib/server-log.ts rule). On serverless
 * (Vercel) the filter awaits flushIfServerless() before responding, because
 * a fire-and-forget write is killed when the function freezes.
 */
import { redact, redactText } from '../../common/redact';
import { createHash } from 'node:crypto';
import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { logger } from '../../common/logger';
import { PRISMA, type Db } from '../../db/prisma.module';

export interface ErrorEventInput {
  source: 'API' | 'WEB' | 'MOBILE' | 'WORKER' | 'GATEWAY';
  level?: 'warn' | 'error' | 'fatal';
  error?: Error;
  message?: string;
  code?: string;
  requestId?: string;
  route?: string;
  method?: string;
  statusCode?: number;
  userId?: string;
  platform?: string;
  release?: string;
  context?: Record<string, unknown>;
}

const MAX_BUFFER = 500;

/** Stable grouping key: strip ids/numbers so "Case abc123 not found" groups together. */
export function fingerprint(source: string, message: string, stack?: string): string {
  const norm = message.replace(/[0-9a-f]{8,}|\d+/gi, '#').slice(0, 300);
  const frame =
    stack
      ?.split('\n')
      .find((l) => l.trim().startsWith('at '))
      ?.trim()
      .replace(/:\d+:\d+\)?$/, '') ?? '';
  return createHash('sha1').update(`${source}|${norm}|${frame}`).digest('hex').slice(0, 20);
}

@Injectable()
export class ErrorSink implements OnApplicationShutdown {
  private buffer: Prisma.ErrorEventCreateManyInput[] = [];
  private timer: NodeJS.Timeout | null = null;
  private flushing: Promise<void> | null = null;
  readonly maxBatch = 25;
  readonly intervalMs = 30_000;

  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  record(input: ErrorEventInput): void {
    try {
      const message = redactText(
        (input.message ?? input.error?.message ?? 'Unknown error').slice(0, 2000),
      );
      const stack = input.error?.stack?.slice(0, 8000);
      this.buffer.push({
        source: input.source,
        level: input.level ?? 'error',
        message,
        stack: stack ? redactText(stack) : null,
        fingerprint: fingerprint(input.source, message, stack),
        code: input.code ?? null,
        requestId: input.requestId ?? null,
        route: input.route ?? null,
        method: input.method ?? null,
        statusCode: input.statusCode ?? null,
        userId: input.userId ?? null,
        platform: input.platform ?? null,
        release: input.release ?? this.config.APP_VERSION,
        context: (input.context ? redact(input.context) : undefined) as
          Prisma.InputJsonValue | undefined,
      });
      if (this.buffer.length > MAX_BUFFER) this.buffer.splice(0, this.buffer.length - MAX_BUFFER);
      if (this.buffer.length >= this.maxBatch) void this.flush();
      else this.schedule();
    } catch (e) {
      logger().warn(`[monitoring] record failed: ${(e as Error).message}`, 'ErrorSink');
    }
  }

  private schedule(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, this.intervalMs);
    this.timer.unref();
  }

  async flush(): Promise<void> {
    if (this.flushing) return this.flushing;
    if (this.buffer.length === 0) return;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const batch = this.buffer.splice(0, this.buffer.length);
    this.flushing = this.prisma.errorEvent
      .createMany({ data: batch })
      .then(() => undefined)
      .catch((e: unknown) => {
        logger().warn(
          `[monitoring] flush of ${batch.length} error events failed: ${(e as Error).message}`,
          'ErrorSink',
        );
      })
      .finally(() => {
        this.flushing = null;
      });
    return this.flushing;
  }

  async flushIfServerless(): Promise<void> {
    if (this.config.isServerless) await this.flush();
  }

  pending(): number {
    return this.buffer.length;
  }

  async onApplicationShutdown(): Promise<void> {
    await this.flush();
  }
}
