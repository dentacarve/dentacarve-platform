/**
 * Accounts: OTP login (find-or-create on first verify), profile, and the
 * second-identifier link/change flow (BR-32..BR-35):
 *  - one verified phone + one verified email per account (DB partial unique);
 *  - a verified identifier belongs to exactly one account -> IDENTIFIER_TAKEN;
 *  - adding/changing needs an OTP to the NEW identifier AND to the CURRENT one.
 */
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  type AddIdentifierRequest,
  type AddIdentifierResponse,
  type AuthChannelsResponse,
  type DeviceInfo,
  type IdentifierType,
  type Me,
  type OtpSendRequest,
  type OtpVerifyRequest,
  type OtpVerifyResponse,
  type UpdateMeRequest,
  type VerifyIdentifierRequest,
  DEFAULT_APP_LOCALE,
  matchAppLocale,
} from '@dd/shared';
import { AppError } from '../../common/app-error';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AnalyticsService } from '../analytics/analytics.service';
import { AuditService } from '../audit/audit.service';
import { maskIdentifier, parseIdentifier } from './identifier';
import { OtpService } from './otp.service';
import { TokenService } from './token.service';

function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
}

@Injectable()
export class IdentityService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly otp: OtpService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    private readonly analytics: AnalyticsService,
  ) {}

  async channels(countryCode?: string): Promise<AuthChannelsResponse> {
    const channels = await this.otp.channelsFor(countryCode);
    const identifierTypes: IdentifierType[] = [];
    if (channels.includes('SMS')) identifierTypes.push('PHONE');
    if (channels.includes('EMAIL')) identifierTypes.push('EMAIL');
    return { countryCode: countryCode ?? null, channels, identifierTypes };
  }

  async sendLoginOtp(req: OtpSendRequest) {
    if (req.purpose !== 'LOGIN')
      throw new AppError(
        'BAD_REQUEST',
        'Only LOGIN codes can be requested here; use the account endpoints for others',
      );
    const id = parseIdentifier(req.identifier, req.type, req.countryCode);
    return this.otp.send({ identifier: id, purpose: 'LOGIN' });
  }

  /** The ONLY way to obtain a session: the server verifies the OTP itself first. */
  async verifyLogin(
    challengeId: string,
    code: string,
    device?: DeviceInfo,
    analytics?: OtpVerifyRequest['analytics'],
  ): Promise<OtpVerifyResponse> {
    const c = await this.otp.verify({ challengeId, code, purposes: ['LOGIN'] });
    let isNewUser = false;
    let userId = await this.findVerifiedOwner(c.identifierType, c.identifierValue);
    if (!userId) {
      try {
        const user = await this.prisma.user.create({
          data: {
            countryCode: c.countryCode,
            identifiers: {
              create: {
                type: c.identifierType,
                value: c.identifierValue,
                verifiedAt: new Date(),
                isPrimary: true,
              },
            },
          },
        });
        userId = user.id;
        isNewUser = true;
        await this.audit.record({
          action: 'user.created',
          entityType: 'User',
          entityId: user.id,
          actorUserId: user.id,
          after: {
            identifier: maskIdentifier(c.identifierType, c.identifierValue),
            via: 'OTP_LOGIN',
          },
        });
      } catch (e) {
        // Concurrent first logins: the partial unique index lets exactly one win.
        if (!isUniqueViolation(e)) throw e;
        userId = await this.findVerifiedOwner(c.identifierType, c.identifierValue);
        if (!userId) throw e;
      }
    }
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.deletedAt || user.status !== 'ACTIVE')
      throw new AppError('FORBIDDEN', 'This account is not active — contact support');

    await this.acceptInvitations(userId, c.identifierType, c.identifierValue);
    const pair = await this.tokens.createSession(userId, device);
    await this.audit.record({
      action: 'auth.login',
      entityType: 'Session',
      entityId: pair.sessionId,
      actorUserId: userId,
      after: { isNewUser, platform: device?.platform ?? 'web', identifierType: c.identifierType },
    });
    // Event layer: server-side auth conversions + sign-up attribution (never fails the sign-in).
    const platform = device?.platform ?? 'web';
    await this.analytics.emit(
      'login_success',
      {
        identifier_type: c.identifierType,
        is_new_user: isNewUser,
        ...(platform === 'web' || platform === 'ios' || platform === 'android' ? { platform } : {}),
      },
      { userId, key: pair.sessionId },
    );
    if (isNewUser)
      await this.analytics.onSignup({
        userId,
        platform,
        identifierType: c.identifierType,
        countryCode: c.countryCode,
        analytics,
      });
    return { ...pair, isNewUser };
  }

  private async findVerifiedOwner(type: IdentifierType, value: string): Promise<string | null> {
    const row = await this.prisma.userIdentifier.findFirst({
      where: { type, value, verifiedAt: { not: null } },
      select: { userId: true },
    });
    return row?.userId ?? null;
  }

  /** Pending invitations to this identifier become memberships on first login (FR-016). */
  async acceptInvitations(userId: string, type: IdentifierType, value: string): Promise<void> {
    const invites = await this.prisma.invitation.findMany({
      where: {
        identifierType: type,
        identifierValue: value,
        acceptedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    for (const inv of invites) {
      await this.prisma.membership.upsert({
        where: { userId_organizationId: { userId, organizationId: inv.organizationId } },
        create: {
          userId,
          organizationId: inv.organizationId,
          roleId: inv.roleId,
          status: 'ACTIVE',
          invitedById: inv.invitedById,
          invitedAt: inv.createdAt,
          joinedAt: new Date(),
        },
        update: { status: 'ACTIVE', roleId: inv.roleId, joinedAt: new Date() },
      });
      await this.prisma.invitation.update({
        where: { id: inv.id },
        data: { acceptedAt: new Date() },
      });
      await this.audit.record({
        action: 'org.invitation.accepted',
        entityType: 'Invitation',
        entityId: inv.id,
        actorUserId: userId,
        onBehalfOfOrgId: inv.organizationId,
      });
    }
  }

  async me(userId: string): Promise<Me> {
    const u = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        identifiers: { where: { verifiedAt: { not: null } }, orderBy: { createdAt: 'asc' } },
        memberships: {
          where: { status: 'ACTIVE', organization: { deletedAt: null } },
          include: {
            organization: { select: { id: true, displayName: true, isInternal: true } },
            role: {
              include: { permissions: { include: { permission: { select: { code: true } } } } },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
        policyAcceptances: { select: { policyDocumentId: true } },
      },
    });
    const accepted = new Set(u.policyAcceptances.map((a) => a.policyDocumentId));
    const policies = await this.prisma.policyDocument.findMany({
      where: { publishedAt: { not: null }, code: { in: ['TOS', 'PRIVACY'] } },
      orderBy: [{ code: 'asc' }, { version: 'desc' }],
    });
    const latest = new Map<string, (typeof policies)[number]>();
    for (const p of policies) if (!latest.has(p.code)) latest.set(p.code, p);
    return {
      id: u.id,
      name: u.name,
      countryCode: u.countryCode,
      timeZone: u.timeZone,
      locale: u.locale,
      preferredCurrency: u.preferredCurrency,
      identifiers: u.identifiers.map((i) => ({
        id: i.id,
        type: i.type,
        value: i.value, // the caller's own identifiers are shown in full
        verified: Boolean(i.verifiedAt),
        isPrimary: i.isPrimary,
      })),
      memberships: u.memberships.map((m) => ({
        organizationId: m.organizationId,
        organizationName: m.organization.displayName,
        roleCode: m.role.code,
        permissions: m.role.permissions.map((p) => p.permission.code).sort(),
      })),
      pendingPolicyAcceptances: [...latest.values()]
        .filter((p) => !accepted.has(p.id))
        .map((p) => ({ code: p.code, version: p.version })),
    };
  }

  async updateMe(userId: string, body: UpdateMeRequest): Promise<Me> {
    const before = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        name: true,
        countryCode: true,
        timeZone: true,
        locale: true,
        preferredCurrency: true,
      },
    });
    if (body.timeZone) {
      try {
        new Intl.DateTimeFormat('en', { timeZone: body.timeZone });
      } catch {
        throw new AppError('VALIDATION_FAILED', 'Unknown time zone', [
          { path: 'timeZone', message: 'Unknown time zone' },
        ]);
      }
    }
    // Store the base language we support ("fr-CA" → "fr"); anything else → English.
    const data =
      body.locale === undefined
        ? body
        : { ...body, locale: matchAppLocale(body.locale) ?? DEFAULT_APP_LOCALE };
    const after = await this.prisma.user.update({
      where: { id: userId },
      data,
      select: {
        name: true,
        countryCode: true,
        timeZone: true,
        locale: true,
        preferredCurrency: true,
      },
    });
    await this.audit.record({
      action: 'user.profile.updated',
      entityType: 'User',
      entityId: userId,
      before,
      after,
    });
    return this.me(userId);
  }

  async startAddIdentifier(
    userId: string,
    req: AddIdentifierRequest,
  ): Promise<AddIdentifierResponse> {
    const next = parseIdentifier(req.identifier, req.type, req.countryCode);
    const mine = await this.prisma.userIdentifier.findMany({
      where: { userId, verifiedAt: { not: null } },
    });
    if (mine.some((i) => i.type === next.type && i.value === next.value))
      throw new AppError('CONFLICT', 'This is already on your account');
    const owner = await this.findVerifiedOwner(next.type, next.value);
    if (owner && owner !== userId)
      throw new AppError(
        'IDENTIFIER_TAKEN',
        `This ${next.type === 'PHONE' ? 'phone number' : 'email'} belongs to another account. Contact support to merge accounts.`,
      );
    const sameType = mine.find((i) => i.type === next.type);
    // Re-confirm the identifier being replaced, else the primary/other one.
    const current = sameType ?? mine.find((i) => i.isPrimary) ?? mine[0];
    if (!current)
      throw new AppError('PRECONDITION_FAILED', 'Your account has no verified identifier');
    const purpose = sameType ? 'CHANGE_IDENTIFIER' : 'ADD_IDENTIFIER';
    const newChallenge = await this.otp.send({ identifier: next, purpose, userId });
    const currentChallenge = await this.otp.send({
      identifier: parseIdentifier(current.value, current.type),
      purpose,
      userId,
    });
    return { newChallenge, currentChallenge, replacesExisting: Boolean(sameType) };
  }

  async finishAddIdentifier(userId: string, req: VerifyIdentifierRequest): Promise<Me> {
    const purposes = ['ADD_IDENTIFIER', 'CHANGE_IDENTIFIER'] as const;
    const pending = await this.prisma.otpChallenge.findMany({
      where: { id: { in: [req.newChallengeId, req.currentChallengeId] }, userId },
    });
    const n = pending.find((p) => p.id === req.newChallengeId);
    const cur = pending.find((p) => p.id === req.currentChallengeId);
    if (!n || !cur || n.id === cur.id)
      throw new AppError('OTP_INVALID', 'Codes do not match this request — start again');
    const curOwned = await this.prisma.userIdentifier.findFirst({
      where: {
        userId,
        type: cur.identifierType,
        value: cur.identifierValue,
        verifiedAt: { not: null },
      },
    });
    if (!curOwned)
      throw new AppError(
        'OTP_INVALID',
        'The second code must go to an identifier already on your account',
      );

    const verifiedNew = await this.otp.verify({
      challengeId: n.id,
      code: req.newCode,
      purposes: [...purposes],
      userId,
    });
    await this.otp.verify({
      challengeId: cur.id,
      code: req.currentCode,
      purposes: [...purposes],
      userId,
    });

    const type = verifiedNew.identifierType;
    const value = verifiedNew.identifierValue;
    const existing = await this.prisma.userIdentifier.findFirst({
      where: { userId, type, verifiedAt: { not: null } },
    });
    try {
      await this.prisma.$transaction(async (tx) => {
        if (existing) await tx.userIdentifier.delete({ where: { id: existing.id } });
        // Drop stale unverified rows of this value for this user (they never block anyone).
        await tx.userIdentifier.deleteMany({ where: { userId, type, value, verifiedAt: null } });
        await tx.userIdentifier.create({
          data: {
            userId,
            type,
            value,
            verifiedAt: new Date(),
            isPrimary: existing?.isPrimary ?? false,
          },
        });
        await this.audit.record(
          {
            action: existing ? 'user.identifier.changed' : 'user.identifier.added',
            entityType: 'User',
            entityId: userId,
            actorUserId: userId,
            before: existing ? { [type]: maskIdentifier(type, existing.value) } : null,
            after: { [type]: maskIdentifier(type, value) },
          },
          tx,
        );
      });
    } catch (e) {
      if (isUniqueViolation(e))
        throw new AppError(
          'IDENTIFIER_TAKEN',
          'This identifier was just verified on another account',
        );
      throw e;
    }
    await this.acceptInvitations(userId, type, value);
    return this.me(userId);
  }
}
