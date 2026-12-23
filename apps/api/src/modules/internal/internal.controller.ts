/**
 * Machine endpoints (no user session): the hourly cron (Vercel cron sends
 * `Authorization: Bearer CRON_SECRET`, the earlier app pattern) and the exact-time job
 * trigger (QStash callback with Upstash-Signature, or the cron secret).
 * Without CRON_SECRET outside production, only loopback callers are allowed.
 */
import { RateLimit } from '../../common/throttle';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import {
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Post,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request } from 'express';
import { AppError } from '../../common/app-error';
import { Public } from '../../common/auth.decorators';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { JobRunner } from '../../infra/jobs/job-runner';
import { CronService } from './cron.service';

function safeEq(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const b64url = (b: Buffer) => b.toString('base64url');

/** Verify an Upstash-Signature JWT (HS256) against current/next signing keys. Exported for tests. */
export function verifyQStashSignature(
  token: string,
  rawBody: string,
  keys: string[],
  now = Date.now(),
): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [h, p, sig] = parts as [string, string, string];
  const ok = keys.some((k) =>
    safeEq(b64url(createHmac('sha256', k).update(`${h}.${p}`).digest()), sig),
  );
  if (!ok) return false;
  try {
    const claims = JSON.parse(Buffer.from(p, 'base64url').toString('utf8')) as {
      iss?: string;
      exp?: number;
      nbf?: number;
      body?: string;
    };
    const t = Math.floor(now / 1000);
    if (claims.iss !== 'Upstash') return false;
    if (claims.exp && t > claims.exp + 60) return false;
    if (claims.nbf && t < claims.nbf - 60) return false;
    const bodyHash = b64url(createHash('sha256').update(rawBody).digest());
    return claims.body === undefined || claims.body.replace(/=+$/, '') === bodyHash;
  } catch {
    return false;
  }
}

@ApiExcludeController()
@Public()
@RateLimit({ limit: 30, windowSeconds: 60 })
@Controller('internal')
export class InternalController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly cron: CronService,
    private readonly runner: JobRunner,
  ) {}

  private authorise(req: Request, rawBody?: string): void {
    const auth = req.header('authorization') ?? '';
    const secret = this.config.CRON_SECRET;
    if (secret && safeEq(auth, `Bearer ${secret}`)) return;
    const sig = req.header('upstash-signature');
    const keys = [
      this.config.QSTASH_CURRENT_SIGNING_KEY,
      this.config.QSTASH_NEXT_SIGNING_KEY,
    ].filter((k): k is string => Boolean(k));
    if (sig && keys.length && verifyQStashSignature(sig, rawBody ?? '', keys)) return;
    if (!secret && !this.config.isProduction) {
      const ip = (req.ip ?? '').replace(/^::ffff:/, '');
      if (ip === '127.0.0.1' || ip === '::1') return;
    }
    throw new AppError('UNAUTHENTICATED', 'Not authorised');
  }

  /** Vercel cron (GET) — hourly at :30. */
  @Get('cron/hourly')
  async hourlyGet(@Req() req: Request) {
    this.authorise(req);
    return this.cron.runHourly();
  }

  @Post('cron/hourly')
  @HttpCode(200)
  async hourly(@Req() req: RawBodyRequest<Request>) {
    this.authorise(req, req.rawBody?.toString('utf8'));
    return this.cron.runHourly();
  }

  /** Exact-time trigger (QStash callback): drain due jobs. */
  @Post('jobs/trigger')
  @HttpCode(200)
  async trigger(@Req() req: RawBodyRequest<Request>, @Headers('content-type') _ct?: string) {
    this.authorise(req, req.rawBody?.toString('utf8'));
    const body = (req.body ?? {}) as { types?: string[] | null };
    const types = Array.isArray(body.types)
      ? body.types.filter((t) => typeof t === 'string')
      : undefined;
    return this.runner.runOnce({ budgetMs: 50_000, types: types?.length ? types : undefined });
  }
}
