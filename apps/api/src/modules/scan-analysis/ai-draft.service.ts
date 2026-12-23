/**
 * AI first draft / prep package jobs. `ai.draft` {caseId} runs the provider
 * chosen by AI_DRAFT_PROVIDER when the case type is switched on in the `ai.draft`
 * setting — automatically after submit (autoOnSubmit) or when a designer asks.
 */
import { randomUUID } from 'node:crypto';
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import {
  type AiDraftDto,
  type AiPrecheck,
  type AiProviderInfo,
  ANALYZABLE_FILE_KINDS,
} from '@dd/shared';
import type { AiDraft, Prisma } from '@prisma/client';
import { AppError } from '../../common/app-error';
import { logger } from '../../common/logger';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PRISMA, type Db } from '../../db/prisma.module';
import { JOB_QUEUE, type JobQueue, PermanentJobError } from '../../infra/jobs/job-queue';
import { JobRunner } from '../../infra/jobs/job-runner';
import { SCHEDULER, type Scheduler } from '../../infra/scheduler/scheduler';
import { buildStorageKey, STORAGE, type Storage } from '../../infra/storage/storage';
import { WorkerClient } from '../../infra/worker/worker-client';
import { SettingsService } from '../config-centre/settings.service';
import {
  type AiDraftProvider,
  AUTOMATE_INFO,
  DENTBIRD_INFO,
  type DraftContext,
  type DraftResult,
  LOCAL_INFO,
  NoneProvider,
  PartnerAiStub,
} from './ai-draft.providers';
import type { ScanReport } from './basic-analyzer';
import { isAnalyzable, ScanAnalysisService } from './scan-analysis.service';

export const AI_DRAFT_JOB = 'ai.draft';

/** LOCAL_PREP: worker writes an oriented, cleaned STL per scan; report refreshed too. */
class LocalPrepProvider implements AiDraftProvider {
  readonly info = LOCAL_INFO;
  constructor(
    private readonly prisma: Db,
    private readonly storage: Storage,
    private readonly worker: WorkerClient,
    private readonly analyses: ScanAnalysisService,
  ) {}

  isConfigured(): boolean {
    return true;
  }

  async run(ctx: DraftContext): Promise<DraftResult> {
    if (!ctx.scans.length)
      return { status: 'SKIPPED', files: [], notes: ['No mesh scans on this case.'] };
    if (!this.worker.isConfigured())
      return {
        status: 'READY',
        files: [],
        notes: [
          'Worker not configured: pre-check report only, no oriented copies (set WORKER_URL).',
        ],
      };
    const files: DraftResult['files'] = [];
    const notes: string[] = [];
    for (const s of ctx.scans) {
      // Idempotent: one prep copy per source file.
      const existing = await this.prisma.caseFile.findFirst({
        where: { derivedFromId: s.id, kind: 'AI_PREP_SCAN', deletedAt: null },
      });
      if (existing) {
        files.push({
          fileId: existing.id,
          sourceFileId: s.id,
          name: existing.displayName,
          kind: s.kind,
          slot: s.slot,
        });
        continue;
      }
      const id = randomUUID().replace(/-/g, '');
      const key = buildStorageKey({
        organizationId: ctx.organizationId,
        caseId: ctx.caseId,
        area: 'working',
        fileId: id,
        extension: 'stl',
      });
      const { report, output } = await this.worker.analyze({
        jobId: `${ctx.jobId}-${s.id.slice(-6)}`,
        caseRef: ctx.caseRef,
        input: {
          url: await this.storage.presignGet({ key: s.storageKey, expiresInSeconds: 3600 }),
          filename: s.name,
        },
        output: {
          uploadUrl: await this.storage.presignPut({
            key,
            contentType: 'model/stl',
            expiresInSeconds: 3600,
          }),
          key,
        },
      });
      if (!output) throw new Error('worker returned no prep output');
      const r = report as unknown as ScanReport;
      const name = `${ctx.caseRef}_${(s.slot ?? s.kind).toLowerCase()}_prep.stl`;
      const f = await this.prisma.caseFile.create({
        data: {
          caseId: ctx.caseId,
          kind: 'AI_PREP_SCAN',
          slot: null,
          storageKey: key,
          displayName: name,
          contentType: 'model/stl',
          sizeBytes: BigInt(output.bytes),
          sha256: output.sha256,
          deidentified: true,
          isOriginal: false,
          derivedFromId: s.id,
          uploadStatus: 'UPLOADED',
          virusStatus: 'SKIPPED',
          processingStatus: 'READY',
          meta: {
            sourceSlot: s.slot,
            orientation: (r.orientation ?? null) as Prisma.InputJsonValue,
            jaw: r.jaw?.value ?? null,
            score: r.score,
          } as Prisma.InputJsonValue,
        },
      });
      const src = await this.prisma.caseFile.findUnique({
        where: { id: s.id },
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
      });
      if (src) await this.analyses.save(src as never, r, 'worker');
      files.push({ fileId: f.id, sourceFileId: s.id, name, kind: s.kind, slot: s.slot });
      if (r.issues?.some((i) => i.code === 'HOLES'))
        notes.push(`${name}: holes listed in the pre-check were left open (not filled).`);
    }
    notes.unshift(
      'Oriented to the occlusal plane (teeth +Z, anterior +Y), scaled to mm, debris and zero-area triangles removed.',
    );
    return { status: 'READY', files, notes };
  }
}

@Injectable()
export class AiDraftService implements OnModuleInit {
  private readonly providers: Record<string, AiDraftProvider>;

  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(STORAGE) storage: Storage,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @Inject(SCHEDULER) private readonly scheduler: Scheduler,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly runner: JobRunner,
    worker: WorkerClient,
    private readonly settings: SettingsService,
    private readonly analyses: ScanAnalysisService,
  ) {
    this.providers = {
      none: new NoneProvider(),
      local: new LocalPrepProvider(prisma, storage, worker, analyses),
      dentbird: new PartnerAiStub(
        DENTBIRD_INFO,
        Boolean(config.DENTBIRD_CLIENT_ID && config.DENTBIRD_CLIENT_SECRET),
        'Dentbird Open API needs a client id/secret and a contract for design-case transfer.',
      ),
      threeshape_automate: new PartnerAiStub(
        AUTOMATE_INFO,
        false,
        '3Shape Automate has no public API.',
      ),
    };
  }

  onModuleInit(): void {
    this.runner.register<{ caseId: string; requestedById?: string }>(AI_DRAFT_JOB, (p, ctx) =>
      this.run(p?.caseId, ctx.workerId),
    );
  }

  provider(): AiDraftProvider {
    return this.providers[this.config.AI_DRAFT_PROVIDER] ?? this.providers.local!;
  }

  listProviders(): AiProviderInfo[] {
    const active = this.provider().info.code;
    return Object.values(this.providers).map((p) => ({
      ...p.info,
      active: p.info.code === active,
    }));
  }

  async enabledFor(caseTypeCode: string): Promise<boolean> {
    const s = await this.settings.get('ai.draft');
    return s.enabled && this.provider().info.code !== 'NONE' && s.caseTypes[caseTypeCode] === true;
  }

  /** After submit: queue the draft when the case type is switched on. */
  async afterSubmit(caseId: string, caseTypeCode: string): Promise<void> {
    const s = await this.settings.get('ai.draft');
    if (!s.autoOnSubmit || !(await this.enabledFor(caseTypeCode))) return;
    await this.enqueue(caseId);
  }

  async enqueue(caseId: string, requestedById?: string): Promise<void> {
    await this.prisma.aiDraft.upsert({
      where: { caseId },
      create: {
        caseId,
        provider: this.provider().info.code,
        status: 'PENDING',
        requestedById: requestedById ?? null,
      },
      update: {
        status: 'PENDING',
        provider: this.provider().info.code,
        error: null,
        requestedById: requestedById ?? undefined,
      },
    });
    await this.queue.enqueue(
      AI_DRAFT_JOB,
      { caseId, requestedById },
      { dedupeKey: `ai-draft:${caseId}`, maxAttempts: 3, priority: 2 },
    );
    await this.scheduler.wake({
      at: new Date(),
      types: [AI_DRAFT_JOB],
      reason: AI_DRAFT_JOB,
      dedupeId: `ai-draft-${caseId}`,
    });
  }

  async run(caseId: string | undefined, jobId: string): Promise<unknown> {
    if (!caseId) throw new PermanentJobError('bad payload');
    const c = await this.prisma.case.findUnique({
      where: { id: caseId },
      select: {
        id: true,
        reference: true,
        organizationId: true,
        caseType: { select: { code: true } },
        teeth: { select: { fdi: true } },
      },
    });
    if (!c) throw new PermanentJobError('case not found');
    const scans = await this.prisma.caseFile.findMany({
      where: {
        caseId,
        deletedAt: null,
        uploadStatus: 'UPLOADED',
        isOriginal: true,
        kind: { in: [...ANALYZABLE_FILE_KINDS] },
      },
      orderBy: { createdAt: 'asc' },
    });
    const p = this.provider();
    await this.prisma.aiDraft.upsert({
      where: { caseId },
      create: { caseId, provider: p.info.code, status: 'RUNNING' },
      update: { status: 'RUNNING', provider: p.info.code },
    });
    let r: DraftResult;
    try {
      r = await p.run({
        caseId,
        caseRef: c.reference,
        caseTypeCode: c.caseType.code,
        organizationId: c.organizationId,
        teeth: c.teeth.map((t) => t.fdi),
        jobId,
        scans: scans
          .filter((f) => isAnalyzable(f.kind, f.storageKey))
          .map((f) => ({
            id: f.id,
            kind: f.kind,
            slot: f.slot,
            name: f.originalName ?? f.displayName,
            storageKey: f.storageKey,
          })),
      });
    } catch (e) {
      const msg = (e as Error).message.slice(0, 500);
      logger().event('warn', 'ai draft failed', { caseId, error: msg }, 'AiDraft');
      await this.prisma.aiDraft.update({
        where: { caseId },
        data: { status: e instanceof PermanentJobError ? 'FAILED' : 'PENDING', error: msg },
      });
      throw e;
    }
    await this.prisma.aiDraft.update({
      where: { caseId },
      data: {
        status: r.status,
        output: { files: r.files, notes: r.notes } as Prisma.InputJsonValue,
        externalRef: r.externalRef ?? null,
        error: r.error ?? null,
        completedAt: r.status === 'RUNNING' ? null : new Date(),
      },
    });
    return { result: r.status, files: r.files.length };
  }

  dto(d: AiDraft | null): AiDraftDto | null {
    if (!d) return null;
    const out = (d.output ?? {}) as { files?: AiDraftDto['files']; notes?: string[] };
    return {
      id: d.id,
      caseId: d.caseId,
      provider: d.provider,
      status: d.status as AiDraftDto['status'],
      files: out.files ?? [],
      notes: out.notes ?? [],
      error: d.error,
      updatedAt: d.updatedAt.toISOString(),
      completedAt: d.completedAt?.toISOString() ?? null,
    };
  }

  async precheck(caseId: string): Promise<AiPrecheck> {
    const c = await this.prisma.case.findUnique({
      where: { id: caseId },
      select: { caseType: { select: { code: true } } },
    });
    if (!c) throw new AppError('NOT_FOUND', 'Case not found');
    const [quality, draft] = await Promise.all([
      this.analyses.caseQuality(caseId, { withReport: true }),
      this.prisma.aiDraft.findUnique({ where: { caseId } }),
    ]);
    return {
      caseId,
      aiEnabledForCaseType: await this.enabledFor(c.caseType.code),
      provider: this.provider().info.code,
      quality,
      draft: this.dto(draft),
    };
  }
}
