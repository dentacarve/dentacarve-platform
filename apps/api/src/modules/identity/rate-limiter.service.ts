/**
 * Fixed-window counters + lockouts on the RateLimit table (ported from the earlier app
 * lib/otp.ts checkRateLimit/checkLockout/setLockout). Improvement: the
 * window check-and-increment is ONE atomic upsert, so concurrent requests
 * can't both slip under the limit (the earlier app did read-then-write).
 */
import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { PRISMA, type Db } from '../../db/prisma.module';

export interface HitResult {
  allowed: boolean;
  count: number;
  retryAfterSeconds: number;
}

@Injectable()
export class RateLimiterService {
  constructor(@Inject(PRISMA) private readonly prisma: Db) {}

  async hit(key: string, action: string, limit: number, windowSeconds: number): Promise<HitResult> {
    const rows = await this.prisma.$queryRaw<{ count: number; windowStart: Date }[]>`
      INSERT INTO "RateLimit" ("id", "key", "action", "count", "windowStart", "updatedAt")
      VALUES (${randomUUID()}, ${key}, ${action}, 1, (now() AT TIME ZONE 'UTC'), (now() AT TIME ZONE 'UTC'))
      ON CONFLICT ("key", "action") DO UPDATE SET
        "count" = CASE WHEN "RateLimit"."windowStart" < (now() AT TIME ZONE 'UTC') - (${windowSeconds}::int * interval '1 second')
                       THEN 1 ELSE "RateLimit"."count" + 1 END,
        "windowStart" = CASE WHEN "RateLimit"."windowStart" < (now() AT TIME ZONE 'UTC') - (${windowSeconds}::int * interval '1 second')
                       THEN (now() AT TIME ZONE 'UTC') ELSE "RateLimit"."windowStart" END,
        "updatedAt" = (now() AT TIME ZONE 'UTC')
      RETURNING "count", "windowStart"`;
    const row = rows[0]!;
    const resetAt = row.windowStart.getTime() + windowSeconds * 1000;
    return {
      allowed: row.count <= limit,
      count: row.count,
      retryAfterSeconds: Math.max(1, Math.ceil((resetAt - Date.now()) / 1000)),
    };
  }

  /** Seconds until the lock ends, or 0 when not locked. */
  async lockedFor(key: string, action: string): Promise<number> {
    const row = await this.prisma.rateLimit.findUnique({
      where: { key_action: { key, action } },
      select: { lockedUntil: true },
    });
    const until = row?.lockedUntil?.getTime() ?? 0;
    return until > Date.now() ? Math.ceil((until - Date.now()) / 1000) : 0;
  }

  async lock(key: string, action: string, seconds: number): Promise<void> {
    const lockedUntil = new Date(Date.now() + seconds * 1000);
    await this.prisma.rateLimit.upsert({
      where: { key_action: { key, action } },
      create: { key, action, count: 0, lockedUntil },
      update: { lockedUntil },
    });
  }

  async reset(key: string, action: string): Promise<void> {
    await this.prisma.rateLimit.deleteMany({ where: { key, action } });
  }
}
