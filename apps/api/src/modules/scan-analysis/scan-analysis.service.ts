/**
 * Scan pre-check pipeline (Phase 4: integrations-ai).
 *
 *   upload completes (or a scanner import lands) → enqueue `scan.analyze` {fileId}
 *   job: worker POST /api/analyze (full geometry: holes, jaw, orientation, tooth
 *        regions) — or the in-process basic STL analyser when no worker is set /
 *        reachable outside production → ScanAnalysis row with score, verdict
 *        (admin thresholds `scans.quality`), suggested case type and designer minutes
 *        (`ai.routing`).
 *   submit: assertSubmittable() refuses when the admin turned blockSubmit on and a
 *        scan is BLOCK; otherwise the customer only sees warnings.
 */
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import {
  ANALYZABLE_FILE_KINDS,
  type CaseScanQuality,
  type ScanAnalysisDto,
  type ScanIssue,
  type ScanVerdict,
} from '@dd/shared';
import type { CaseFile, Prisma, ScanAnalysis } from '@prisma/client';
import { AppError } from '../../common/app-error';
import { logger } from '../../common/logger';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PRISMA, type Db } from '../../db/prisma.module';
import { JOB_QUEUE, type JobQueue, PermanentJobError } from '../../infra/jobs/job-queue';
import { JobRunner } from '../../infra/jobs/job-runner';
import { SCHEDULER, type Scheduler } from '../../infra/scheduler/scheduler';
import { extensionOf, STORAGE, type Storage } from '../../infra/storage/storage';
import { WorkerClient } from '../../infra/worker/worker-client';
import { SettingsService } from '../config-centre/settings.service';
import { analyzeStl, type ScanReport } from './basic-analyzer';
import {
  estimateDesignerMinutes,
  type ReportLike,
  suggestCaseType,
  summaryFor,
  verdictFor,
  worstVerdict,
} from './routing';

export const SCAN_ANALYZE_JOB = 'scan.analyze';
const MESH_EXT = ['stl', 'ply', 'obj', 'zip'];
/** In-process fallback reads the whole file; keep it to modest sizes. */
const IN_PROCESS_MAX_BYTES = 150 * 1024 * 1024;

type FileRow = CaseFile & {
  case: {
    organizationId: string;
    reference: string;
    caseType: { code: string };
    teeth: { fdi: number }[];
  };
};

export function isAnalyzable(kind: string, name: string): boolean {
  return (
    ANALYZABLE_FILE_KINDS.includes(kind as never) && MESH_EXT.includes(extensionOf(name) ?? '')
  );
}

@Injectable()
export class ScanAnalysisService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @Inject(SCHEDULER) private readonly scheduler: Scheduler,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly runner: JobRunner,
    private readonly worker: WorkerClient,
    private readonly settings: SettingsService,
  ) {}

  onModuleInit(): void {
    this.runner.register<{ fileId: string }>(SCAN_ANALYZE_JOB, (p, ctx) =>
      this.run(p?.fileId, ctx.workerId, ctx.attempt),
    );
  }

  /** Called after an input upload completes. No-op for non-mesh files or when switched off. */
  async afterUpload(
    fileId: string,
    kind: string,
    name: string,
    organizationId: string,
  ): Promise<void> {
    if (!isAnalyzable(kind, name)) return;
    const q = await this.settings.get('scans.quality', { ORGANIZATION: organizationId });
    if (!q.analyzeOnUpload) return;
    await this.enqueue(fileId);
  }

  async enqueue(fileId: string, caseId?: string): Promise<void> {
    const cid =
      caseId ??
      (
        await this.prisma.caseFile.findUniqueOrThrow({
          where: { id: fileId },
          select: { caseId: true },
        })
      ).caseId;
    await this.prisma.scanAnalysis.upsert({
      where: { fileId },
      create: { fileId, caseId: cid, status: 'PENDING' },
      update: { status: 'PENDING', error: null },
    });
    await this.queue.enqueue(
      SCAN_ANALYZE_JOB,
      { fileId },
      { dedupeKey: `scan:${fileId}`, maxAttempts: 4, priority: 3 },
    );
    await this.scheduler.wake({
      at: new Date(),
      types: [SCAN_ANALYZE_JOB],
      reason: SCAN_ANALYZE_JOB,
      dedupeId: `scan-${fileId}`,
    });
  }

  private async load(fileId: string): Promise<FileRow | null> {
    return this.prisma.caseFile.findUnique({
      where: { id: fileId },
      include: {
        case: {
          select: {
            organizationId: true,
            reference: true,
            caseType: { select: { code: true } },
            teeth: { select: { fdi: true } },
          },
        },
      },
    }) as Promise<FileRow | null>;
  }

  /** Report for one stored file: worker first, in-process basic analyser as fallback. */
  async analyzeFile(
    f: FileRow,
    jobId: string,
    attempt: number,
  ): Promise<{ report: ScanReport; engine: string }> {
    const name = f.originalName ?? f.displayName;
    if (this.worker.isConfigured()) {
      try {
        const { report } = await this.worker.analyze({
          jobId,
          caseRef: f.case.reference,
          input: {
            url: await this.storage.presignGet({ key: f.storageKey, expiresInSeconds: 3600 }),
            filename: name,
          },
        });
        return { report: report as unknown as ScanReport, engine: 'worker' };
      } catch (e) {
        const msg = (e as Error).message;
        // Older worker without /api/analyze, or the worker isn't running in dev → basic analyser.
        const fallback =
          /NOT_FOUND|404/.test(msg) ||
          (!this.config.isProduction && /worker unreachable/.test(msg) && attempt >= 2);
        if (!fallback) throw e;
        logger().event(
          'warn',
          'scan analysis: worker unavailable, in-process fallback',
          { fileId: f.id },
          'ScanAnalysis',
        );
      }
    }
    if (extensionOf(f.storageKey) !== 'stl')
      throw new PermanentJobError('SKIPPED: only STL can be checked without the worker');
    if (Number(f.sizeBytes) > IN_PROCESS_MAX_BYTES)
      throw new PermanentJobError('SKIPPED: file too large for the in-process check');
    const buf = await this.storage.getObject(f.storageKey);
    try {
      return { report: analyzeStl(buf, name), engine: 'in-process' };
    } catch (e) {
      throw new PermanentJobError(`invalid mesh: ${(e as Error).message}`);
    }
  }

  async run(fileId: string | undefined, jobId: string, attempt = 1): Promise<unknown> {
    if (!fileId) throw new PermanentJobError('bad payload');
    const f = await this.load(fileId);
    if (!f || f.deletedAt) {
      await this.prisma.scanAnalysis.deleteMany({ where: { fileId: fileId } });
      return { result: 'FILE_GONE' };
    }
    await this.prisma.scanAnalysis.upsert({
      where: { fileId },
      create: { fileId, caseId: f.caseId, status: 'RUNNING' },
      update: { status: 'RUNNING' },
    });
    let res: { report: ScanReport; engine: string };
    try {
      res = await this.analyzeFile(f, jobId, attempt);
    } catch (e) {
      const msg = (e as Error).message;
      const permanent = e instanceof PermanentJobError;
      if (permanent)
        await this.prisma.scanAnalysis.update({
          where: { fileId },
          data: {
            status: msg.startsWith('SKIPPED') ? 'SKIPPED' : 'FAILED',
            error: msg.replace(/^SKIPPED: /, '').slice(0, 500),
            completedAt: new Date(),
          },
        });
      else
        await this.prisma.scanAnalysis.update({
          where: { fileId },
          // Last attempt (maxAttempts 4): give up visibly instead of "pending" forever.
          data:
            attempt >= 4
              ? { status: 'FAILED', error: msg.slice(0, 500), completedAt: new Date() }
              : { status: 'PENDING', error: msg.slice(0, 500) },
        });
      throw e;
    }
    await this.save(f, res.report, res.engine);
    return { result: 'DONE', score: res.report.score };
  }

  /** Persist a report (also used by the AI prep provider, which re-analyses). */
  async save(f: FileRow, report: ScanReport, engine: string): Promise<ScanAnalysis> {
    const q = await this.settings.get('scans.quality', { ORGANIZATION: f.case.organizationId });
    const routing = await this.settings.get('ai.routing');
    const verdict = verdictFor(report, q);
    const suggested = suggestCaseType(report, f.case.caseType.code, f.case.teeth.length);
    const minutes = estimateDesignerMinutes(
      suggested,
      Math.max(1, f.case.teeth.length),
      [report],
      routing,
      q.warnBelowScore,
    );
    const data = {
      status: 'DONE',
      engine,
      score: report.score,
      verdict,
      jaw: report.jaw?.value ?? 'UNKNOWN',
      toothRegions: report.toothRegions ?? null,
      summary: report.summary,
      issues: report.issues as unknown as Prisma.InputJsonValue,
      report: report as unknown as Prisma.InputJsonValue,
      suggestedCaseTypeCode: suggested,
      estimatedDesignerMinutes: minutes,
      error: null,
      completedAt: new Date(),
    };
    return this.prisma.scanAnalysis.upsert({
      where: { fileId: f.id },
      create: { fileId: f.id, caseId: f.caseId, ...data },
      update: data,
    });
  }

  private dto(a: ScanAnalysis | null, f: CaseFile, withReport: boolean): ScanAnalysisDto {
    return {
      id: a?.id ?? `pending-${f.id}`,
      fileId: f.id,
      fileName: f.displayName,
      slot: f.slot,
      kind: f.kind,
      status: (a?.status ?? 'PENDING') as ScanAnalysisDto['status'],
      engine: a?.engine ?? null,
      score: a?.score ?? null,
      verdict: (a?.verdict as ScanVerdict | null) ?? null,
      jaw: (a?.jaw as ScanAnalysisDto['jaw']) ?? null,
      toothRegions: a?.toothRegions ?? null,
      summary: a
        ? (summaryFor(a.verdict as ScanVerdict | null, (a.issues as ScanIssue[] | null) ?? []) ??
          a.summary)
        : null,
      issues: ((a?.issues as ScanIssue[] | null) ?? []).map(
        ({ code, severity, message, data }) => ({
          code,
          severity,
          message,
          ...(data ? { data } : {}),
        }),
      ),
      ...(withReport ? { report: (a?.report as Record<string, unknown> | null) ?? null } : {}),
      suggestedCaseTypeCode: a?.suggestedCaseTypeCode ?? null,
      estimatedDesignerMinutes: a?.estimatedDesignerMinutes ?? null,
      error: a?.error ?? null,
      updatedAt: (a?.updatedAt ?? f.updatedAt).toISOString(),
    };
  }

  /** Customer / designer view of every analysable input scan on the case. */
  async caseQuality(caseId: string, opts: { withReport?: boolean } = {}): Promise<CaseScanQuality> {
    const c = await this.prisma.case.findUnique({
      where: { id: caseId },
      select: {
        id: true,
        organizationId: true,
        caseType: { select: { code: true } },
        teeth: { select: { fdi: true } },
      },
    });
    if (!c) throw new AppError('NOT_FOUND', 'Case not found');
    const files = await this.prisma.caseFile.findMany({
      where: {
        caseId,
        deletedAt: null,
        uploadStatus: 'UPLOADED',
        isOriginal: true,
        kind: { in: [...ANALYZABLE_FILE_KINDS] },
      },
      include: { scanAnalysis: true },
      orderBy: { createdAt: 'asc' },
    });
    const meshes = files.filter((f) => isAnalyzable(f.kind, f.storageKey));
    const q = await this.settings.get('scans.quality', { ORGANIZATION: c.organizationId });
    const routing = await this.settings.get('ai.routing');
    // Verdicts are re-derived from the stored score/issues so threshold changes apply at once.
    const items = meshes.map((f) => {
      const d = this.dto(f.scanAnalysis, f, !!opts.withReport);
      if (d.status !== 'DONE' || d.score === null) return d;
      const verdict = verdictFor({ score: d.score, issues: d.issues }, q);
      return { ...d, verdict, summary: summaryFor(verdict, d.issues) ?? d.summary };
    });
    const done = meshes
      .filter((f) => f.scanAnalysis?.status === 'DONE')
      .map((f) => f.scanAnalysis!);
    const verdict = worstVerdict(
      items.filter((i) => i.status === 'DONE' && i.verdict).map((i) => i.verdict as ScanVerdict),
    );
    const reports = done.map((a) => a.report as unknown as ReportLike).filter(Boolean);
    return {
      caseId,
      verdict,
      pending: items.some((i) => i.status === 'PENDING' || i.status === 'RUNNING'),
      submitBlocked: q.blockSubmit && verdict === 'BLOCK',
      thresholds: {
        warnBelowScore: q.warnBelowScore,
        blockBelowScore: q.blockBelowScore,
        blockSubmit: q.blockSubmit,
      },
      files: items,
      suggestedCaseTypeCode: reports.length
        ? suggestCaseType(reports[0]!, c.caseType.code, c.teeth.length)
        : null,
      estimatedDesignerMinutes: reports.length
        ? estimateDesignerMinutes(
            c.caseType.code,
            Math.max(1, c.teeth.length),
            reports,
            routing,
            q.warnBelowScore,
          )
        : null,
    };
  }

  /** Submit gate: only blocks when the admin enabled blockSubmit (default: warn only). */
  async assertSubmittable(caseId: string): Promise<void> {
    const q = await this.caseQuality(caseId);
    if (!q.submitBlocked) return;
    const bad = q.files.filter((f) => f.verdict === 'BLOCK');
    throw new AppError(
      'UNPROCESSABLE',
      `Scan quality is too low to submit: ${bad.map((f) => `${f.fileName} (${f.score}/100)`).join(', ')}. ${bad[0]?.summary ?? ''}`.trim(),
      {
        scanQuality: bad.map((f) => ({
          fileId: f.fileId,
          score: f.score,
          issues: f.issues.map((i) => i.message),
        })),
      },
    );
  }

  /** Re-run on demand (customer after replacing nothing / designer). */
  async rerun(caseId: string): Promise<CaseScanQuality> {
    const files = await this.prisma.caseFile.findMany({
      where: {
        caseId,
        deletedAt: null,
        uploadStatus: 'UPLOADED',
        isOriginal: true,
        kind: { in: [...ANALYZABLE_FILE_KINDS] },
      },
      select: { id: true, kind: true, storageKey: true },
    });
    for (const f of files) if (isAnalyzable(f.kind, f.storageKey)) await this.enqueue(f.id, caseId);
    return this.caseQuality(caseId);
  }
}
