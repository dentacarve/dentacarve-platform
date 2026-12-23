/**
 * Admin reports: on-screen (sync) for short ranges, CSV / PDF export, and
 * background runs through the Postgres job queue for heavy ranges.
 *
 * Ported from the earlier app lib/reports/queue.ts + app/(admin)/admin/reports
 * (enqueue -> QUEUED row, worker builds the file, READY/FAILED, soft-dedupe of
 * identical open requests, future-period guard, retention sweep that keeps the
 * row for audit). Improved: the shared JobQueue claims with leases instead of
 * the earlier app's unlocked "oldest QUEUED" pick, the file goes to private storage (not a
 * bytes column), links are short-lived signed URLs, and the requester is
 * notified (in-app + email) when it is ready.
 */
import { randomUUID } from 'node:crypto';
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import {
  type AdminReportType,
  AdminReportTypeSchema,
  type CreateReportRunRequest,
  CreateReportRunRequestSchema,
  rangeDays,
  REPORT_DEFINITIONS,
  type ReportDefinition,
  type ReportFormat,
  type ReportQuery,
  ReportQuerySchema,
  type ReportResult,
  type ReportRunDto,
  toIsoDay,
} from '@dd/shared';
import { type Prisma, type ReportRun } from '@prisma/client';
import { AppError } from '../../common/app-error';
import { PRISMA, type Db } from '../../db/prisma.module';
import { JOB_QUEUE, type JobQueue, PermanentJobError } from '../../infra/jobs/job-queue';
import { JobRunner } from '../../infra/jobs/job-runner';
import { SCHEDULER, type Scheduler } from '../../infra/scheduler/scheduler';
import { STORAGE, type Storage } from '../../infra/storage/storage';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../config-centre/settings.service';
import { CronService } from '../internal/cron.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ReportDataService } from './report-data.service';
import { renderReportPdf, reportToCsv } from './report-render';

/** jsonb reorders object keys, so compare with sorted keys. */
const stableKey = (v: unknown) =>
  JSON.stringify(Object.entries((v ?? {}) as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)));

export const REPORT_JOB = 'reports.generate';

export interface RenderedFile {
  body: Buffer;
  fileName: string;
  contentType: string;
}

const iso = (d: Date | null | undefined) => d?.toISOString() ?? null;

export function canSee(def: ReportDefinition, permissions: Set<string>): boolean {
  return def.permissions.some((p) => permissions.has(p));
}

export function fileNameFor(type: string, q: { from: string; to: string }, format: ReportFormat): string {
  return `dentacarve-${type.toLowerCase().replace(/_/g, '-')}-${q.from}_${q.to}.${format}`;
}

@Injectable()
export class ReportsService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @Inject(SCHEDULER) private readonly scheduler: Scheduler,
    private readonly runner: JobRunner,
    private readonly cron: CronService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly data: ReportDataService,
  ) {}

  onModuleInit(): void {
    this.runner.register<{ runId: string }>(REPORT_JOB, (p) => this.generate(p.runId));
    this.cron.register('reports.expire', async () => ({ expired: await this.expire() }));
  }

  // ── Definitions & permission ───────────────────────────────────────

  async definitions(permissions: Set<string>) {
    const cfg = await this.settings.get('reports.config');
    return {
      reports: REPORT_DEFINITIONS.filter((d) => canSee(d, permissions)),
      syncMaxDays: cfg.syncMaxDays,
      keepDays: cfg.keepDays,
    };
  }

  private definition(type: string, permissions: Set<string>): ReportDefinition {
    const parsed = AdminReportTypeSchema.safeParse(type);
    const def = parsed.success ? REPORT_DEFINITIONS.find((d) => d.type === parsed.data) : undefined;
    if (!def) throw new AppError('NOT_FOUND', `Unknown report ${type}`);
    if (!canSee(def, permissions))
      throw new AppError('FORBIDDEN', `You need ${def.permissions.join(' or ')} for this report`);
    return def;
  }

  private validateRange(q: ReportQuery, now = new Date()): void {
    if (q.from > toIsoDay(now))
      throw new AppError('VALIDATION_FAILED', "Can't report on a period that hasn't started");
  }

  // ── Sync (on screen / direct export) ───────────────────────────────

  async view(type: string, query: ReportQuery, permissions: Set<string>): Promise<ReportResult> {
    const def = this.definition(type, permissions);
    this.validateRange(query);
    const cfg = await this.settings.get('reports.config');
    const days = rangeDays(query.from, query.to);
    if (days > cfg.syncMaxDays)
      throw new AppError(
        'UNPROCESSABLE',
        `Ranges over ${cfg.syncMaxDays} days run in the background — use "Run in background" and we'll email you when it's ready.`,
        { reason: 'REPORT_TOO_LARGE', days, syncMaxDays: cfg.syncMaxDays },
      );
    return this.data.build(def.type, query, { maxRows: cfg.maxRowsOnScreen });
  }

  async export(
    type: string,
    query: ReportQuery,
    format: ReportFormat,
    permissions: Set<string>,
    actorUserId: string,
  ): Promise<RenderedFile> {
    const result = await this.view(type, query, permissions);
    const file = await this.render(result, format);
    await this.audit.record({
      action: 'report.exported',
      entityType: 'Report',
      entityId: result.type,
      actorUserId,
      after: { ...query, format },
    });
    return file;
  }

  async render(result: ReportResult, format: ReportFormat): Promise<RenderedFile> {
    const fileName = fileNameFor(result.type, result, format);
    if (format === 'csv') return { body: reportToCsv(result), fileName, contentType: 'text/csv; charset=utf-8' };
    const body = await renderReportPdf(result, {
      kind: 'Admin report',
      footer: 'DentaCarve · Confidential — internal use',
    });
    return { body, fileName, contentType: 'application/pdf' };
  }

  // ── Background runs ────────────────────────────────────────────────

  private async dto(r: ReportRun, names?: Map<string, string | null>): Promise<ReportRunDto> {
    const p = r.params as { from: string; to: string; groupBy: ReportQuery['groupBy']; currency?: string };
    let downloadUrl: string | null = null;
    if (r.status === 'READY' && r.storageKey && r.expiresAt && r.expiresAt > new Date()) {
      const { linkMinutes } = await this.settings.get('reports.config');
      downloadUrl = await this.storage.presignGet({
        key: r.storageKey,
        expiresInSeconds: linkMinutes * 60,
        downloadFileName: r.fileName ?? undefined,
      });
    }
    return {
      id: r.id,
      type: r.type,
      format: r.format as ReportFormat,
      from: p.from,
      to: p.to,
      groupBy: p.groupBy,
      currency: p.currency ?? null,
      status: r.status as ReportRunDto['status'],
      requestedById: r.requestedById,
      requestedByName: names?.get(r.requestedById) ?? null,
      emailWhenReady: r.emailWhenReady,
      createdAt: r.createdAt.toISOString(),
      startedAt: iso(r.startedAt),
      completedAt: iso(r.completedAt),
      expiresAt: iso(r.expiresAt),
      sizeBytes: r.sizeBytes,
      fileName: r.fileName,
      downloadUrl,
      error: r.error,
    };
  }

  async createRun(
    body: CreateReportRunRequest,
    permissions: Set<string>,
    userId: string,
  ): Promise<ReportRunDto> {
    const req = CreateReportRunRequestSchema.parse(body);
    const def = this.definition(req.type, permissions);
    const query = ReportQuerySchema.parse({
      from: req.from,
      to: req.to,
      groupBy: req.groupBy,
      currency: req.currency,
    });
    this.validateRange(query);
    const params = { from: query.from, to: query.to, groupBy: query.groupBy, ...(query.currency ? { currency: query.currency } : {}) };
    // Soft-dedupe (the earlier app): an identical open request by the same person returns the existing run.
    const open = await this.prisma.reportRun.findMany({
      where: { requestedById: userId, type: def.type, format: req.format, status: { in: ['QUEUED', 'RUNNING'] } },
    });
    const same = open.find((r) => stableKey(r.params) === stableKey(params));
    if (same) return this.dto(same);
    const cfg = await this.settings.get('reports.config');
    const today = await this.prisma.reportRun.count({
      where: { requestedById: userId, createdAt: { gte: new Date(Date.now() - 86_400_000) } },
    });
    if (today >= cfg.maxRunsPerDay)
      throw new AppError('RATE_LIMITED', `You can start ${cfg.maxRunsPerDay} report runs a day.`, undefined, 3600);
    const run = await this.prisma.reportRun.create({
      data: {
        type: def.type,
        format: req.format,
        params: params as Prisma.InputJsonValue,
        requestedById: userId,
        emailWhenReady: req.emailWhenReady,
      },
    });
    await this.queue.enqueue(REPORT_JOB, { runId: run.id }, { dedupeKey: `report:${run.id}`, maxAttempts: 3 });
    await this.scheduler.wake({ at: new Date(), types: [REPORT_JOB], reason: 'reports.run', dedupeId: `report-${run.id}` });
    await this.audit.record({
      action: 'report.run.requested',
      entityType: 'ReportRun',
      entityId: run.id,
      actorUserId: userId,
      after: { type: def.type, format: req.format, ...params },
    });
    return this.dto(run);
  }

  async listRuns(userId: string, permissions: Set<string>, mine: boolean, limit: number): Promise<ReportRunDto[]> {
    const visible = REPORT_DEFINITIONS.filter((d) => canSee(d, permissions)).map((d) => d.type);
    const rows = await this.prisma.reportRun.findMany({
      where: { type: { in: visible }, ...(mine ? { requestedById: userId } : {}) },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    const users = await this.prisma.user.findMany({
      where: { id: { in: [...new Set(rows.map((r) => r.requestedById))] } },
      select: { id: true, name: true },
    });
    const names = new Map(users.map((u) => [u.id, u.name]));
    return Promise.all(rows.map((r) => this.dto(r, names)));
  }

  async getRun(id: string, permissions: Set<string>): Promise<ReportRunDto> {
    const r = await this.prisma.reportRun.findUnique({ where: { id } });
    if (!r) throw new AppError('NOT_FOUND', 'Report run not found');
    this.definition(r.type, permissions);
    return this.dto(r);
  }

  /** Job handler: build -> render -> private storage -> READY -> notify. */
  async generate(runId: string): Promise<{ sizeBytes: number } | { skipped: string }> {
    const run = await this.prisma.reportRun.findUnique({ where: { id: runId } });
    if (!run) throw new PermanentJobError(`Report run ${runId} not found`);
    if (run.status === 'READY' || run.status === 'EXPIRED') return { skipped: run.status };
    const type = AdminReportTypeSchema.safeParse(run.type);
    const query = ReportQuerySchema.safeParse(run.params);
    if (!type.success || !query.success) {
      await this.prisma.reportRun.update({
        where: { id: runId },
        data: { status: 'FAILED', error: 'Invalid report parameters', completedAt: new Date() },
      });
      throw new PermanentJobError('Invalid report parameters');
    }
    await this.prisma.reportRun.update({
      where: { id: runId },
      data: { status: 'RUNNING', startedAt: new Date(), error: null },
    });
    try {
      const result = await this.data.build(type.data, query.data, { maxRows: Number.MAX_SAFE_INTEGER });
      const file = await this.render(result, run.format as ReportFormat);
      const key = `exports/reports/${run.id}-${randomUUID().slice(0, 8)}.${run.format}`;
      await this.storage.putObject(key, file.body, file.contentType);
      const { keepDays } = await this.settings.get('reports.config');
      const expiresAt = new Date(Date.now() + keepDays * 86_400_000);
      await this.prisma.reportRun.update({
        where: { id: runId },
        data: {
          status: 'READY',
          storageKey: key,
          fileName: file.fileName,
          sizeBytes: file.body.length,
          completedAt: new Date(),
          expiresAt,
        },
      });
      if (run.emailWhenReady) {
        const def = REPORT_DEFINITIONS.find((d) => d.type === type.data)!;
        await this.notifications.notifyUsers([run.requestedById], 'REPORT_READY', {
          reportTitle: def.title,
          period: `${query.data.from} – ${query.data.to}`,
          expiresAt: expiresAt.toISOString().slice(0, 10),
        });
      }
      return { sizeBytes: file.body.length };
    } catch (e) {
      // Leave it retryable; the final failure is visible on the row.
      await this.prisma.reportRun.update({
        where: { id: runId },
        data: { status: 'FAILED', error: (e as Error).message.slice(0, 500), completedAt: new Date() },
      });
      throw e;
    }
  }

  /** Retention (the earlier app expireOldReports): delete the file, keep the row as EXPIRED for audit. */
  async expire(now = new Date()): Promise<number> {
    const due = await this.prisma.reportRun.findMany({
      where: { status: 'READY', expiresAt: { lt: now } },
      select: { id: true, storageKey: true },
      take: 500,
    });
    for (const r of due) {
      if (r.storageKey) await this.storage.delete(r.storageKey).catch(() => undefined);
      await this.prisma.reportRun.update({
        where: { id: r.id },
        data: { status: 'EXPIRED', storageKey: null },
      });
    }
    return due.length;
  }
}

export type { AdminReportType };
