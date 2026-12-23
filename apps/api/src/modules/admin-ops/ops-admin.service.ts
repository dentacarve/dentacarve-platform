/**
 * Monitoring (FR-170..FR-173): error groups by fingerprint, job runs, health
 * summary, per-route latency; and the admin dashboard KPIs (cases by status,
 * SLA risk, revenue by day/currency, designer utilisation).
 */
import { Inject, Injectable } from '@nestjs/common';
import { type Prisma } from '@prisma/client';
import {
  type JobDto,
  type DashboardKpis,
  type ErrorEventDto,
  type ErrorGroupDto,
  type HealthSummary,
  type JobRunDto,
  type Paginated,
} from '@dd/shared';
import { latencySnapshot, latencyWindowStartedAt } from '../../common/latency';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PRISMA, type Db } from '../../db/prisma.module';
import { SettingsService } from '../config-centre/settings.service';
import { AuditService } from '../audit/audit.service';
import { AppError } from '../../common/app-error';
import { SCHEDULER, type Scheduler } from '../../infra/scheduler/scheduler';
import { DESIGNER_ACTIVE_STATUSES, PRODUCTION_STATUSES, slaRisk } from '../designers/sla';

const startedAt = Date.now();

@Injectable()
export class OpsAdminService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    @Inject(SCHEDULER) private readonly scheduler: Scheduler,
  ) {}

  async errorGroups(q: { since?: Date; source?: string; limit: number }): Promise<ErrorGroupDto[]> {
    const since = q.since ?? new Date(Date.now() - 7 * 86_400_000);
    const where: Prisma.ErrorEventWhereInput = {
      createdAt: { gte: since },
      ...(q.source ? { source: q.source.toUpperCase() } : {}),
    };
    const groups = await this.prisma.errorEvent.groupBy({
      by: ['fingerprint'],
      where,
      _count: { _all: true },
      _min: { createdAt: true },
      _max: { createdAt: true },
      orderBy: { _count: { fingerprint: 'desc' } },
      take: q.limit,
    });
    return Promise.all(
      groups.map(async (g) => {
        const last = await this.prisma.errorEvent.findFirst({
          where: { ...where, fingerprint: g.fingerprint },
          orderBy: { createdAt: 'desc' },
        });
        const users = await this.prisma.errorEvent.findMany({
          where: { ...where, fingerprint: g.fingerprint, userId: { not: null } },
          distinct: ['userId'],
          select: { userId: true },
        });
        return {
          fingerprint: g.fingerprint,
          source: last?.source ?? '',
          level: last?.level ?? 'error',
          message: last?.message ?? '',
          code: last?.code ?? null,
          route: last?.route ?? null,
          count: g._count._all,
          users: users.length,
          firstSeenAt: g._min.createdAt!.toISOString(),
          lastSeenAt: g._max.createdAt!.toISOString(),
          lastRequestId: last?.requestId ?? null,
          lastRelease: last?.release ?? null,
        };
      }),
    );
  }

  async errorEvents(fingerprint: string, limit = 50): Promise<ErrorEventDto[]> {
    const rows = await this.prisma.errorEvent.findMany({
      where: { fingerprint },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.map((e) => ({
      id: e.id,
      source: e.source,
      level: e.level,
      message: e.message,
      stack: e.stack,
      route: e.route,
      method: e.method,
      statusCode: e.statusCode,
      requestId: e.requestId,
      userId: e.userId,
      release: e.release,
      platform: e.platform,
      context: e.context ?? null,
      createdAt: e.createdAt.toISOString(),
    }));
  }

  /** Requeue a FAILED / DEAD job now (audited). 409 when a live job holds the same dedupe key. */
  async retryJob(
    actorId: string,
    id: string,
    body: { reason: string; resetAttempts: boolean },
  ): Promise<JobDto> {
    const job = await this.prisma.job.findUnique({ where: { id } });
    if (!job) throw new AppError('NOT_FOUND', 'Job not found');
    if (job.status !== 'FAILED' && job.status !== 'DEAD')
      throw new AppError(
        'CONFLICT',
        `Only FAILED or DEAD jobs can be retried (this one is ${job.status})`,
      );
    if (
      job.dedupeKey &&
      (await this.prisma.job.findFirst({
        where: { dedupeKey: job.dedupeKey, status: { in: ['QUEUED', 'RUNNING'] }, id: { not: id } },
        select: { id: true },
      }))
    )
      throw new AppError('CONFLICT', 'A newer job with the same key is already queued or running');
    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const r = await tx.job.updateMany({
        where: { id, status: { in: ['FAILED', 'DEAD'] } },
        data: {
          status: 'QUEUED',
          runAt: now,
          lockedBy: null,
          lockedUntil: null,
          completedAt: null,
          ...(body.resetAttempts
            ? { attempts: 0 }
            : { maxAttempts: Math.max(job.maxAttempts, job.attempts + 1) }),
        },
      });
      if (r.count !== 1)
        throw new AppError('CONFLICT', 'The job changed meanwhile — reload and try again');
      await this.audit.record(
        {
          action: 'job.retried',
          entityType: 'Job',
          entityId: id,
          actorUserId: actorId,
          before: {
            status: job.status,
            attempts: job.attempts,
            lastError: job.lastError?.slice(0, 500) ?? null,
          },
          after: { status: 'QUEUED', resetAttempts: body.resetAttempts },
          reason: body.reason,
        },
        tx,
      );
      return tx.job.findUniqueOrThrow({ where: { id } });
    });
    await this.scheduler.wake({
      at: now,
      types: [job.type],
      reason: 'job.retry',
      dedupeId: `retry:${id}:${now.getTime()}`,
    });
    return {
      id: updated.id,
      type: updated.type,
      status: updated.status,
      attempts: updated.attempts,
      maxAttempts: updated.maxAttempts,
      runAt: updated.runAt.toISOString(),
      lastError: updated.lastError,
      dedupeKey: updated.dedupeKey,
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async jobRuns(q: {
    jobType?: string;
    status?: string;
    cursor?: string;
    limit: number;
  }): Promise<Paginated<JobRunDto>> {
    const where: Prisma.JobRunWhereInput = {
      ...(q.jobType ? { jobType: q.jobType } : {}),
      ...(q.status ? { status: q.status } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.jobRun.findMany({
        where,
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        take: q.limit + 1,
        ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
      }),
      this.prisma.jobRun.count({ where }),
    ]);
    const page = rows.slice(0, q.limit);
    return {
      items: page.map((r) => ({
        id: r.id,
        jobId: r.jobId,
        jobType: r.jobType,
        cronName: r.cronName,
        status: r.status,
        attempt: r.attempt,
        error: r.error,
        durationMs: r.durationMs,
        startedAt: r.startedAt.toISOString(),
        finishedAt: r.finishedAt?.toISOString() ?? null,
      })),
      nextCursor: rows.length > q.limit ? page[page.length - 1]!.id : null,
      total,
    };
  }

  async health(): Promise<HealthSummary> {
    let dbStatus = 'ok';
    let dbMs: number | null = null;
    try {
      const t = Date.now();
      await this.prisma.$queryRaw`SELECT 1`;
      dbMs = Date.now() - t;
    } catch {
      dbStatus = 'down';
    }
    const day = new Date(Date.now() - 86_400_000);
    const [queued, running, dead, oldest, failed, errors] = await Promise.all([
      this.prisma.job.count({ where: { status: 'QUEUED' } }),
      this.prisma.job.count({ where: { status: 'RUNNING' } }),
      this.prisma.job.count({ where: { status: 'DEAD' } }),
      this.prisma.job.findFirst({
        where: { status: 'QUEUED', runAt: { lte: new Date() } },
        orderBy: { runAt: 'asc' },
        select: { runAt: true },
      }),
      this.prisma.jobRun.count({
        where: { status: { in: ['FAILED', 'DEAD'] }, startedAt: { gte: day } },
      }),
      this.prisma.errorEvent.count({ where: { createdAt: { gte: day } } }),
    ]);
    const c = this.config;
    const providers: HealthSummary['providers'] = {
      storage: {
        provider: c.STORAGE_DRIVER ?? (c.R2_ACCOUNT_ID ? 'r2' : c.S3_BUCKET ? 's3' : 'local'),
        configured:
          Boolean(c.R2_ACCOUNT_ID || c.S3_BUCKET) ||
          c.STORAGE_DRIVER === 'local' ||
          !c.isProduction,
      },
      payments: {
        provider: c.RAZORPAY_KEY_ID ? 'razorpay' : 'test',
        configured: Boolean(c.RAZORPAY_KEY_ID && c.RAZORPAY_KEY_SECRET),
      },
      webhooks: { provider: 'razorpay', configured: Boolean(c.RAZORPAY_WEBHOOK_SECRET) },
      email: {
        provider: c.EMAIL_PROVIDER ?? (c.RESEND_API_KEY ? 'resend' : 'log'),
        configured: Boolean(c.RESEND_API_KEY) || (c.EMAIL_PROVIDER === 'ses' && !!c.AWS_REGION),
      },
      sms: { provider: c.MSG91_AUTH_KEY ? 'msg91' : 'log', configured: Boolean(c.MSG91_AUTH_KEY) },
      push: {
        provider: c.FIREBASE_SERVICE_ACCOUNT_JSON ? 'fcm' : 'log',
        configured: Boolean(c.FIREBASE_SERVICE_ACCOUNT_JSON),
      },
      worker: {
        provider: c.WORKER_URL ? 'python-worker' : 'in-process',
        configured: Boolean(c.WORKER_URL),
      },
      scheduler: {
        provider: c.QSTASH_TOKEN ? 'qstash' : 'cron',
        configured: Boolean(c.QSTASH_TOKEN),
      },
      ota: {
        provider: 'expo-updates',
        configured: Boolean(c.EXPO_OTA_PRIVATE_KEY || c.EXPO_OTA_PRIVATE_KEY_PATH),
      },
    };
    const staleQueue = oldest && Date.now() - oldest.runAt.getTime() > 2 * 3_600_000;
    return {
      status: dbStatus !== 'ok' ? 'down' : staleQueue || dead > 0 ? 'degraded' : 'ok',
      version:
        process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? process.env.npm_package_version ?? 'dev',
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      db: { status: dbStatus, latencyMs: dbMs },
      providers,
      jobs: {
        queued,
        running,
        dead,
        oldestQueuedAt: oldest?.runAt.toISOString() ?? null,
        failedLast24h: failed,
      },
      errorsLast24h: errors,
      latency: latencySnapshot(),
      latencyWindowStartedAt: latencyWindowStartedAt.toISOString(),
    };
  }

  async dashboard(days: number): Promise<DashboardKpis> {
    const now = new Date();
    const since = new Date(now.getTime() - days * 86_400_000);
    const byStatus = await this.prisma.case.groupBy({ by: ['status'], _count: { _all: true } });
    const running = await this.prisma.case.findMany({
      where: { status: { in: PRODUCTION_STATUSES } },
      select: {
        slaDueAt: true,
        slaPausedAt: true,
        slaStoppedAt: true,
        slaBreached: true,
        createdAt: true,
        tier: { select: { durationMinutes: true } },
      },
    });
    const { atRiskRemainingBps } = await this.settings.get('sla.rules');
    const sla = { atRisk: 0, breached: 0, onTrack: 0, paused: 0 };
    for (const c of running) {
      const r = slaRisk(c, c.tier.durationMinutes, atRiskRemainingBps, now).risk;
      if (r === 'AT_RISK') sla.atRisk++;
      else if (r === 'BREACHED') sla.breached++;
      else if (r === 'PAUSED') sla.paused++;
      else sla.onTrack++;
    }
    const revenue = await this.prisma.$queryRaw<{ day: Date; currency: string; amount: bigint }[]>`
      SELECT date_trunc('day', "confirmedAt" AT TIME ZONE 'Asia/Kolkata') AS day, currency, SUM("amountMinor")::bigint AS amount
        FROM "Payment"
       WHERE status IN ('CAPTURED', 'REFUNDED') AND "confirmedAt" >= ${since}
       GROUP BY 1, 2 ORDER BY 1, 2`;
    const designers = await this.prisma.designerProfile.findMany({
      include: { user: { select: { name: true } } },
    });
    const active = await this.prisma.case.groupBy({
      by: ['assignedDesignerId'],
      where: { status: { in: DESIGNER_ACTIVE_STATUSES }, assignedDesignerId: { not: null } },
      _count: { _all: true },
    });
    const done = await this.prisma.qcReview.groupBy({
      by: ['designVersionId'],
      where: { result: 'PASS', createdAt: { gte: new Date(now.getTime() - 7 * 86_400_000) } },
    });
    const doneVersions = done.length
      ? await this.prisma.designVersion.findMany({
          where: { id: { in: done.map((d) => d.designVersionId) } },
          select: { designerId: true },
        })
      : [];
    return {
      generatedAt: now.toISOString(),
      casesByStatus: byStatus
        .map((s) => ({ status: s.status, count: (s._count as { _all: number })._all }))
        .sort((a, b) => b.count - a.count),
      sla,
      revenueByDay: revenue.map((r) => ({
        day: new Date(r.day).toISOString().slice(0, 10),
        currency: r.currency,
        amountMinor: Number(r.amount),
      })),
      pendingBankTransfers: await this.prisma.payment.count({
        where: { provider: 'BANK_TRANSFER', status: 'VERIFYING' },
      }),
      orphanedPayments: await this.prisma.payment.count({ where: { status: 'ORPHANED' } }),
      designerUtilisation: designers.map((d) => {
        const n = active.find((a) => a.assignedDesignerId === d.userId)?._count._all ?? 0;
        return {
          userId: d.userId,
          name: d.user.name,
          activeCases: n,
          maxActiveCases: d.maxActiveCases,
          utilisationBps: d.maxActiveCases > 0 ? Math.round((n * 10_000) / d.maxActiveCases) : 0,
          completedLast7d: doneVersions.filter((v) => v.designerId === d.userId).length,
        };
      }),
    };
  }
}
