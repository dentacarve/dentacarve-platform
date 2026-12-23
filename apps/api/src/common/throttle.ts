/**
 * Request rate limits (security review 2026-12). Every @Public() route gets a
 * default per-IP budget; sensitive routes declare a tighter one with
 * @RateLimit(). Counters are in-memory fixed windows (no DB write per request —
 * Neon cost rule), so on serverless they are per instance: the Cloudflare
 * gateway enforces the global per-IP limit and the OTP flow keeps its
 * DB-backed limits/lockouts (RateLimiterService). This guard is the
 * defence-in-depth layer that also works when the gateway is bypassed.
 */
import {
  type CanActivate,
  type ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { APP_CONFIG, type AppConfig } from '../config/config.module';
import { AppError } from './app-error';
import { type AuthedRequest, IS_PUBLIC } from './auth.decorators';

export interface RateLimitRule {
  limit: number;
  windowSeconds: number;
  /** ip (default) or user (falls back to ip when unauthenticated). */
  by?: 'ip' | 'user';
  /** Bucket name; defaults to the route. */
  bucket?: string;
}

export const RATE_LIMIT = 'dd:rateLimit';
export const RateLimit = (rule: RateLimitRule) => SetMetadata(RATE_LIMIT, rule);

/** Applied to @Public() routes without their own @RateLimit. */
export const DEFAULT_PUBLIC_LIMIT: RateLimitRule = { limit: 300, windowSeconds: 60 };

const MAX_KEYS = 50_000;

@Injectable()
export class ThrottleGuard implements CanActivate {
  private readonly hits = new Map<string, { n: number; reset: number }>();

  constructor(
    private readonly reflector: Reflector,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  canActivate(ctx: ExecutionContext): boolean {
    const targets = [ctx.getHandler(), ctx.getClass()];
    let rule = this.reflector.getAllAndOverride<RateLimitRule | undefined>(RATE_LIMIT, targets);
    if (!rule) {
      const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets);
      if (!isPublic) return true;
      rule = DEFAULT_PUBLIC_LIMIT;
    }
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const limit = Math.max(1, Math.round(rule.limit * this.config.RATE_LIMIT_MULTIPLIER));
    const who =
      rule.by === 'user' && req.auth?.userId ? `u:${req.auth.userId}` : `ip:${req.ip ?? 'unknown'}`;
    const bucket = rule.bucket ?? `${ctx.getClass().name}.${ctx.getHandler().name}`;
    const key = `${bucket}|${who}`;
    const now = Date.now();
    let slot = this.hits.get(key);
    if (!slot || slot.reset <= now) {
      if (this.hits.size >= MAX_KEYS) this.prune(now);
      slot = { n: 0, reset: now + rule.windowSeconds * 1000 };
      this.hits.set(key, slot);
    }
    slot.n += 1;
    if (slot.n > limit) {
      const retryAfter = Math.max(1, Math.ceil((slot.reset - now) / 1000));
      throw new AppError(
        'RATE_LIMITED',
        'Too many requests — slow down and try again',
        undefined,
        retryAfter,
      );
    }
    return true;
  }

  private prune(now: number): void {
    for (const [k, v] of this.hits) if (v.reset <= now) this.hits.delete(k);
    if (this.hits.size >= MAX_KEYS) this.hits.clear();
  }
}
