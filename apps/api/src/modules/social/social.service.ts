/**
 * Social media accounts: keys and sign-in per platform (encrypted, never sent
 * back), one post to several platforms now or later, comments and numbers.
 * A target is claimed before anything is sent, and an unclear outcome is never
 * retried on its own, so a post cannot go out twice.
 */
import { randomUUID } from 'node:crypto';
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { SocialAccount, SocialPost, SocialPostTarget } from '@prisma/client';
import {
  type CreateSocialPostRequestSchema,
  SOCIAL_INFO,
  SOCIAL_MAX_IMAGE_BYTES,
  SOCIAL_PLATFORMS,
  type SocialAccountDto,
  type SocialCommentDto,
  type SocialKeysRequest,
  type SocialPlatform,
  type SocialPostDto,
  type SocialReplyRequest,
  type SocialTargetDto,
  type SocialUploadRequest,
  type SocialUploadResponse,
  socialIssue,
  usesLoginConfig,
  usesMetaApp,
} from '@dd/shared';
import type { z } from 'zod';
import { AppError } from '../../common/app-error';
import { logger } from '../../common/logger';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PRISMA, type Db } from '../../db/prisma.module';
import { FieldCryptoService } from '../../infra/crypto/field-crypto';
import { JOB_QUEUE, type JobQueue } from '../../infra/jobs/job-queue';
import { JobRunner } from '../../infra/jobs/job-runner';
import { pkcePair } from '../../infra/scanners/oauth2';
import { SCHEDULER, type Scheduler } from '../../infra/scheduler/scheduler';
import { STORAGE, type Storage } from '../../infra/storage/storage';
import { AuditService } from '../audit/audit.service';
import { CronService } from '../internal/cron.service';
import { CONNECTORS, type Media, type Profile, type Session, type Tokens } from './connectors';
import { SocialError } from './http';

export const SOCIAL_JOB = 'social.publish';
const SECRET_FIELD = 'SocialAccount.clientSecret';
const TOKEN_FIELD = 'SocialAccount.tokens';
const STATE_FIELD = 'social.state';
const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
};
const RECHECK_MS = 30_000;
const MAX_CHECKS = 40;
const STUCK_MS = 15 * 60_000;
const DAY = 86_400_000;
const UNCLEAR = 'It may still have gone out: look at the page before trying again.';

type PostRow = SocialPost & { targets: SocialPostTarget[] };
interface State {
  platform: SocialPlatform;
  userId: string;
  verifier: string;
  from: 'web' | 'app';
  exp: number;
}

@Injectable()
export class SocialService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(STORAGE) private readonly storage: Storage,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @Inject(SCHEDULER) private readonly scheduler: Scheduler,
    private readonly runner: JobRunner,
    private readonly cron: CronService,
    private readonly crypto: FieldCryptoService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.runner.register<{ postId: string }>(SOCIAL_JOB, (p) => this.publish(p.postId));
    this.cron.register('social.upkeep', () => this.upkeep());
  }

  // ── accounts ───────────────────────────────────────────────────────

  callbackUrl(): string {
    return `${(this.config.PUBLIC_API_URL ?? `http://localhost:${this.config.PORT}`).replace(/\/+$/, '')}/v1/social/callback`;
  }

  /** Instagram also needs the ID of its login configuration. */
  private complete(platform: SocialPlatform, a: SocialAccount | null): boolean {
    return !!a && (!usesLoginConfig(platform) || !!a.configId);
  }

  private accountDto(platform: SocialPlatform, a: SocialAccount | null): SocialAccountDto {
    return {
      platform,
      status: a?.tokens
        ? a.needsReconnect
          ? 'RECONNECT'
          : 'CONNECTED'
        : this.complete(platform, a)
          ? 'READY'
          : 'NOT_SET_UP',
      clientId: a?.clientId ?? null,
      configId: a?.configId ?? null,
      name: a?.name ?? null,
      handle: a?.handle ?? null,
      profileUrl: a?.profileUrl ?? null,
      followers: a?.followers ?? null,
      statsAt: a?.statsAt?.toISOString() ?? null,
      // Short-lived sign-ins that renew themselves are not worth showing.
      expiresAt:
        a?.tokenExpiresAt && a.tokenExpiresAt.getTime() - Date.now() > DAY
          ? a.tokenExpiresAt.toISOString()
          : null,
      connectedAt: a?.connectedAt?.toISOString() ?? null,
      lastError: a?.lastError ?? null,
      callbackUrl: this.callbackUrl(),
    };
  }

  async accounts(): Promise<SocialAccountDto[]> {
    const rows = await this.prisma.socialAccount.findMany();
    return SOCIAL_PLATFORMS.map((p) =>
      this.accountDto(p, rows.find((r) => r.platform === p) ?? null),
    );
  }

  private async one(platform: SocialPlatform): Promise<SocialAccount> {
    const a = await this.prisma.socialAccount.findUnique({ where: { platform } });
    if (!a)
      throw new AppError('PRECONDITION_FAILED', `Add the ${SOCIAL_INFO[platform].name} keys first`);
    return a;
  }

  /** New keys end the old sign-in: tokens only work with the app that made them. */
  async saveKeys(
    actorId: string,
    platform: SocialPlatform,
    body: SocialKeysRequest,
  ): Promise<SocialAccountDto> {
    const needsConfig = usesLoginConfig(platform);
    if (needsConfig && !body.configId)
      throw new AppError('VALIDATION_FAILED', 'Add the configuration ID');
    const keys = {
      clientId: body.clientId,
      clientSecret: body.clientSecret
        ? this.crypto.encrypt(body.clientSecret, SECRET_FIELD)
        : await this.savedSecret(platform, body.clientId),
      configId: needsConfig ? body.configId! : null,
    };
    const signedOut = {
      tokens: null,
      tokenExpiresAt: null,
      needsReconnect: false,
      lastError: null,
    };
    const a = await this.prisma.socialAccount.upsert({
      where: { platform },
      create: { platform, ...keys },
      update: { ...keys, ...signedOut },
    });
    await this.log(actorId, 'social.keys.saved', platform);
    return this.accountDto(platform, a);
  }

  /** Facebook and Instagram share one Meta app, so its secret is typed only once. */
  private async savedSecret(platform: SocialPlatform, clientId: string): Promise<string> {
    const from = SOCIAL_PLATFORMS.filter(
      (p) => p === platform || (usesMetaApp(p) && usesMetaApp(platform)),
    );
    const a = await this.prisma.socialAccount.findFirst({
      where: { platform: { in: from }, clientId },
    });
    if (!a) throw new AppError('VALIDATION_FAILED', 'Add the secret');
    return a.clientSecret;
  }

  async disconnect(actorId: string, platform: SocialPlatform): Promise<SocialAccountDto> {
    await this.one(platform);
    const a = await this.prisma.socialAccount.update({
      where: { platform },
      data: {
        tokens: null,
        tokenExpiresAt: null,
        needsReconnect: false,
        lastError: null,
        connectedAt: null,
      },
    });
    await this.log(actorId, 'social.disconnected', platform);
    return this.accountDto(platform, a);
  }

  private log(actorId: string, action: string, id: string, after?: Record<string, unknown>) {
    return this.audit.record({
      action,
      entityType: action.startsWith('social.post') ? 'SocialPost' : 'SocialAccount',
      entityId: id,
      actorUserId: actorId,
      ...(after ? { after } : {}),
    });
  }

  async authorizeUrl(
    userId: string,
    platform: SocialPlatform,
    from: 'web' | 'app',
  ): Promise<string> {
    const a = await this.one(platform);
    if (!this.complete(platform, a))
      throw new AppError(
        'PRECONDITION_FAILED',
        `Add the ${SOCIAL_INFO[platform].name} configuration ID first`,
      );
    const { verifier, challenge } = pkcePair();
    const s: State = { platform, userId, verifier, from, exp: Date.now() + 10 * 60_000 };
    const state = Buffer.from(this.crypto.encrypt(JSON.stringify(s), STATE_FIELD)).toString(
      'base64url',
    );
    return CONNECTORS[platform].authorizeUrl(this.keys(a), this.callbackUrl(), state, challenge);
  }

  private keys(a: SocialAccount) {
    return {
      clientId: a.clientId,
      clientSecret: this.crypto.decrypt(a.clientSecret, SECRET_FIELD),
      configId: a.configId,
    };
  }

  /** Finishes a sign-in. Never throws: the person is looking at a browser page. */
  async callback(
    state: string | undefined,
    code: string | undefined,
    refused: string | undefined,
  ): Promise<{ from: 'web' | 'app'; platform: SocialPlatform | null; error: string | null }> {
    let s: State | null = null;
    try {
      s = JSON.parse(
        this.crypto.decrypt(Buffer.from(state ?? '', 'base64url').toString('utf8'), STATE_FIELD),
      ) as State;
    } catch {
      s = null;
    }
    if (!s?.platform || !s.exp)
      return { from: 'web', platform: null, error: 'This sign-in link is not valid.' };
    const { platform, from, userId } = s;
    const fail = (error: string) => ({ from, platform, error });
    if (s.exp < Date.now()) return fail('The sign-in took too long. Start again.');
    if (refused || !code) return fail('The sign-in was cancelled.');
    try {
      const a = await this.one(platform);
      const r = await CONNECTORS[platform].exchange(
        this.keys(a),
        this.callbackUrl(),
        code,
        s.verifier,
      );
      await this.prisma.socialAccount.update({
        where: { platform },
        data: {
          ...this.sealed(r.tokens),
          ...this.profileData(r.profile),
          needsReconnect: false,
          lastError: null,
          connectedAt: new Date(),
          connectedById: userId,
        },
      });
      await this.log(userId, 'social.connected', platform, { handle: r.profile.handle });
      return { from, platform, error: null };
    } catch (e) {
      const message =
        e instanceof SocialError || e instanceof AppError
          ? e.message
          : 'Something went wrong. Try again.';
      logger().event('warn', 'social connect failed', { platform, error: message }, 'Social');
      return fail(message);
    }
  }

  private sealed(t: Tokens) {
    return {
      tokens: this.crypto.encrypt(JSON.stringify(t), TOKEN_FIELD),
      tokenExpiresAt: t.expiresAt ? new Date(t.expiresAt) : null,
    };
  }

  private profileData(p: Profile) {
    return { ...p, statsAt: new Date() };
  }

  /** Signed-in session, renewed when it is about to end. One renewal at a time (X keys are single use). */
  private async session(platform: SocialPlatform, renewBefore = 5 * 60_000): Promise<Session> {
    const name = SOCIAL_INFO[platform].name;
    return this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT 1 FROM "SocialAccount" WHERE "platform" = ${platform} FOR UPDATE`;
        const a = await tx.socialAccount.findUnique({ where: { platform } });
        if (!a?.tokens || !a.externalId) throw new SocialError(`${name} is not connected.`);
        const keys = this.keys(a);
        let tokens = JSON.parse(this.crypto.decrypt(a.tokens, TOKEN_FIELD)) as Tokens;
        if (tokens.expiresAt && tokens.expiresAt - renewBefore < Date.now()) {
          const fresh = await CONNECTORS[platform].refresh(keys, tokens);
          if (fresh) {
            tokens = fresh;
            await tx.socialAccount.update({ where: { platform }, data: this.sealed(fresh) });
          } else if (tokens.expiresAt < Date.now())
            throw new SocialError(`${name}: the sign-in has ended. Connect again.`, true);
        }
        return { keys, tokens, externalId: a.externalId, handle: a.handle };
      },
      { timeout: 30_000 },
    );
  }

  /** Runs one platform call; a dead sign-in is remembered so the admin shows "Connect again". */
  private async using<T>(platform: SocialPlatform, fn: (s: Session) => Promise<T>): Promise<T> {
    try {
      return await fn(await this.session(platform));
    } catch (e) {
      if (e instanceof SocialError && e.reconnect)
        await this.prisma.socialAccount.updateMany({
          where: { platform },
          data: { needsReconnect: true, lastError: e.message },
        });
      throw e;
    }
  }

  /** The same, for a request an admin is waiting on. */
  private async asked<T>(platform: SocialPlatform, fn: (s: Session) => Promise<T>): Promise<T> {
    try {
      return await this.using(platform, fn);
    } catch (e) {
      if (e instanceof SocialError) throw new AppError('UNPROCESSABLE', e.message);
      throw e;
    }
  }

  async refreshAccount(platform: SocialPlatform): Promise<SocialAccountDto> {
    const p = await this.asked(platform, (s) => CONNECTORS[platform].profile(s));
    const a = await this.prisma.socialAccount.update({
      where: { platform },
      data: { ...this.profileData(p), needsReconnect: false, lastError: null },
    });
    return this.accountDto(platform, a);
  }

  // ── posts ──────────────────────────────────────────────────────────

  async upload(body: SocialUploadRequest): Promise<SocialUploadResponse> {
    if (body.contentType.startsWith('image/') && body.sizeBytes > SOCIAL_MAX_IMAGE_BYTES)
      throw new AppError('VALIDATION_FAILED', 'Pictures can be up to 5 MB');
    const mediaKey = `social/${randomUUID()}.${EXT[body.contentType]}`;
    return {
      mediaKey,
      uploadUrl: await this.storage.presignPut({
        key: mediaKey,
        contentType: body.contentType,
        expiresInSeconds: 3600,
      }),
      headers: { 'content-type': body.contentType },
    };
  }

  private async media(key: string) {
    const ext = /^social\/[0-9a-f-]{36}\.(jpg|png|mp4|mov)$/.exec(key)?.[1];
    const info = ext ? await this.storage.head(key) : null;
    if (!ext || !info) throw new AppError('UNPROCESSABLE', 'The picture or video did not upload');
    const contentType = Object.keys(EXT).find((t) => EXT[t] === ext)!;
    const type = contentType.startsWith('image/') ? ('IMAGE' as const) : ('VIDEO' as const);
    return { type, contentType, sizeBytes: info.sizeBytes };
  }

  async create(
    actorId: string,
    body: z.output<typeof CreateSocialPostRequestSchema>,
  ): Promise<SocialPostDto> {
    const media = body.mediaKey ? await this.media(body.mediaKey) : null;
    const platforms = [...new Set(body.platforms)];
    const accounts = await this.accounts();
    for (const p of platforms) {
      const issue =
        accounts.find((a) => a.platform === p)?.status === 'CONNECTED'
          ? socialIssue(p, { text: body.text, title: body.title, media })
          : `${SOCIAL_INFO[p].name} is not connected.`;
      if (issue) throw new AppError('VALIDATION_FAILED', issue);
    }
    const at = body.scheduledFor ? new Date(body.scheduledFor) : null;
    if (at && at.getTime() < Date.now() + 60_000)
      throw new AppError('VALIDATION_FAILED', 'Choose a time at least a minute from now');
    if (at && at.getTime() > Date.now() + 90 * DAY)
      throw new AppError('VALIDATION_FAILED', 'Choose a time within the next 90 days');
    const post = await this.prisma.socialPost.create({
      data: {
        text: body.text,
        title: body.title,
        mediaKey: body.mediaKey,
        mediaType: media?.type ?? null,
        mediaContentType: media?.contentType ?? null,
        mediaBytes: media?.sizeBytes ?? null,
        scheduledFor: at,
        createdById: actorId,
        targets: { create: platforms.map((platform) => ({ platform })) },
      },
    });
    await this.log(actorId, at ? 'social.post.scheduled' : 'social.post.created', post.id, {
      platforms,
      scheduledFor: at?.toISOString() ?? null,
    });
    await this.enqueue(post.id, at ?? new Date());
    // Text and pictures take seconds, so the admin sees the result straight away.
    if (!at && media?.type !== 'VIDEO') await this.publish(post.id);
    return this.post(post.id);
  }

  private async enqueue(postId: string, at: Date): Promise<void> {
    const dedupeKey = `${SOCIAL_JOB}:${postId}:${at.getTime()}`;
    await this.queue.enqueue(SOCIAL_JOB, { postId }, { runAt: at, dedupeKey, maxAttempts: 3 });
    await this.scheduler.wake({
      at,
      types: [SOCIAL_JOB],
      reason: SOCIAL_JOB,
      dedupeId: dedupeKey,
    });
  }

  /** Sends every waiting target of a post. Safe to run twice at once. */
  async publish(postId: string): Promise<{ sent: number; failed: number; waiting: number }> {
    const post = await this.prisma.socialPost.findUnique({
      where: { id: postId },
      include: { targets: true },
    });
    const out = { sent: 0, failed: 0, waiting: 0 };
    if (!post || (post.scheduledFor && post.scheduledFor.getTime() > Date.now() + 5_000))
      return out;
    for (const t of post.targets) {
      const claimed = await this.prisma.socialPostTarget.updateMany({
        where: { id: t.id, status: 'WAITING' },
        data: { status: 'PUBLISHING' },
      });
      if (claimed.count === 1) out[await this.send(post, t)]++;
    }
    if (out.waiting) await this.enqueue(postId, new Date(Date.now() + RECHECK_MS));
    return out;
  }

  private async send(
    post: SocialPost,
    t: SocialPostTarget,
  ): Promise<'sent' | 'failed' | 'waiting'> {
    const platform = t.platform as SocialPlatform;
    const set = (data: Partial<SocialPostTarget>) =>
      this.prisma.socialPostTarget.update({ where: { id: t.id }, data });
    try {
      if (t.checks >= MAX_CHECKS)
        throw new SocialError(`${SOCIAL_INFO[platform].name} is taking too long with this file.`);
      const media: Media | null = post.mediaKey
        ? {
            type: post.mediaType as Media['type'],
            contentType: post.mediaContentType!,
            sizeBytes: post.mediaBytes!,
            url: await this.storage.presignGet({ key: post.mediaKey, expiresInSeconds: 3600 }),
            range: (a, b) => this.storage.getRange(post.mediaKey!, a, b),
          }
        : null;
      const r = await this.using(platform, (s) =>
        CONNECTORS[platform].publish(
          s,
          { text: post.text, title: post.title, media },
          t.pendingRef,
        ),
      );
      if ('pending' in r) {
        await set({ status: 'WAITING', pendingRef: r.pending, checks: t.checks + 1 });
        return 'waiting';
      }
      await set({
        status: 'PUBLISHED',
        externalId: r.id,
        url: r.url,
        error: null,
        pendingRef: null,
        publishedAt: new Date(),
      });
      return 'sent';
    } catch (e) {
      const known = e instanceof SocialError;
      const error = !known
        ? `Something went wrong. ${UNCLEAR}`
        : e.unknownOutcome
          ? `${e.message} ${UNCLEAR}`
          : e.message;
      logger().event(
        'warn',
        'social publish failed',
        { platform, postId: post.id, error: (e as Error).message },
        'Social',
      );
      await set({ status: 'FAILED', error, pendingRef: null });
      return 'failed';
    }
  }

  private status(p: PostRow): SocialPostDto['status'] {
    const is = (s: string) => p.targets.filter((t) => t.status === s).length;
    if (is('WAITING') || is('PUBLISHING'))
      return p.scheduledFor && p.scheduledFor > new Date() ? 'SCHEDULED' : 'PUBLISHING';
    if (is('PUBLISHED') === p.targets.length) return 'PUBLISHED';
    if (is('PUBLISHED')) return 'PARTIAL';
    return is('FAILED') ? 'FAILED' : 'CANCELLED';
  }

  private async postDtos(rows: PostRow[]): Promise<SocialPostDto[]> {
    const ids = [...new Set(rows.flatMap((r) => (r.createdById ? [r.createdById] : [])))];
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    });
    return Promise.all(
      rows.map(async (p) => ({
        id: p.id,
        text: p.text,
        title: p.title,
        mediaType: p.mediaType as SocialPostDto['mediaType'],
        mediaUrl: p.mediaKey
          ? await this.storage.presignGet({ key: p.mediaKey, expiresInSeconds: 3600 })
          : null,
        status: this.status(p),
        scheduledFor: p.scheduledFor?.toISOString() ?? null,
        createdAt: p.createdAt.toISOString(),
        createdBy: users.find((u) => u.id === p.createdById)?.name ?? null,
        targets: SOCIAL_PLATFORMS.flatMap((pl) => p.targets.filter((t) => t.platform === pl)).map(
          (t): SocialTargetDto => ({
            id: t.id,
            platform: t.platform as SocialPlatform,
            status: t.status as SocialTargetDto['status'],
            url: t.url,
            error: t.error,
            likes: t.likes,
            comments: t.comments,
            publishedAt: t.publishedAt?.toISOString() ?? null,
          }),
        ),
      })),
    );
  }

  async posts(limit: number): Promise<SocialPostDto[]> {
    return this.postDtos(
      await this.prisma.socialPost.findMany({
        orderBy: { createdAt: 'desc' },
        take: limit,
        include: { targets: true },
      }),
    );
  }

  private async row(id: string): Promise<PostRow> {
    const p = await this.prisma.socialPost.findUnique({
      where: { id },
      include: { targets: true },
    });
    if (!p) throw new AppError('NOT_FOUND', 'Post not found');
    return p;
  }

  async post(id: string): Promise<SocialPostDto> {
    return (await this.postDtos([await this.row(id)]))[0]!;
  }

  async cancel(actorId: string, id: string): Promise<SocialPostDto> {
    const p = await this.row(id);
    const n =
      p.scheduledFor && p.scheduledFor > new Date()
        ? await this.prisma.socialPostTarget.updateMany({
            where: { postId: id, status: 'WAITING' },
            data: { status: 'CANCELLED' },
          })
        : { count: 0 };
    if (n.count === 0)
      throw new AppError(
        'PRECONDITION_FAILED',
        'Only a post that has not gone out can be cancelled',
      );
    await this.log(actorId, 'social.post.cancelled', id);
    return this.post(id);
  }

  async retry(actorId: string, id: string, targetId: string): Promise<SocialPostDto> {
    const p = await this.row(id);
    const n = await this.prisma.socialPostTarget.updateMany({
      where: { id: targetId, postId: id, status: 'FAILED' },
      data: { status: 'WAITING', error: null, checks: 0 },
    });
    if (n.count === 0)
      throw new AppError('PRECONDITION_FAILED', 'Only a failed post can be sent again');
    await this.log(actorId, 'social.post.retried', id, { targetId });
    if (p.mediaType === 'VIDEO') await this.enqueue(id, new Date());
    else await this.publish(id);
    return this.post(id);
  }

  async refreshPost(id: string): Promise<SocialPostDto> {
    const p = await this.row(id);
    for (const t of p.targets) {
      if (t.status !== 'PUBLISHED' || !t.externalId) continue;
      const platform = t.platform as SocialPlatform;
      const m = await this.asked(platform, (s) => CONNECTORS[platform].metrics(s, t.externalId!));
      await this.prisma.socialPostTarget.update({ where: { id: t.id }, data: { ...m } });
    }
    return this.post(id);
  }

  // ── comments ───────────────────────────────────────────────────────

  /** Read live from the platform; other people's comments are not stored here. */
  async comments(platform: SocialPlatform): Promise<SocialCommentDto[]> {
    const list = await this.asked(platform, (s) => CONNECTORS[platform].comments(s));
    return list
      .map((c) => ({ ...c, platform }))
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  }

  async reply(actorId: string, body: SocialReplyRequest): Promise<void> {
    await this.asked(body.platform, (s) =>
      CONNECTORS[body.platform].reply(s, body.replyTo, body.text),
    );
    await this.log(actorId, 'social.replied', body.platform, { replyTo: body.replyTo });
  }

  // ── hourly ─────────────────────────────────────────────────────────

  async upkeep(): Promise<{ overdue: number; stuck: number; renewed: number }> {
    const now = Date.now();
    // Stopped halfway: nobody knows whether it went out, so it is not sent again.
    const stuck = await this.prisma.socialPostTarget.updateMany({
      where: { status: 'PUBLISHING', updatedAt: { lt: new Date(now - STUCK_MS) } },
      data: { status: 'FAILED', error: `Sending stopped halfway. ${UNCLEAR}` },
    });
    const overdue = await this.prisma.socialPost.findMany({
      where: {
        targets: { some: { status: 'WAITING', updatedAt: { lt: new Date(now - 5 * 60_000) } } },
        OR: [{ scheduledFor: null }, { scheduledFor: { lt: new Date(now) } }],
      },
      select: { id: true },
      take: 10,
    });
    for (const p of overdue) await this.enqueue(p.id, new Date());
    // Long sign-ins (Instagram, LinkedIn: 60 days) are renewed well before they end.
    const ending = await this.prisma.socialAccount.findMany({
      where: {
        needsReconnect: false,
        platform: { in: ['INSTAGRAM', 'LINKEDIN'] },
        tokenExpiresAt: { lt: new Date(now + 14 * DAY) },
      },
      select: { platform: true },
    });
    let renewed = 0;
    for (const { platform } of ending)
      await this.session(platform as SocialPlatform, 14 * DAY).then(
        () => renewed++,
        async (e: unknown) => {
          if (e instanceof SocialError && e.reconnect)
            await this.prisma.socialAccount.update({
              where: { platform },
              data: { needsReconnect: true, lastError: e.message },
            });
        },
      );
    return { overdue: overdue.length, stuck: stuck.count, renewed };
  }
}
