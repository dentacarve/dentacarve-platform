/**
 * Sessions: short-lived access JWT (session.rules.accessTokenMinutes, default
 * 15 min) + opaque rotating refresh token stored only as a SHA-256 hash.
 * Each refresh consumes the token and issues a new one in the same session
 * ("family"). Presenting an already-used or revoked refresh token is treated
 * as theft: the whole session is revoked (FR-011, OWASP refresh rotation).
 */
import { Inject, Injectable } from '@nestjs/common';
import { type DeviceInfo, type TokenPair } from '@dd/shared';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { AppError } from '../../common/app-error';
import { randomToken, sha256Hex, signJwt } from '../../common/crypto';
import { currentContext } from '../../common/request-context';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../config-centre/settings.service';
import { AccessService } from '../orgs/access.service';

const REFRESH_PREFIX = 'rt_';

@Injectable()
export class TokenService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly settings: SettingsService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  private async lifetimes(userId: string) {
    const rules = await this.settings.get('session.rules');
    const isStaff = (await this.access.platformPermissions(userId)).size > 0;
    return {
      accessSeconds: rules.accessTokenMinutes * 60,
      refreshMs: isStaff
        ? rules.staffRefreshHours * 3_600_000
        : rules.customerRefreshDays * 86_400_000,
    };
  }

  private accessToken(userId: string, sessionId: string, ttl: number) {
    return signJwt(
      { sub: userId, sid: sessionId, typ: 'access' },
      this.config.JWT_ACCESS_SECRET,
      ttl,
      this.config.JWT_ACCESS_KID,
    );
  }

  /** Called ONLY after the server has verified an OTP itself (BR-36). */
  async createSession(userId: string, device?: DeviceInfo): Promise<TokenPair> {
    const ctx = currentContext();
    const life = await this.lifetimes(userId);
    const expiresAt = new Date(Date.now() + life.refreshMs);
    const session = await this.prisma.session.create({
      data: {
        userId,
        platform: device?.platform ?? 'web',
        deviceId: device?.deviceId ?? null,
        deviceName: device?.name ?? null,
        appVersion: device?.appVersion ?? null,
        ip: ctx?.ip ?? null,
        userAgent: ctx?.userAgent ?? null,
        expiresAt,
      },
    });
    const raw = `${REFRESH_PREFIX}${randomToken(32)}`;
    await this.prisma.refreshToken.create({
      data: { sessionId: session.id, tokenHash: sha256Hex(raw), expiresAt },
    });
    const access = this.accessToken(userId, session.id, life.accessSeconds);
    return {
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt.toISOString(),
      refreshToken: raw,
      refreshTokenExpiresAt: expiresAt.toISOString(),
      sessionId: session.id,
    };
  }

  async refresh(raw: string): Promise<TokenPair> {
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256Hex(raw) },
      include: { session: { include: { user: { select: { status: true, deletedAt: true } } } } },
    });
    if (!row) throw new AppError('UNAUTHENTICATED', 'Invalid refresh token');
    const s = row.session;

    if (row.usedAt || row.revokedAt) {
      // Reuse of a rotated token => assume theft, kill the family.
      await this.revokeSession(s.id, 'REFRESH_REUSE');
      await this.audit.record({
        action: 'auth.refresh.reuse_detected',
        entityType: 'Session',
        entityId: s.id,
        actorUserId: s.userId,
        after: { refreshTokenId: row.id },
      });
      throw new AppError('UNAUTHENTICATED', 'Session ended for your security — sign in again');
    }
    if (s.revokedAt || s.expiresAt <= new Date() || row.expiresAt <= new Date())
      throw new AppError('UNAUTHENTICATED', 'Session expired — sign in again');
    if (s.user.deletedAt || s.user.status !== 'ACTIVE')
      throw new AppError('UNAUTHENTICATED', 'Account is not active');

    // Atomic claim: two concurrent refreshes with the same token -> only one wins.
    const claimed = await this.prisma.refreshToken.updateMany({
      where: { id: row.id, usedAt: null, revokedAt: null },
      data: { usedAt: new Date() },
    });
    if (claimed.count === 0) {
      await this.revokeSession(s.id, 'REFRESH_REUSE');
      throw new AppError('UNAUTHENTICATED', 'Session ended for your security — sign in again');
    }
    const life = await this.lifetimes(s.userId);
    const expiresAt = new Date(Date.now() + life.refreshMs);
    const next = `${REFRESH_PREFIX}${randomToken(32)}`;
    const created = await this.prisma.refreshToken.create({
      data: { sessionId: s.id, tokenHash: sha256Hex(next), expiresAt },
    });
    await this.prisma.refreshToken.update({
      where: { id: row.id },
      data: { replacedById: created.id },
    });
    await this.prisma.session.update({
      where: { id: s.id },
      data: { expiresAt, lastSeenAt: new Date(), ip: currentContext()?.ip ?? s.ip },
    });
    const access = this.accessToken(s.userId, s.id, life.accessSeconds);
    await this.audit.record({
      action: 'auth.refresh',
      entityType: 'Session',
      entityId: s.id,
      actorUserId: s.userId,
    });
    return {
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt.toISOString(),
      refreshToken: next,
      refreshTokenExpiresAt: expiresAt.toISOString(),
      sessionId: s.id,
    };
  }

  async revokeSession(sessionId: string, reason: string): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.session.updateMany({
        where: { id: sessionId, revokedAt: null },
        data: { revokedAt: now, revokedReason: reason },
      }),
      this.prisma.refreshToken.updateMany({
        where: { sessionId, revokedAt: null },
        data: { revokedAt: now },
      }),
      // A signed-out device must stop receiving this user's pushes (the earlier app devices DELETE rule).
      this.prisma.pushDevice.deleteMany({ where: { sessionId } }),
    ]);
  }

  async revokeAll(userId: string, reason: string): Promise<number> {
    const sessions = await this.prisma.session.findMany({
      where: { userId, revokedAt: null },
      select: { id: true },
    });
    for (const s of sessions) await this.revokeSession(s.id, reason);
    return sessions.length;
  }
}
