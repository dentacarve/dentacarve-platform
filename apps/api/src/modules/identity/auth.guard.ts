/**
 * Global authentication gate. Every route is protected unless marked
 * @Public(). The access JWT is only a pointer: the session row and user are
 * re-checked on every request, so revoking a session or suspending a user
 * takes effect immediately (FR-011).
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { AppError } from '../../common/app-error';
import {
  type AuthedRequest,
  IS_PUBLIC,
  RELEASE_ACTOR,
  RELEASE_TOKEN_ALLOWED,
} from '../../common/auth.decorators';
import { verifyJwt } from '../../common/crypto';
import { currentContext } from '../../common/request-context';
import { PRISMA, type Db } from '../../db/prisma.module';

/** lastSeenAt is refreshed at most this often (avoid a DB write per request — Neon cost). */
const SEEN_THROTTLE_MS = 5 * 60_000;

export type BearerResult =
  | { ok: true; session: { id: string; userId: string; platform: string; locale: string } }
  | { ok: false; code: 'UNAUTHENTICATED' | 'TOKEN_EXPIRED'; message: string };

/**
 * Validate `Authorization: Bearer <access JWT>` against the live session row
 * (revoked / expired / suspended / deleted → refused). Shared by the guard
 * and by public routes that only *optionally* identify the caller
 * (analytics ingest attaches userId when a valid token is present).
 */
export async function resolveBearer(
  prisma: Db,
  config: AppConfig,
  header: string | undefined,
): Promise<BearerResult> {
  const m = /^Bearer\s+(\S+)$/i.exec(header ?? '');
  if (!m) return { ok: false, code: 'UNAUTHENTICATED', message: 'Sign in required' };
  const v = verifyJwt(m[1]!, config.jwtAccessKeys);
  if (!v.ok) {
    if (v.reason === 'EXPIRED')
      return { ok: false, code: 'TOKEN_EXPIRED', message: 'Access token expired' };
    return { ok: false, code: 'UNAUTHENTICATED', message: 'Invalid access token' };
  }
  const session = await prisma.session.findUnique({
    where: { id: v.payload.sid },
    select: {
      id: true,
      userId: true,
      platform: true,
      revokedAt: true,
      expiresAt: true,
      lastSeenAt: true,
      user: { select: { status: true, deletedAt: true, locale: true } },
    },
  });
  if (
    !session ||
    session.userId !== v.payload.sub ||
    session.revokedAt ||
    session.expiresAt <= new Date() ||
    session.user.deletedAt ||
    session.user.status !== 'ACTIVE'
  ) {
    return {
      ok: false,
      code: 'UNAUTHENTICATED',
      message: 'Session is no longer valid — sign in again',
    };
  }
  if (Date.now() - session.lastSeenAt.getTime() > SEEN_THROTTLE_MS) {
    await prisma.session
      .update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
      .catch(() => undefined);
  }
  return {
    ok: true,
    session: {
      id: session.id,
      userId: session.userId,
      platform: session.platform,
      locale: session.user.locale,
    },
  };
}

/** Constant-time check of the release pipeline's token (hashed first: lengths never leak). */
export function isReleaseToken(expected: string | undefined, header: string | undefined): boolean {
  const m = /^Bearer\s+(\S+)$/i.exec(header ?? '');
  if (!expected || !m) return false;
  const h = (v: string) => createHash('sha256').update(v).digest();
  return timingSafeEqual(h(m[1]!), h(expected));
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const allowsRelease = this.reflector.getAllAndOverride<boolean>(RELEASE_TOKEN_ALLOWED, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (allowsRelease && isReleaseToken(this.config.RELEASE_TOKEN, req.header('authorization'))) {
      req.auth = { userId: RELEASE_ACTOR, sessionId: RELEASE_ACTOR, platform: 'ci' };
      req.viaReleaseToken = true;
      return true;
    }
    const r = await resolveBearer(this.prisma, this.config, req.header('authorization'));
    if (!r.ok) throw new AppError(r.code, r.message);
    const session = r.session;
    req.auth = { userId: session.userId, sessionId: session.id, platform: session.platform };
    const store = currentContext();
    if (store) {
      store.userId = session.userId;
      store.userLocale = session.locale;
    }
    return true;
  }
}
