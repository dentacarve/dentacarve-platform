/**
 * Protected previews (FR-090..FR-094, BR-01): the customer reviews a
 * watermarked, decimated copy of the design — never the final file.
 *
 * Pipeline (worker contract, see docs + workers/python):
 *  - a `preview.generate` Job is enqueued when the designer uploads a version;
 *  - with WORKER_URL set the job calls the Python worker (decimate, strip the
 *    fitting surface, watermark, GLB) through signed GET/PUT URLs;
 *  - without WORKER_URL it falls back to the in-process STL watermark copy
 *    (makePreviewStl) — local development and tests;
 *  - the result is stored as a PREVIEW_MESH CaseFile + Preview row. The
 *    version becomes PREVIEW_READY only when the case reaches
 *    PREVIEW_PROCESSING (after QC), so QC still gates what customers see.
 */
import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { type CaseFile, type DesignVersion } from '@prisma/client';
import { sha256Hex } from '../../common/crypto';
import { logger } from '../../common/logger';
import { PRISMA, type Db } from '../../db/prisma.module';
import { JOB_QUEUE, type JobQueue } from '../../infra/jobs/job-queue';
import { SCHEDULER, type Scheduler } from '../../infra/scheduler/scheduler';
import { buildStorageKey, STORAGE, type Storage } from '../../infra/storage/storage';
import { WorkerClient } from '../../infra/worker/worker-client';
import { makePreviewStl } from './stl';

const MAX_PREVIEW_SOURCE_BYTES = 64 * 1024 * 1024;
export const PREVIEW_JOB = 'preview.generate';
export const PREVIEW_DECIMATE_TO = 150_000;

export interface PreviewJobPayload {
  caseId: string;
  designVersionId: string;
}

type VersionWithFiles = DesignVersion & { files: CaseFile[] };

@Injectable()
export class PreviewService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @Inject(SCHEDULER) private readonly scheduler: Scheduler,
    private readonly worker: WorkerClient,
  ) {}

  get usesWorker(): boolean {
    return this.worker.isConfigured();
  }

  private source(v: VersionWithFiles): CaseFile | undefined {
    const ok = (f: CaseFile) => /\.(stl|ply|obj)$/i.test(f.storageKey);
    return (
      v.files.find((f) => f.kind === 'OUTPUT_RESTORATION' && ok(f)) ??
      v.files.find((f) => f.kind.startsWith('OUTPUT_') && ok(f))
    );
  }

  private async version(versionId: string): Promise<VersionWithFiles | null> {
    return this.prisma.designVersion.findUnique({
      where: { id: versionId },
      include: { files: { where: { deletedAt: null, uploadStatus: 'UPLOADED' } } },
    });
  }

  /** Enqueue the preview job for a new design version (dedupe per version). */
  async enqueue(caseId: string, designVersionId: string): Promise<void> {
    await this.queue.enqueue<PreviewJobPayload>(
      PREVIEW_JOB,
      { caseId, designVersionId },
      { dedupeKey: `preview:${designVersionId}`, maxAttempts: 5, priority: 5 },
    );
    if (this.usesWorker)
      await this.scheduler.wake({
        at: new Date(),
        types: [PREVIEW_JOB],
        reason: 'preview.generate',
        dedupeId: `preview-${designVersionId}`,
      });
  }

  /** True when a preview mesh exists (or the version has nothing 3D to preview). */
  async hasPreview(v: VersionWithFiles): Promise<boolean> {
    if (v.files.some((f) => f.kind === 'PREVIEW_MESH')) return true;
    return !this.source(v);
  }

  /**
   * Build the preview for one version (the job body). Idempotent: an existing
   * PREVIEW_MESH for the version short-circuits.
   */
  async build(
    designVersionId: string,
    jobId: string = randomUUID(),
    opts: { inProcess?: boolean } = {},
  ): Promise<'BUILT' | 'EXISTS' | 'NO_SOURCE'> {
    const v = await this.version(designVersionId);
    if (!v) return 'NO_SOURCE';
    if (v.files.some((f) => f.kind === 'PREVIEW_MESH')) return 'EXISTS';
    const src = this.source(v);
    if (!src) return 'NO_SOURCE';
    const c = await this.prisma.case.findUniqueOrThrow({
      where: { id: v.caseId },
      select: { reference: true, organizationId: true },
    });
    const versionLabel = `v${v.number}`;
    const id = randomUUID().replace(/-/g, '');
    if (this.usesWorker && !opts.inProcess) {
      const format = 'glb';
      const key = buildStorageKey({
        organizationId: c.organizationId,
        caseId: v.caseId,
        area: 'previews',
        fileId: id,
        extension: format,
      });
      const res = await this.worker.call('/api/preview', {
        jobId,
        caseRef: c.reference,
        versionLabel,
        input: {
          url: await this.storage.presignGet({ key: src.storageKey, expiresInSeconds: 3600 }),
          filename: src.displayName,
        },
        output: {
          uploadUrl: await this.storage.presignPut({
            key,
            contentType: 'model/gltf-binary',
            expiresInSeconds: 3600,
          }),
          key,
        },
        options: {
          decimateTo: PREVIEW_DECIMATE_TO,
          stripFittingSurface: true,
          watermarkText: `DENTAFORGE PREVIEW - ${c.reference} ${versionLabel}`,
          format,
        },
      });
      const out = res.output!;
      await this.store(v, src, {
        key,
        sizeBytes: out.bytes,
        sha256: out.sha256,
        format: out.format === 'stl' ? 'stl' : 'glb',
        meta: { worker: true, triangles: out.triangles ?? null, stats: res.stats ?? {} },
      });
      return 'BUILT';
    }
    if (Number(src.sizeBytes) > MAX_PREVIEW_SOURCE_BYTES || !/\.stl$/i.test(src.storageKey))
      return 'NO_SOURCE';
    const body = makePreviewStl(
      await this.storage.getObject(src.storageKey),
      `${c.reference} ${versionLabel}`,
    );
    const key = buildStorageKey({
      organizationId: c.organizationId,
      caseId: v.caseId,
      area: 'previews',
      fileId: id,
      extension: 'stl',
    });
    await this.storage.putObject(key, body, 'model/stl');
    await this.store(v, src, {
      key,
      sizeBytes: body.length,
      sha256: sha256Hex(body),
      format: 'stl',
      meta: { worker: false, perturbationMm: 0.05 },
    });
    return 'BUILT';
  }

  private async store(
    v: VersionWithFiles,
    src: CaseFile,
    out: {
      key: string;
      sizeBytes: number;
      sha256: string;
      format: 'stl' | 'glb';
      meta: Record<string, unknown>;
    },
  ): Promise<void> {
    const c = await this.prisma.case.findUniqueOrThrow({
      where: { id: v.caseId },
      select: { reference: true },
    });
    await this.prisma.$transaction(async (tx) => {
      await tx.caseFile.create({
        data: {
          caseId: v.caseId,
          designVersionId: v.id,
          kind: 'PREVIEW_MESH',
          storageKey: out.key,
          displayName: `${c.reference}_preview_v${v.number}.${out.format}`,
          contentType: out.format === 'glb' ? 'model/gltf-binary' : 'model/stl',
          sizeBytes: BigInt(out.sizeBytes),
          sha256: out.sha256,
          deidentified: true,
          isOriginal: false,
          derivedFromId: src.id,
          uploadStatus: 'UPLOADED',
          virusStatus: 'SKIPPED',
          processingStatus: 'READY',
          meta: {
            watermark: `${c.reference} v${v.number}`,
            format: out.format,
            ...out.meta,
          } as never,
        },
      });
      await tx.preview.create({
        data: {
          designVersionId: v.id,
          assetKeys: { mesh: out.key },
          protection: {
            watermark: true,
            format: out.format,
            decimateTo: out.format === 'glb' ? PREVIEW_DECIMATE_TO : null,
            stripFittingSurface: out.format === 'glb',
          },
          watermarkKey: out.key,
        },
      });
    });
  }

  /**
   * Called by the workflow in PREVIEW_PROCESSING. Returns true when the
   * newest version is review-ready (and marks it PREVIEW_READY). With the
   * worker, a missing preview is (re)enqueued and false is returned — the
   * job advances the case when it finishes. Without the worker the preview
   * is built inline (local fallback).
   */
  async generateForLatest(caseId: string): Promise<boolean> {
    const v = await this.prisma.designVersion.findFirst({
      where: { caseId, status: { in: ['SUBMITTED', 'QC_PASSED', 'PREVIEW_READY'] } },
      orderBy: { number: 'desc' },
      include: { files: { where: { deletedAt: null, uploadStatus: 'UPLOADED' } } },
    });
    if (!v) return false;
    if (v.status === 'PREVIEW_READY') return true;
    try {
      if (!(await this.hasPreview(v))) {
        if (this.usesWorker) {
          await this.enqueue(caseId, v.id);
          return false;
        }
        await this.build(v.id);
      }
      await this.prisma.designVersion.update({
        where: { id: v.id },
        data: { status: 'PREVIEW_READY' },
      });
      return true;
    } catch (e) {
      logger().event(
        'error',
        'preview generation failed',
        { caseId, versionId: v.id, error: (e as Error).message },
        'Preview',
      );
      return false;
    }
  }
}
