/**
 * Admin push dashboard (the earlier app actions/admin-push.ts + admin-push-analytics.ts):
 * stats, broadcast (send now / schedule / dry-run), test-send to yourself,
 * campaign history with sent / failed / opened counts, device registry,
 * stale-token prune, 30-day dispatch analytics.
 *
 * Storage without a new table: a campaign is ONE NotificationDispatch row
 * (channel PUSH, eventCode BROADCAST | BROADCAST_TEST, details in
 * providerResponse) — the earlier app's PushDispatch row, in our generic delivery log.
 * Status: QUEUED (scheduled or sending) → SENT | FAILED; SKIPPED = cancelled.
 * An "opened" receipt from the app is a PUSH_OPEN dispatch row per
 * (user, campaign). Scheduled sends are Postgres jobs (`push.broadcast`)
 * with runAt + a scheduler wake-up (QStash in prod, timer in dev, hourly
 * cron as the floor).
 */
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { type NotificationDispatch, type Prisma } from '@prisma/client';
import {
  PUSH_BROADCAST_EVENT,
  PUSH_BROADCAST_TEST_EVENT,
  PUSH_OPEN_CHANNEL,
  type PushAnalytics,
  type PushAudience,
  type PushAudiencePreview,
  type PushBroadcastRequestSchema,
  type PushCampaignDto,
  type PushCampaignStatus,
  type PushDeviceListQuerySchema,
  type PushDevicePage,
  type PushSendResult,
  type PushStats,
  type PushTargetOption,
  type PushTestRequestSchema,
} from '@dd/shared';
import { type z } from 'zod';
import { AppError } from '../../common/app-error';
import { logger } from '../../common/logger';
import { PRISMA, type Db } from '../../db/prisma.module';
import { JOB_QUEUE, type JobQueue } from '../../infra/jobs/job-queue';
import { JobRunner } from '../../infra/jobs/job-runner';
import { PUSH_SENDER, type PushSender } from '../../infra/push/push-sender';
import { SCHEDULER, type Scheduler } from '../../infra/scheduler/scheduler';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../config-centre/settings.service';
import {
  audienceDeviceWhere,
  audienceLabel,
  broadcastData,
  type CandidateDevice,
  refineRecipients,
  validateSchedule,
} from './push-audience';

export const PUSH_BROADCAST_JOB = 'push.broadcast';
const BATCH = 500;
/** An identical broadcast from the same person inside this window counts as a repeat. */
const REPEAT_WINDOW_MS = 5 * 60_000;
const MAX_DEVICES = 50_000;
const DAY_MS = 86_400_000;
const CAMPAIGN_EVENTS = [PUSH_BROADCAST_EVENT, PUSH_BROADCAST_TEST_EVENT];

/** What lives in NotificationDispatch.providerResponse for a campaign row. */
export interface CampaignMeta {
  title: string;
  body: string;
  imageUrl: string | null;
  link: string | null;
  audience: PushAudience;
  audienceLabel: string;
  scheduledFor: string | null;
  sentById: string;
  attempted: number;
  succeeded: number;
  failed: number;
  cleanedUp: number;
  jobId?: string | null;
  cancelledAt?: string | null;
}

type BroadcastBody = z.output<typeof PushBroadcastRequestSchema>;
type TestBody = z.output<typeof PushTestRequestSchema>;

export function campaignStatus(
  row: Pick<NotificationDispatch, 'status'>,
  m: CampaignMeta,
): PushCampaignStatus {
  if (row.status === 'SENT') return 'SENT';
  if (row.status === 'FAILED') return 'FAILED';
  if (row.status === 'SKIPPED') return 'CANCELLED';
  return m.scheduledFor ? 'SCHEDULED' : 'SENDING';
}

@Injectable()
export class PushBroadcastService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(PUSH_SENDER) private readonly push: PushSender,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @Inject(SCHEDULER) private readonly scheduler: Scheduler,
    private readonly runner: JobRunner,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  onModuleInit(): void {
    this.runner.register<{ campaignId: string }>(PUSH_BROADCAST_JOB, (p) =>
      this.deliver(p.campaignId),
    );
  }

  // ── audience ───────────────────────────────────────────────────────

  private async candidates(a: PushAudience): Promise<CandidateDevice[]> {
    return this.prisma.pushDevice.findMany({
      where: audienceDeviceWhere(a),
      select: {
        token: true,
        platform: true,
        appVersion: true,
        userId: true,
        user: { select: { notificationPrefs: true } },
      },
      orderBy: { lastSeenAt: 'desc' },
      take: MAX_DEVICES,
    });
  }

  private async recipients(a: PushAudience, ignorePrefs = false) {
    return refineRecipients(await this.candidates(a), a, { ignorePrefs });
  }

  async preview(a: PushAudience): Promise<PushAudiencePreview> {
    const r = await this.recipients(a);
    return {
      devices: r.devices.length,
      users: r.users,
      ios: r.ios,
      android: r.android,
      optedOut: r.optedOut,
    };
  }

  private async names(a: PushAudience): Promise<{ org?: string; user?: string }> {
    if (a.kind === 'org' && a.orgId) {
      const o = await this.prisma.organization.findUnique({
        where: { id: a.orgId },
        select: { displayName: true },
      });
      if (!o) throw new AppError('NOT_FOUND', 'Organisation not found');
      return { org: o.displayName };
    }
    if (a.kind === 'user' && a.userId) {
      const u = await this.prisma.user.findUnique({
        where: { id: a.userId },
        select: { name: true },
      });
      if (!u) throw new AppError('NOT_FOUND', 'User not found');
      return { user: u.name ?? a.userId };
    }
    return {};
  }

  // ── send / schedule ────────────────────────────────────────────────

  async broadcast(actorId: string, body: BroadcastBody): Promise<PushSendResult> {
    const channels = await this.settings.get('notifications.channels');
    if (!channels.push)
      throw new AppError(
        'PRECONDITION_FAILED',
        'Push is switched off in Config centre (notifications.channels)',
      );
    const schedule = validateSchedule(body.scheduledFor);
    if (schedule.error)
      throw new AppError('VALIDATION_FAILED', schedule.error, [
        { path: 'scheduledFor', message: schedule.error },
      ]);
    const names = await this.names(body.audience);
    const preview = await this.preview(body.audience);
    if (body.dryRun) return { campaign: null, preview };
    if (preview.devices === 0)
      throw new AppError('UNPROCESSABLE', 'No registered devices match this audience');

    // A retry after a timeout must not reach everyone's phone twice.
    const recent = await this.prisma.notificationDispatch.findMany({
      where: {
        channel: 'PUSH',
        eventCode: PUSH_BROADCAST_EVENT,
        createdAt: { gt: new Date(Date.now() - REPEAT_WINDOW_MS) },
        status: { not: 'FAILED' },
      },
      select: { providerResponse: true },
      take: 50,
    });
    const same = recent.some(({ providerResponse }) => {
      const m = providerResponse as unknown as CampaignMeta | null;
      return (
        m?.sentById === actorId &&
        m.title === body.title &&
        m.body === body.body &&
        m.audienceLabel === audienceLabel(body.audience, names) &&
        m.scheduledFor === (schedule.at?.toISOString() ?? null)
      );
    });
    if (same)
      throw new AppError(
        'CONFLICT',
        'The same broadcast was just sent. Check Campaigns before sending it again.',
      );

    const meta: CampaignMeta = {
      title: body.title,
      body: body.body,
      imageUrl: body.imageUrl ?? null,
      link: body.link ?? null,
      audience: body.audience,
      audienceLabel: audienceLabel(body.audience, names),
      scheduledFor: schedule.at?.toISOString() ?? null,
      sentById: actorId,
      attempted: 0,
      succeeded: 0,
      failed: 0,
      cleanedUp: 0,
      ...(schedule.at ? { jobId: null } : {}),
    };
    const row = await this.prisma.notificationDispatch.create({
      data: {
        channel: 'PUSH',
        eventCode: PUSH_BROADCAST_EVENT,
        status: 'QUEUED',
        provider: this.push.provider,
        providerResponse: meta as unknown as Prisma.InputJsonValue,
      },
    });
    await this.audit.record({
      action: schedule.at ? 'push.broadcast.scheduled' : 'push.broadcast.sent',
      entityType: 'NotificationDispatch',
      entityId: row.id,
      actorUserId: actorId,
      after: {
        title: meta.title,
        audience: meta.audienceLabel,
        devices: preview.devices,
        scheduledFor: meta.scheduledFor,
      },
    });

    if (schedule.at) {
      const dedupeKey = `push-broadcast:${row.id}`;
      const job = await this.queue.enqueue(
        PUSH_BROADCAST_JOB,
        { campaignId: row.id },
        { runAt: schedule.at, dedupeKey, maxAttempts: 3 },
      );
      await this.patchMeta(row.id, { jobId: job.id });
      if (!job.deduped)
        await this.scheduler.wake({
          at: schedule.at,
          types: [PUSH_BROADCAST_JOB],
          reason: PUSH_BROADCAST_JOB,
          dedupeId: dedupeKey,
        });
      return { campaign: await this.campaign(row.id), preview };
    }
    await this.deliver(row.id);
    return { campaign: await this.campaign(row.id), preview };
  }

  /** Test-send to the caller's own devices (ignores their push opt-out). */
  async test(actorId: string, body: TestBody): Promise<PushCampaignDto> {
    const audience: PushAudience = { kind: 'user', userId: actorId };
    const r = await this.recipients(audience, true);
    if (r.devices.length === 0)
      throw new AppError(
        'PRECONDITION_FAILED',
        'No device registered for your account. Sign in to the DentaCarve app on your phone and allow notifications, then try again.',
      );
    const productName = (await this.settings.get('branding')).productName;
    const meta: CampaignMeta = {
      title: body.title || `Test from ${productName} admin`,
      body:
        body.body || 'If you see this on your lock screen, push notifications are wired correctly.',
      imageUrl: body.imageUrl ?? null,
      link: body.link ?? null,
      audience,
      audienceLabel: 'Me (test)',
      scheduledFor: null,
      sentById: actorId,
      attempted: 0,
      succeeded: 0,
      failed: 0,
      cleanedUp: 0,
    };
    const row = await this.prisma.notificationDispatch.create({
      data: {
        channel: 'PUSH',
        eventCode: PUSH_BROADCAST_TEST_EVENT,
        userId: actorId,
        status: 'QUEUED',
        provider: this.push.provider,
        providerResponse: meta as unknown as Prisma.InputJsonValue,
      },
    });
    await this.deliver(row.id);
    return this.campaign(row.id);
  }

  private async patchMeta(
    id: string,
    patch: Partial<CampaignMeta>,
    data: Prisma.NotificationDispatchUpdateInput = {},
  ) {
    const row = await this.prisma.notificationDispatch.findUniqueOrThrow({ where: { id } });
    const meta = { ...(row.providerResponse as unknown as CampaignMeta), ...patch };
    return this.prisma.notificationDispatch.update({
      where: { id },
      data: { ...data, providerResponse: meta as unknown as Prisma.InputJsonValue },
    });
  }

  /** Send a QUEUED campaign. Idempotent: a campaign that already left (or was cancelled) is skipped. */
  async deliver(campaignId: string): Promise<Record<string, unknown>> {
    const row = await this.prisma.notificationDispatch.findUnique({ where: { id: campaignId } });
    if (!row || row.channel !== 'PUSH' || !CAMPAIGN_EVENTS.includes(row.eventCode))
      return { skipped: 'not a campaign' };
    if (row.status !== 'QUEUED') return { skipped: row.status };
    // Claim (optimistic): only one worker moves attempts from n to n+1.
    const claimed = await this.prisma.notificationDispatch.updateMany({
      where: { id: row.id, status: 'QUEUED', attempts: row.attempts },
      data: { attempts: row.attempts + 1 },
    });
    if (claimed.count === 0) return { skipped: 'claimed elsewhere' };

    const meta = row.providerResponse as unknown as CampaignMeta;
    const test = row.eventCode === PUSH_BROADCAST_TEST_EVENT;
    const r = await this.recipients(meta.audience, test);
    const tokens = r.devices.map((d) => d.token);
    const msg = {
      title: meta.title,
      body: meta.body,
      data: broadcastData(row.id, row.eventCode, meta.link, meta.imageUrl),
      ...(meta.imageUrl ? { imageUrl: meta.imageUrl } : {}),
    };
    let succeeded = 0;
    let failed = 0;
    let cleanedUp = 0;
    let firstError: string | null = null;
    for (let i = 0; i < tokens.length; i += BATCH) {
      const results = await this.push.send(tokens.slice(i, i + BATCH), msg);
      const dead = results.filter((x) => x.dead).map((x) => x.token);
      if (dead.length) {
        const del = await this.prisma.pushDevice.deleteMany({ where: { token: { in: dead } } });
        cleanedUp += del.count;
      }
      for (const x of results) {
        if (x.ok) succeeded++;
        else {
          failed++;
          firstError ??= x.error ?? 'failed';
        }
      }
    }
    const ok = succeeded > 0;
    await this.patchMeta(
      row.id,
      { attempted: tokens.length, succeeded, failed, cleanedUp },
      {
        status: ok ? 'SENT' : 'FAILED',
        provider: this.push.provider,
        sentAt: ok ? new Date() : null,
        error: ok ? null : (firstError ?? 'No registered devices matched at send time'),
      },
    );
    logger().event(
      'info',
      'push broadcast delivered',
      { campaignId: row.id, attempted: tokens.length, succeeded, failed, cleanedUp },
      'Push',
    );
    return { attempted: tokens.length, succeeded, failed, cleanedUp };
  }

  async cancel(actorId: string, id: string, reason?: string): Promise<PushCampaignDto> {
    const row = await this.prisma.notificationDispatch.findUnique({ where: { id } });
    if (!row || row.eventCode !== PUSH_BROADCAST_EVENT)
      throw new AppError('NOT_FOUND', 'Campaign not found');
    const meta = row.providerResponse as unknown as CampaignMeta;
    if (row.status !== 'QUEUED' || !meta.scheduledFor)
      throw new AppError(
        'PRECONDITION_FAILED',
        'Only a scheduled campaign that has not been sent can be cancelled',
      );
    if (meta.jobId) await this.queue.cancel(meta.jobId).catch(() => false);
    await this.patchMeta(id, { cancelledAt: new Date().toISOString() }, { status: 'SKIPPED' });
    await this.audit.record({
      action: 'push.broadcast.cancelled',
      entityType: 'NotificationDispatch',
      entityId: id,
      actorUserId: actorId,
      reason: reason ?? null,
    });
    return this.campaign(id);
  }

  // ── history ────────────────────────────────────────────────────────

  private async toDtos(rows: NotificationDispatch[]): Promise<PushCampaignDto[]> {
    if (rows.length === 0) return [];
    const since = rows.reduce((m, r) => (r.createdAt < m ? r.createdAt : m), rows[0]!.createdAt);
    const opens = await this.prisma.notificationDispatch.findMany({
      where: { channel: PUSH_OPEN_CHANNEL, createdAt: { gte: since } },
      select: { providerResponse: true },
      take: 100_000,
    });
    const openCount = new Map<string, number>();
    for (const o of opens) {
      const cid = (o.providerResponse as { campaignId?: string } | null)?.campaignId;
      if (cid) openCount.set(cid, (openCount.get(cid) ?? 0) + 1);
    }
    const senderIds = [
      ...new Set(
        rows.map((r) => (r.providerResponse as unknown as CampaignMeta).sentById).filter(Boolean),
      ),
    ];
    const senders = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: senderIds } },
          select: { id: true, name: true },
        })
      ).map((u) => [u.id, u.name]),
    );
    return rows.map((r) => {
      const m = r.providerResponse as unknown as CampaignMeta;
      return {
        id: r.id,
        test: r.eventCode === PUSH_BROADCAST_TEST_EVENT,
        status: campaignStatus(r, m),
        title: m.title,
        body: m.body,
        imageUrl: m.imageUrl ?? null,
        link: m.link ?? null,
        audience: m.audience as unknown as Record<string, unknown>,
        audienceLabel: m.audienceLabel,
        scheduledFor: m.scheduledFor ?? null,
        sentAt: r.sentAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
        sentBy: m.sentById ? { id: m.sentById, name: senders.get(m.sentById) ?? null } : null,
        provider: r.provider,
        attempted: m.attempted ?? 0,
        succeeded: m.succeeded ?? 0,
        failed: m.failed ?? 0,
        cleanedUp: m.cleanedUp ?? 0,
        opened: openCount.get(r.id) ?? 0,
        error: r.error,
      };
    });
  }

  async campaign(id: string): Promise<PushCampaignDto> {
    const row = await this.prisma.notificationDispatch.findUnique({ where: { id } });
    if (!row || !CAMPAIGN_EVENTS.includes(row.eventCode))
      throw new AppError('NOT_FOUND', 'Campaign not found');
    return (await this.toDtos([row]))[0]!;
  }

  async campaigns(
    opts: { limit?: number; includeTests?: boolean } = {},
  ): Promise<PushCampaignDto[]> {
    const rows = await this.prisma.notificationDispatch.findMany({
      where: {
        channel: 'PUSH',
        eventCode: { in: opts.includeTests === false ? [PUSH_BROADCAST_EVENT] : CAMPAIGN_EVENTS },
      },
      orderBy: { createdAt: 'desc' },
      take: Math.min(opts.limit ?? 50, 200),
    });
    return this.toDtos(rows);
  }

  /** The app reports a tap on a broadcast; one receipt per (user, campaign). Never throws. */
  async recordOpen(userId: string, campaignId: string): Promise<void> {
    try {
      const c = await this.prisma.notificationDispatch.findFirst({
        where: { id: campaignId, channel: 'PUSH', eventCode: { in: CAMPAIGN_EVENTS } },
        select: { id: true, eventCode: true },
      });
      if (!c) return;
      const dup = await this.prisma.notificationDispatch.findFirst({
        where: {
          channel: PUSH_OPEN_CHANNEL,
          userId,
          providerResponse: { path: ['campaignId'], equals: campaignId },
        },
        select: { id: true },
      });
      if (dup) return;
      await this.prisma.notificationDispatch.create({
        data: {
          channel: PUSH_OPEN_CHANNEL,
          eventCode: c.eventCode,
          userId,
          status: 'SENT',
          provider: 'APP',
          providerResponse: { campaignId },
          attempts: 1,
          sentAt: new Date(),
        },
      });
    } catch (e) {
      logger().warn(`[push] open receipt failed: ${(e as Error).message}`, 'Push');
    }
  }

  // ── stats / analytics ──────────────────────────────────────────────

  async stats(): Promise<PushStats> {
    const now = Date.now();
    const d7 = new Date(now - 7 * DAY_MS);
    const d30 = new Date(now - 30 * DAY_MS);
    const live = { disabledAt: null };
    const [total, ios, android, users, stale, sent7d, failed7d, campaigns30d, scheduled] =
      await Promise.all([
        this.prisma.pushDevice.count({ where: live }),
        this.prisma.pushDevice.count({ where: { ...live, platform: 'ios' } }),
        this.prisma.pushDevice.count({ where: { ...live, platform: 'android' } }),
        this.prisma.pushDevice
          .findMany({ where: live, select: { userId: true }, distinct: ['userId'] })
          .then((r) => r.length),
        this.prisma.pushDevice.count({ where: { lastSeenAt: { lt: d30 } } }),
        this.prisma.notificationDispatch.count({
          where: { channel: 'PUSH', status: 'SENT', createdAt: { gte: d7 } },
        }),
        this.prisma.notificationDispatch.count({
          where: { channel: 'PUSH', status: 'FAILED', createdAt: { gte: d7 } },
        }),
        this.prisma.notificationDispatch.count({
          where: { channel: 'PUSH', eventCode: PUSH_BROADCAST_EVENT, createdAt: { gte: d30 } },
        }),
        this.prisma.notificationDispatch.count({
          where: { channel: 'PUSH', eventCode: PUSH_BROADCAST_EVENT, status: 'QUEUED' },
        }),
      ]);
    const attempted = sent7d + failed7d;
    return {
      provider: this.push.provider,
      totalDevices: total,
      iosDevices: ios,
      androidDevices: android,
      reachableUsers: users,
      staleDevices: stale,
      sent7d,
      failed7d,
      successRate7d: attempted === 0 ? null : Math.round((sent7d / attempted) * 100),
      campaigns30d,
      scheduled,
    };
  }

  /** Daily SENT/FAILED push dispatches + per-event split (the earlier app push analytics). */
  async analytics(days = 30): Promise<PushAnalytics> {
    const since = new Date(Date.now() - days * DAY_MS);
    const rows = await this.prisma.notificationDispatch.findMany({
      where: { channel: 'PUSH', createdAt: { gte: since }, status: { in: ['SENT', 'FAILED'] } },
      select: { createdAt: true, status: true, eventCode: true },
      take: 100_000,
    });
    return summariseDispatches(rows, days, new Date());
  }

  // ── devices ────────────────────────────────────────────────────────

  async devices(q: z.output<typeof PushDeviceListQuerySchema>): Promise<PushDevicePage> {
    const where: Prisma.PushDeviceWhereInput = {
      ...(q.platform ? { platform: q.platform } : {}),
      ...(q.q
        ? {
            user: {
              OR: [
                { name: { contains: q.q, mode: 'insensitive' } },
                { identifiers: { some: { value: { contains: q.q, mode: 'insensitive' } } } },
              ],
            },
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.pushDevice.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              identifiers: { select: { value: true }, orderBy: { isPrimary: 'desc' }, take: 1 },
            },
          },
        },
        orderBy: { lastSeenAt: 'desc' },
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
      this.prisma.pushDevice.count({ where }),
    ]);
    return {
      items: rows.map((d) => ({
        id: d.id,
        platform: d.platform,
        appVersion: d.appVersion,
        tokenPreview: `${d.token.slice(0, 6)}…${d.token.slice(-6)}`,
        lastSeenAt: d.lastSeenAt.toISOString(),
        createdAt: d.createdAt.toISOString(),
        disabled: d.disabledAt !== null,
        user: {
          id: d.user.id,
          name: d.user.name,
          contact: d.user.identifiers[0]?.value ?? null,
        },
      })),
      total,
      page: q.page,
      totalPages: Math.max(1, Math.ceil(total / q.limit)),
    };
  }

  async deleteDevice(actorId: string, id: string, reason?: string): Promise<void> {
    const d = await this.prisma.pushDevice.findUnique({
      where: { id },
      select: { userId: true, platform: true },
    });
    if (!d) throw new AppError('NOT_FOUND', 'Device not found');
    await this.prisma.pushDevice.delete({ where: { id } });
    await this.audit.record({
      action: 'push.device.deleted',
      entityType: 'PushDevice',
      entityId: id,
      actorUserId: actorId,
      before: d,
      reason: reason ?? null,
    });
  }

  /** Devices that stopped checking in (uninstall / signed out elsewhere) — FCM only reports some of them. */
  async prune(actorId: string, olderThanDays: number): Promise<{ deleted: number }> {
    const cutoff = new Date(Date.now() - olderThanDays * DAY_MS);
    const r = await this.prisma.pushDevice.deleteMany({ where: { lastSeenAt: { lt: cutoff } } });
    await this.audit.record({
      action: 'push.device.pruned',
      entityType: 'PushDevice',
      actorUserId: actorId,
      after: { olderThanDays, deleted: r.count },
    });
    return { deleted: r.count };
  }

  // ── composer helpers ───────────────────────────────────────────────

  async searchOrgs(q: string): Promise<PushTargetOption[]> {
    const term = q.trim();
    if (term.length < 2) return [];
    const orgs = await this.prisma.organization.findMany({
      where: { isInternal: false, displayName: { contains: term, mode: 'insensitive' } },
      select: {
        id: true,
        displayName: true,
        countryCode: true,
        memberships: { where: { status: 'ACTIVE' }, select: { userId: true } },
      },
      take: 10,
      orderBy: { displayName: 'asc' },
    });
    const userIds = [...new Set(orgs.flatMap((o) => o.memberships.map((m) => m.userId)))];
    const devs = await this.prisma.pushDevice.groupBy({
      by: ['userId'],
      where: { userId: { in: userIds }, disabledAt: null },
      _count: { _all: true },
    });
    const per = new Map(devs.map((d) => [d.userId, d._count._all]));
    return orgs.map((o) => ({
      id: o.id,
      label: o.displayName,
      hint: `${o.memberships.length} member(s) · ${o.countryCode}`,
      devices: o.memberships.reduce((n, m) => n + (per.get(m.userId) ?? 0), 0),
    }));
  }

  async searchUsers(q: string): Promise<PushTargetOption[]> {
    const term = q.trim();
    if (term.length < 2) return [];
    const users = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        OR: [
          { name: { contains: term, mode: 'insensitive' } },
          { identifiers: { some: { value: { contains: term, mode: 'insensitive' } } } },
        ],
      },
      select: {
        id: true,
        name: true,
        identifiers: { select: { value: true }, orderBy: { isPrimary: 'desc' }, take: 1 },
        _count: { select: { pushDevices: { where: { disabledAt: null } } } },
      },
      take: 10,
      orderBy: { createdAt: 'desc' },
    });
    return users.map((u) => ({
      id: u.id,
      label: u.name ?? u.identifiers[0]?.value ?? u.id,
      hint: u.identifiers[0]?.value ?? null,
      devices: u._count.pushDevices,
    }));
  }
}

/** Pure: bucket dispatch rows per UTC day (oldest first, zero-filled) and per event. */
export function summariseDispatches(
  rows: { createdAt: Date; status: string; eventCode: string }[],
  days: number,
  now: Date,
): PushAnalytics {
  const byDay = new Map<string, { sent: number; failed: number }>();
  for (let i = days - 1; i >= 0; i--)
    byDay.set(new Date(now.getTime() - i * DAY_MS).toISOString().slice(0, 10), {
      sent: 0,
      failed: 0,
    });
  const byEvent = new Map<string, { sent: number; failed: number }>();
  for (const r of rows) {
    const k = r.status === 'SENT' ? 'sent' : r.status === 'FAILED' ? 'failed' : null;
    if (!k) continue;
    const d = byDay.get(r.createdAt.toISOString().slice(0, 10));
    if (d) d[k]++;
    const e = byEvent.get(r.eventCode) ?? { sent: 0, failed: 0 };
    e[k]++;
    byEvent.set(r.eventCode, e);
  }
  return {
    days,
    byDay: [...byDay].map(([day, v]) => ({ day, ...v })),
    byEvent: [...byEvent]
      .map(([eventCode, v]) => ({ eventCode, ...v }))
      .sort((a, b) => b.sent + b.failed - (a.sent + a.failed)),
  };
}
