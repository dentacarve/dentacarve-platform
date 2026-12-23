/**
 * Job handlers for the worker pipeline (API side of the worker contract):
 *  - preview.generate  {caseId, designVersionId}: build the protected preview
 *    (worker or in-process fallback), then advance a case waiting in
 *    PREVIEW_PROCESSING;
 *  - dicom.deidentify  {fileId}: strip patient tags from a CBCT DICOM / ZIP
 *    of DICOM into a de-identified working copy (worker only; without a
 *    worker the original stays restricted and is flagged).
 * Retries + backoff come from the JobQueue; PermanentJobError = no retry.
 */
import { randomUUID } from 'node:crypto';
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { logger } from '../../common/logger';
import { APP_CONFIG, type AppConfig } from '../../config/config.module';
import { PRISMA, type Db } from '../../db/prisma.module';
import { JOB_QUEUE, type JobQueue, PermanentJobError } from '../../infra/jobs/job-queue';
import { JobRunner } from '../../infra/jobs/job-runner';
import { SCHEDULER, type Scheduler } from '../../infra/scheduler/scheduler';
import { buildStorageKey, extensionOf, STORAGE, type Storage } from '../../infra/storage/storage';
import { WorkerClient } from '../../infra/worker/worker-client';
import { PREVIEW_JOB, type PreviewJobPayload, PreviewService } from '../cases/preview.service';
import { WorkflowService } from '../cases/workflow.service';

export const DICOM_JOB = 'dicom.deidentify';

export interface DicomJobPayload {
  fileId: string;
}

/** DCM file, CBCT slot file, or a ZIP whose listing mentions .dcm / DICOMDIR. */
export function looksLikeDicom(kind: string, fileName: string, head?: Buffer): boolean {
  const ext = extensionOf(fileName);
  if (ext === 'dcm' || ext === 'dicom') return true;
  if (kind === 'CBCT_DICOM') return true;
  if (ext === 'zip' && head) {
    const s = head.toString('latin1');
    return /\.dcm\b/i.test(s) || s.includes('DICOMDIR');
  }
  return false;
}

@Injectable()
export class ProcessingService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    @Inject(JOB_QUEUE) private readonly queue: JobQueue,
    @Inject(SCHEDULER) private readonly scheduler: Scheduler,
    private readonly runner: JobRunner,
    private readonly worker: WorkerClient,
    private readonly previews: PreviewService,
    private readonly workflow: WorkflowService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  onModuleInit(): void {
    this.runner.register<PreviewJobPayload>(PREVIEW_JOB, (p, ctx) =>
      this.preview(p, ctx.workerId, ctx.attempt),
    );
    this.runner.register<DicomJobPayload>(DICOM_JOB, (p, ctx) => this.deidentify(p, ctx.workerId));
  }

  async preview(p: PreviewJobPayload, jobId: string, attempt = 1): Promise<unknown> {
    if (!p?.caseId || !p.designVersionId) throw new PermanentJobError('bad payload');
    let result: Awaited<ReturnType<PreviewService['build']>>;
    try {
      result = await this.previews.build(p.designVersionId, `${jobId}-${randomUUID().slice(0, 8)}`);
    } catch (e) {
      // Dev convenience: WORKER_URL set (sample .env) but the worker isn't running ->
      // after a few tries use the in-process STL preview so the case isn't stuck.
      if (
        !this.config.isProduction &&
        attempt >= 3 &&
        /worker unreachable/.test((e as Error).message)
      ) {
        logger().event(
          'warn',
          'worker unreachable: in-process preview fallback',
          { designVersionId: p.designVersionId },
          'Processing',
        );
        result = await this.previews.build(p.designVersionId, jobId, { inProcess: true });
      } else throw e;
    }
    const c = await this.prisma.case.findUnique({
      where: { id: p.caseId },
      select: { status: true },
    });
    if (c?.status === 'PREVIEW_PROCESSING') await this.workflow.autoAdvance(p.caseId);
    return { result };
  }

  async enqueueDicom(fileId: string): Promise<void> {
    await this.queue.enqueue<DicomJobPayload>(
      DICOM_JOB,
      { fileId },
      { dedupeKey: `dicom:${fileId}`, maxAttempts: 5 },
    );
    if (this.worker.isConfigured())
      await this.scheduler.wake({
        at: new Date(),
        types: [DICOM_JOB],
        reason: DICOM_JOB,
        dedupeId: `dicom-${fileId}`,
      });
  }

  async deidentify(p: DicomJobPayload, jobId: string): Promise<unknown> {
    const f = await this.prisma.caseFile.findUnique({
      where: { id: p?.fileId ?? '' },
      include: { case: { select: { reference: true, organizationId: true } } },
    });
    if (!f || f.deletedAt) throw new PermanentJobError('file not found');
    const done = await this.prisma.caseFile.findFirst({
      where: { derivedFromId: f.id, deidentified: true, deletedAt: null },
    });
    if (done) return { result: 'EXISTS', fileId: done.id };
    if (!this.worker.isConfigured()) {
      await this.prisma.caseFile.update({
        where: { id: f.id },
        data: {
          processingStatus: 'READY',
          meta: { ...((f.meta as object) ?? {}), deidentify: 'PENDING_WORKER' },
        },
      });
      logger().event(
        'warn',
        'DICOM kept restricted: no WORKER_URL',
        { fileId: f.id },
        'Processing',
      );
      return { result: 'SKIPPED_NO_WORKER' };
    }
    // The worker always returns a ZIP of de-identified DICOM (application/zip).
    const ext = 'zip';
    const newId = randomUUID().replace(/-/g, '');
    const key = buildStorageKey({
      organizationId: f.case.organizationId,
      caseId: f.caseId,
      area: 'working',
      fileId: newId,
      extension: ext,
    });
    await this.prisma.caseFile.update({
      where: { id: f.id },
      data: { processingStatus: 'PROCESSING' },
    });
    const res = await this.worker.call('/api/dicom/deidentify', {
      jobId,
      caseRef: f.case.reference,
      input: {
        url: await this.storage.presignGet({ key: f.storageKey, expiresInSeconds: 3600 }),
        filename: f.displayName,
      },
      output: {
        uploadUrl: await this.storage.presignPut({
          key,
          contentType: 'application/zip',
          expiresInSeconds: 3600,
        }),
        key,
      },
      options: { removeTags: 'default' },
    });
    const out = res.output!;
    const copy = await this.prisma.$transaction(async (tx) => {
      const copy = await tx.caseFile.create({
        data: {
          caseId: f.caseId,
          kind: f.kind,
          slot: f.slot,
          storageKey: key,
          displayName: f.displayName.replace(/(\.[^.]+)?$/, '_deid.zip'),
          contentType: 'application/zip',
          sizeBytes: BigInt(out.bytes),
          sha256: out.sha256,
          deidentified: true,
          isOriginal: false,
          derivedFromId: f.id,
          uploadStatus: 'UPLOADED',
          virusStatus: f.virusStatus,
          processingStatus: 'READY',
          meta: { worker: true, stats: res.stats ?? {} } as never,
        },
      });
      await tx.caseFile.update({
        where: { id: f.id },
        data: {
          processingStatus: 'READY',
          meta: { ...((f.meta as object) ?? {}), deidentify: 'DONE', copyId: copy.id },
        },
      });
      return copy;
    });
    return { result: 'DEIDENTIFIED', fileId: copy.id };
  }
}
