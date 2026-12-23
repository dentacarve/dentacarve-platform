/**
 * OTP issue / verify (BR-31..BR-36). Edge cases ported from the earlier app
 * lib/otp.ts (send limit 5 / 15 min, lockout 30 min after 5 failed verifies,
 * lockout checked BEFORE sending, store-reviewer identifier with a fixed code
 * that never hits the gateway, "attempts remaining" in errors, "expired"
 * message). Changes vs the earlier app:
 *  - the SERVER generates the code and stores only an HMAC of it; the session
 *    is issued only after the server compares it itself (the earlier app's web provider
 *    logged in with a phone alone — lib/auth.ts:60-76 / save-name);
 *  - only the latest code per identifier+purpose is valid (older ones are
 *    consumed when a new one is sent);
 *  - the send counter is atomic; a per-IP send limit is added; resend has a
 *    cooldown (otp.limits.resendAfterSeconds);
 *  - limits/channels/reviewer come from settings (no redeploy to change).
 */
import { Inject, Injectable } from '@nestjs/common';
import {
  type IdentifierType,
  type OtpChannelType,
  type OtpPurpose,
  type OtpSendResponse,
} from '@dd/shared';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { AppError } from '../../common/app-error';
import { hmacHex, numericCode, safeEqual } from '../../common/crypto';
import { logger } from '../../common/logger';
import { currentContext, currentLocale } from '../../common/request-context';
import { PRISMA, type Db } from '../../db/prisma.module';
import { OtpChannelRegistry } from '../../infra/otp/otp-channel.registry';
import { OtpDeliveryError } from '../../infra/otp/otp-channel';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../config-centre/settings.service';
import {
  identifierKey,
  maskIdentifier,
  type ParsedIdentifier,
  parseIdentifier,
} from './identifier';
import { RateLimiterService } from './rate-limiter.service';

const SEND = 'otp_send';
const SEND_IP = 'otp_send_ip';
const VERIFY_FAIL = 'otp_verify_fail';
const LOCK = 'otp_lock';

export interface VerifiedChallenge {
  id: string;
  identifierType: IdentifierType;
  identifierValue: string;
  countryCode: string | null;
  purpose: string;
  userId: string | null;
}

@Injectable()
export class OtpService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly channels: OtpChannelRegistry,
    private readonly settings: SettingsService,
    private readonly limiter: RateLimiterService,
    private readonly audit: AuditService,
  ) {}

  private hash(challengeId: string, code: string): string {
    return hmacHex(this.config.JWT_REFRESH_SECRET, `otp:${challengeId}:${code}`);
  }

  /** Channels enabled for a country (FR-008 / C-38). */
  async channelsFor(countryCode?: string | null): Promise<OtpChannelType[]> {
    const s = await this.settings.get('otp.channels', { COUNTRY: countryCode ?? undefined });
    return s.channels;
  }

  private async isReviewer(id: ParsedIdentifier): Promise<{ code: string } | null> {
    const r = await this.settings.get('otp.reviewer');
    if (!r.enabled) return null;
    for (const raw of [r.identifier, r.phone]) {
      if (!raw) continue;
      try {
        const reviewer = parseIdentifier(raw);
        if (reviewer.type === id.type && reviewer.value === id.value) return { code: r.code };
      } catch {
        /* a mistyped setting never matches */
      }
    }
    return null;
  }

  async send(input: {
    identifier: ParsedIdentifier;
    purpose: OtpPurpose;
    userId?: string | null;
  }): Promise<OtpSendResponse & { challengeId: string }> {
    const id = input.identifier;
    const limits = await this.settings.get('otp.limits');
    const channel: OtpChannelType = id.type === 'PHONE' ? 'SMS' : 'EMAIL';
    const allowed = await this.channelsFor(id.countryCode);
    const reviewer = await this.isReviewer(id);
    // The fixed-code account sends nothing, so country rules for SMS don't apply to it.
    if (!reviewer && !allowed.includes(channel)) {
      throw new AppError(
        'UNPROCESSABLE',
        channel === 'SMS'
          ? `Phone sign-in isn't available in ${id.countryCode ?? 'your country'} yet — use your email`
          : 'Email codes are not enabled for your country — use your phone number',
        { allowedChannels: allowed },
      );
    }
    const key = identifierKey(id.type, id.value);

    if (!reviewer) {
      // the earlier app order: lockout first, then send limits.
      const locked = await this.limiter.lockedFor(key, LOCK);
      if (locked > 0)
        throw new AppError(
          'LOCKED',
          `Too many wrong codes. Try again in ${Math.ceil(locked / 60)} minutes.`,
          undefined,
          locked,
        );
      if (limits.resendAfterSeconds > 0) {
        const recent = await this.prisma.otpChallenge.findFirst({
          where: {
            identifierType: id.type,
            identifierValue: id.value,
            purpose: input.purpose,
            createdAt: { gt: new Date(Date.now() - limits.resendAfterSeconds * 1000) },
          },
          orderBy: { createdAt: 'desc' },
          select: { createdAt: true },
        });
        if (recent) {
          const wait = Math.ceil(
            (recent.createdAt.getTime() + limits.resendAfterSeconds * 1000 - Date.now()) / 1000,
          );
          throw new AppError(
            'RATE_LIMITED',
            `Please wait ${wait}s before asking for another code`,
            undefined,
            Math.max(1, wait),
          );
        }
      }
      const windowSec = limits.windowMinutes * 60;
      const perId = await this.limiter.hit(key, SEND, limits.sendsPerWindow, windowSec);
      if (!perId.allowed)
        throw new AppError(
          'RATE_LIMITED',
          `Too many codes requested. Try again in ${Math.ceil(perId.retryAfterSeconds / 60)} minutes.`,
          undefined,
          perId.retryAfterSeconds,
        );
      const ip = currentContext()?.ip;
      if (ip) {
        const perIp = await this.limiter.hit(
          `ip:${ip}`,
          SEND_IP,
          Math.max(limits.sendsPerNetwork, limits.sendsPerWindow),
          windowSec,
        );
        if (!perIp.allowed)
          throw new AppError(
            'RATE_LIMITED',
            'Too many codes requested from this network',
            undefined,
            perIp.retryAfterSeconds,
          );
      }
    }

    const expiresAt = new Date(Date.now() + limits.expiryMinutes * 60_000);
    // Only the newest code is valid: retire earlier unused ones for this identifier+purpose.
    await this.prisma.otpChallenge.updateMany({
      where: {
        identifierType: id.type,
        identifierValue: id.value,
        purpose: input.purpose,
        consumedAt: null,
      },
      data: { consumedAt: new Date() },
    });
    const code = reviewer ? reviewer.code : numericCode(limits.codeLength);
    const delivery = reviewer ? null : this.channels.forType(channel);
    if (!reviewer && !delivery)
      throw new AppError(
        'SERVICE_UNAVAILABLE',
        `${channel === 'SMS' ? 'SMS' : 'Email'} codes are temporarily unavailable`,
      );

    const challenge = await this.prisma.otpChallenge.create({
      data: {
        identifierType: id.type,
        identifierValue: id.value,
        purpose: input.purpose,
        channel,
        provider: reviewer ? 'REVIEWER' : delivery!.provider,
        codeHash: 'pending',
        userId: input.userId ?? null,
        countryCode: id.countryCode ?? null,
        maxAttempts: limits.maxFailedAttempts,
        expiresAt,
        ip: currentContext()?.ip ?? null,
      },
    });
    await this.prisma.otpChallenge.update({
      where: { id: challenge.id },
      data: { codeHash: this.hash(challenge.id, code) },
    });

    if (delivery) {
      try {
        const res = await delivery.send({
          to: id.value,
          code,
          purpose: input.purpose,
          expiresInMinutes: limits.expiryMinutes,
          challengeId: challenge.id,
          locale: await this.codeLocale(input.userId ?? null),
        });
        if (res.providerRef)
          await this.prisma.otpChallenge.update({
            where: { id: challenge.id },
            data: { providerRef: res.providerRef },
          });
      } catch (e) {
        await this.prisma.otpChallenge.update({
          where: { id: challenge.id },
          data: { consumedAt: new Date() },
        });
        logger().event(
          'warn',
          'otp delivery failed',
          { provider: delivery.provider, error: (e as Error).message },
          'Otp',
        );
        throw new AppError(
          'SERVICE_UNAVAILABLE',
          'We could not send your code. Please try again.',
          undefined,
          e instanceof OtpDeliveryError && e.retryable ? 30 : undefined,
        );
      }
    }

    await this.audit.record({
      action: 'auth.otp.sent',
      entityType: 'OtpChallenge',
      entityId: challenge.id,
      actorUserId: input.userId ?? null,
      after: {
        identifier: maskIdentifier(id.type, id.value),
        purpose: input.purpose,
        channel,
        provider: challenge.provider,
      },
    });

    const res: OtpSendResponse & { challengeId: string } = {
      challengeId: challenge.id,
      channel,
      destination: maskIdentifier(id.type, id.value),
      expiresAt: expiresAt.toISOString(),
      resendAfterSeconds: limits.resendAfterSeconds,
    };
    // Simulator auto-fill: local development only, dev channel only.
    if (this.config.NODE_ENV === 'development' && delivery?.provider === 'DEV') res.devCode = code;
    return res;
  }

  /** Re-send for an existing challenge (same identifier + purpose; new code). */
  async resend(challengeId: string, userId?: string | null) {
    const c = await this.prisma.otpChallenge.findUnique({ where: { id: challengeId } });
    if (!c || (c.userId && c.userId !== (userId ?? null)))
      throw new AppError('OTP_INVALID', 'Unknown code request — start again');
    return this.send({
      identifier: {
        type: c.identifierType,
        value: c.identifierValue,
        countryCode: c.countryCode ?? undefined,
      },
      purpose: c.purpose as OtpPurpose,
      userId: c.userId,
    });
  }

  /**
   * Verify a code. Throws OTP_INVALID (with attemptsRemaining), OTP_EXPIRED
   * or LOCKED. On success the challenge is consumed atomically (single use).
   */
  async verify(input: {
    challengeId: string;
    code: string;
    purposes: OtpPurpose[];
    userId?: string | null;
  }): Promise<VerifiedChallenge> {
    const c = await this.prisma.otpChallenge.findUnique({ where: { id: input.challengeId } });
    if (
      !c ||
      !input.purposes.includes(c.purpose as OtpPurpose) ||
      (c.userId ?? null) !== (input.userId ?? null)
    )
      throw new AppError('OTP_INVALID', 'This code is not valid — request a new one');
    const key = identifierKey(c.identifierType, c.identifierValue);
    const limits = await this.settings.get('otp.limits');

    const isReviewer = c.provider === 'REVIEWER';
    const locked = await this.limiter.lockedFor(key, LOCK);
    if (locked > 0)
      throw new AppError(
        'LOCKED',
        `Too many wrong codes. Try again in ${Math.ceil(locked / 60)} minutes.`,
        undefined,
        locked,
      );
    if (c.consumedAt)
      throw new AppError(
        'OTP_EXPIRED',
        'This code was already used or replaced — request a new one',
      );
    if (c.expiresAt <= new Date())
      throw new AppError('OTP_EXPIRED', 'OTP expired. Please request a new one.');

    if (!safeEqual(this.hash(c.id, input.code), c.codeHash)) {
      await this.prisma.otpChallenge.update({
        where: { id: c.id },
        data: { attempts: { increment: 1 } },
      });
      const fails = await this.limiter.hit(
        key,
        VERIFY_FAIL,
        Number.MAX_SAFE_INTEGER,
        limits.windowMinutes * 60,
      );
      const remaining = limits.maxFailedAttempts - fails.count;
      if (remaining <= 0) {
        await this.limiter.lock(key, LOCK, limits.lockMinutes * 60);
        await this.limiter.reset(key, VERIFY_FAIL);
        await this.prisma.otpChallenge.updateMany({
          where: {
            identifierType: c.identifierType,
            identifierValue: c.identifierValue,
            consumedAt: null,
          },
          data: { consumedAt: new Date() },
        });
        await this.audit.record({
          action: 'auth.otp.locked',
          entityType: 'OtpChallenge',
          entityId: c.id,
          after: {
            identifier: maskIdentifier(c.identifierType, c.identifierValue),
            reviewer: isReviewer,
          },
        });
        throw new AppError(
          'LOCKED',
          `Too many wrong codes. Locked for ${limits.lockMinutes} minutes.`,
          { attemptsRemaining: 0 },
          limits.lockMinutes * 60,
        );
      }
      await this.audit.record({
        action: 'auth.otp.failed',
        entityType: 'OtpChallenge',
        entityId: c.id,
        after: {
          identifier: maskIdentifier(c.identifierType, c.identifierValue),
          attemptsRemaining: remaining,
        },
      });
      throw new AppError('OTP_INVALID', `Invalid code. ${remaining} attempt(s) remaining.`, {
        attemptsRemaining: remaining,
      });
    }

    const claimed = await this.prisma.otpChallenge.updateMany({
      where: { id: c.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (claimed.count === 0)
      throw new AppError('OTP_EXPIRED', 'This code was already used — request a new one');
    await this.limiter.reset(key, VERIFY_FAIL);
    await this.audit.record({
      action: 'auth.otp.verified',
      entityType: 'OtpChallenge',
      entityId: c.id,
      actorUserId: c.userId,
      after: {
        identifier: maskIdentifier(c.identifierType, c.identifierValue),
        purpose: c.purpose,
      },
    });
    return {
      id: c.id,
      identifierType: c.identifierType,
      identifierValue: c.identifierValue,
      countryCode: c.countryCode,
      purpose: c.purpose,
      userId: c.userId,
    };
  }

  /** Code e-mail language: the account's saved language, else the request's (Accept-Language). */
  private async codeLocale(userId: string | null): Promise<string> {
    if (userId) {
      const u = await this.prisma.user
        .findUnique({ where: { id: userId }, select: { locale: true } })
        .catch(() => null);
      if (u?.locale) return u.locale;
    }
    return currentLocale();
  }
}
