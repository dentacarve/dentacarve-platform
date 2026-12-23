/**
 * Presigned multipart uploads + download links (FR-040..FR-047, BR-01/BR-02).
 * Server-enforced extension/size rules (the earlier app lib/blob.ts lesson: never trust
 * the client's type), randomised storage keys, de-identified display names,
 * size + SHA-256 verified at completion, every download logged.
 */
import { createHash, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  type CaseFileDto,
  type CompleteUploadRequest,
  DEFAULT_PART_SIZE,
  DESIGN_HTML_EXTENSIONS,
  DESIGN_HTML_FILE_KINDS,
  type DownloadLinkResponse,
  INPUT_FILE_KINDS,
  InputSlotSchema,
  MAX_PARTS,
  OUTPUT_FILE_KINDS,
  partCount,
  type PresignUploadRequest,
  type PresignUploadResponse,
  checkSlotFile,
  checkVoiceNote,
  effectiveIntakeLimits,
  type IntakeLimits,
  slotsFor,
  REVIEW_ATTACHMENT_KINDS,
  REVIEW_ATTACHMENT_SLOT,
  designPartOf,
  teethFromFileName,
} from '@dd/shared';
import { checkDownload, downloadClass } from './download-rules';
import { z } from 'zod';
import { checkZipDirectory, sniffContent } from './sniff';
import { AppError } from '../../common/app-error';
import { type AccessContext } from '../../common/auth.decorators';
import { currentContext } from '../../common/request-context';
import { PRISMA, type Db } from '../../db/prisma.module';
import {
  buildStorageKey,
  extensionOf,
  type PresignedPart,
  STORAGE,
  type Storage,
} from '../../infra/storage/storage';
import { AuditService } from '../audit/audit.service';
import { fileDto, INPUT_EDITABLE } from '../cases/cases.service';
import { SettingsService } from '../config-centre/settings.service';
import { looksLikeDicom, ProcessingService } from '../processing/processing.service';
import { ScanAnalysisService } from '../scan-analysis/scan-analysis.service';
import { logger } from '../../common/logger';
import { AnalyticsService } from '../analytics/analytics.service';

/** Compute SHA-256 server-side when the object is small enough to read back. */
const SERVER_HASH_MAX = 256 * 1024 * 1024;
const DESIGN_STATUSES = ['IN_DESIGN', 'REVISION_REQUESTED'];
/** Voice notes (intake comment / chat) can be added any time before the case is closed. */
const VOICE_CLOSED = ['CANCELLED', 'CLOSED'];
/** Review loop: phone photos attached to a change request. */
const REVIEW_EXTRA_EXTENSIONS = ['heic'];

@Injectable()
export class FilesService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly processing: ProcessingService,
    private readonly scanAnalysis: ScanAnalysisService,
    private readonly analytics: AnalyticsService,
  ) {}

  /**
   * Download name. Design outputs keep what the file is (exocad bundle naming):
   * DF-10020_15_crown.stl, DF-10020_15_die.stl, DF-10020_15_modelbase.stl, so
   * the lab can tell the die from the model base. A later draft adds _2, _3.
   * Everything else stays <ref>_<slot|kind>_<n>.
   */
  private async displayNameFor(
    caseId: string,
    reference: string,
    body: { kind: string; slot?: string; fileName: string },
    ext: string | undefined,
    designOutput: boolean,
    db: Pick<Db, 'caseFile'> = this.prisma,
  ): Promise<string> {
    if (designOutput) {
      const part = designPartOf(body.fileName);
      const label =
        part === 'base'
          ? 'modelbase'
          : part === 'die'
            ? 'die'
            : part === 'crown'
              ? 'crown'
              : 'design';
      const teeth = teethFromFileName(body.fileName);
      const stem = [reference, teeth.length ? teeth.join('-') : null, label]
        .filter(Boolean)
        .join('_');
      const same = await db.caseFile.count({
        where: { caseId, displayName: { startsWith: stem } },
      });
      return `${stem}${same ? `_${same + 1}` : ''}.${ext}`;
    }
    const n = (await db.caseFile.count({ where: { caseId, kind: body.kind as never } })) + 1;
    return `${reference}_${(body.slot ?? body.kind).toLowerCase()}_${n}.${ext}`;
  }

  /**
   * New-case upload limits from the 'files.intake' setting, capped by the
   * global per-file limit. Served to the apps by GET /v1/files/intake-limits.
   */
  async intakeLimits(): Promise<IntakeLimits> {
    const [intake, rules] = await Promise.all([
      this.settings.get('files.intake'),
      this.settings.get('files.rules'),
    ]);
    return effectiveIntakeLimits(intake, rules.maxFileBytes);
  }

  /** Size problem for a file in a universal intake slot / voice note (null = within limits). */
  private async intakeSizeIssue(
    slotCode: string | null,
    kind: string,
    name: string,
    sizeBytes: number,
  ): Promise<string | null> {
    if (kind !== 'VOICE_NOTE' && slotCode !== 'scan' && slotCode !== 'other') return null;
    const limits = await this.intakeLimits();
    if (kind === 'VOICE_NOTE') return checkVoiceNote(name, sizeBytes, limits);
    const slot = slotsFor([], limits).find((s) => s.code === slotCode)!;
    return slot.maxBytes && sizeBytes > slot.maxBytes ? checkSlotFile(slot, name, sizeBytes) : null;
  }

  private async urlTtlSeconds(): Promise<number> {
    return (await this.settings.get('files.rules')).signedUrlMinutes * 60;
  }

  async presign(
    userId: string,
    access: AccessContext,
    body: PresignUploadRequest,
  ): Promise<PresignUploadResponse> {
    const c = await this.prisma.case.findUniqueOrThrow({
      where: { id: body.caseId },
      include: { caseType: { select: { inputs: true } } },
    });
    const isVoice = body.kind === 'VOICE_NOTE';
    const isInput = INPUT_FILE_KINDS.includes(body.kind);
    // Review loop: the designer's HTML 3D file uploads like an output (but is never locked).
    const isHtml = DESIGN_HTML_FILE_KINDS.includes(body.kind);
    const isOutput = OUTPUT_FILE_KINDS.includes(body.kind) || isHtml;
    // Review loop: images / voice notes attached to a change request while the draft awaits review.
    const isReviewAttachment =
      REVIEW_ATTACHMENT_KINDS.includes(body.kind) &&
      c.status === 'PREVIEW_READY' &&
      access.permissions.has('case.request_changes');
    if (!isInput && !isOutput)
      throw new AppError('VALIDATION_FAILED', 'This file kind cannot be uploaded', [
        { path: 'kind', message: 'Not uploadable' },
      ]);
    if (isReviewAttachment && !isVoice) {
      // allowed: the doctor (case.request_changes) is reviewing a draft
    } else if (isVoice) {
      if (!access.permissions.has('file.upload') && !access.permissions.has('case.design'))
        throw new AppError('FORBIDDEN', 'You cannot add voice notes to this case');
      if (VOICE_CLOSED.includes(c.status))
        throw new AppError('PRECONDITION_FAILED', 'This case is closed');
    } else if (isInput) {
      if (!access.permissions.has('file.upload'))
        throw new AppError('FORBIDDEN', 'You cannot upload case files');
      if (!INPUT_EDITABLE.includes(c.status))
        throw new AppError(
          'PRECONDITION_FAILED',
          'Files can only be added to drafts or cases on hold',
        );
    } else {
      if (!access.permissions.has('case.design'))
        throw new AppError('FORBIDDEN', 'Only designers upload output files');
      if (!DESIGN_STATUSES.includes(c.status))
        throw new AppError('PRECONDITION_FAILED', 'The case is not in design');
    }

    const ext = extensionOf(body.fileName);
    const allowed = await this.settings.get('files.allowedExtensions');
    const list = isHtml
      ? [...DESIGN_HTML_EXTENSIONS]
      : isReviewAttachment
        ? [...allowed.input, ...REVIEW_EXTRA_EXTENSIONS]
        : isInput
          ? allowed.input
          : allowed.output;
    const limits = await this.intakeLimits();
    if (isVoice) {
      const bad = checkVoiceNote(body.fileName, body.sizeBytes, limits);
      if (bad) throw new AppError('VALIDATION_FAILED', bad, [{ path: 'fileName', message: bad }]);
    } else if (!ext || !list.includes(ext))
      throw new AppError(
        'VALIDATION_FAILED',
        `Allowed file types: ${list.map((e) => e.toUpperCase()).join(', ')}`,
        [{ path: 'fileName', message: 'File type not allowed' }],
      );
    let slotLimit: { label: string; maxFiles: number } | null = null;
    if (body.slot && !isVoice && !isReviewAttachment) {
      // Universal intake slots (scan / other) are accepted by every case type.
      const slot = slotsFor(
        z.array(InputSlotSchema).catch([]).parse(c.caseType.inputs),
        limits,
      ).find((s) => s.code === body.slot);
      if (!slot)
        throw new AppError('VALIDATION_FAILED', 'Unknown file slot for this case type', [
          { path: 'slot', message: 'Unknown slot' },
        ]);
      if (!slot.kinds.includes(body.kind))
        throw new AppError('VALIDATION_FAILED', `${slot.label} expects ${slot.kinds.join(' / ')}`, [
          { path: 'kind', message: 'Wrong kind for slot' },
        ]);
      if (slot.extensions.length && !slot.extensions.includes(ext ?? ''))
        throw new AppError(
          'VALIDATION_FAILED',
          `${slot.label}: allowed ${slot.extensions.join(', ')}`,
          [{ path: 'fileName', message: 'File type not allowed for slot' }],
        );
      slotLimit = { label: slot.label, maxFiles: slot.maxFiles };
      await this.assertSlotRoom(this.prisma, c.id, body.slot, slotLimit);
      // Per-slot size cap from files.intake (scan 150 MB, other attachments 50 MB by default).
      const tooBig =
        slot.maxBytes && body.sizeBytes > slot.maxBytes
          ? checkSlotFile(slot, body.fileName, body.sizeBytes)
          : null;
      if (tooBig)
        throw new AppError('VALIDATION_FAILED', tooBig, [
          { path: 'sizeBytes', message: 'Too large' },
        ]);
    }
    const rules = await this.settings.get('files.rules');
    if (body.sizeBytes > rules.maxFileBytes)
      throw new AppError(
        'VALIDATION_FAILED',
        `Files can be at most ${Math.floor(rules.maxFileBytes / 1024 ** 2)} MB`,
        [{ path: 'sizeBytes', message: 'Too large' }],
      );
    const used = await this.prisma.caseFile.aggregate({
      where: { caseId: c.id, deletedAt: null, uploadStatus: { in: ['UPLOADED', 'PENDING'] } },
      _sum: { sizeBytes: true },
    });
    if (Number(used._sum.sizeBytes ?? 0n) + body.sizeBytes > rules.maxCaseBytes)
      throw new AppError('VALIDATION_FAILED', 'This case has reached its total upload limit', [
        { path: 'sizeBytes', message: 'Case limit reached' },
      ]);

    const partSize = DEFAULT_PART_SIZE;
    const parts = partCount(body.sizeBytes, partSize);
    if (parts > MAX_PARTS) throw new AppError('VALIDATION_FAILED', 'File too large');
    const fileKeyId = randomUUID().replace(/-/g, '');
    const key = buildStorageKey({
      organizationId: c.organizationId,
      caseId: c.id,
      area: isInput ? 'originals' : 'outputs',
      fileId: fileKeyId,
      extension: ext,
    });
    const { uploadId } = await this.storage.createMultipartUpload({
      key,
      contentType: body.contentType,
    });
    const ttl = await this.urlTtlSeconds();
    const urls = await this.storage.presignUploadParts({
      key,
      uploadId,
      partNumbers: Array.from({ length: parts }, (_, i) => i + 1),
      expiresInSeconds: ttl,
    });
    // Name and create under a per-case lock: uploads started together (three scans
    // picked at once) would otherwise all count the same files and share a name.
    const file = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${c.id}))`;
      // Counted again inside the lock: two uploads started together must not both take the last place.
      if (slotLimit && body.slot) await this.assertSlotRoom(tx, c.id, body.slot, slotLimit);
      const displayName = await this.displayNameFor(
        c.id,
        c.reference,
        body,
        ext,
        isOutput && !isHtml,
        tx,
      );
      return tx.caseFile.create({
        data: {
          caseId: c.id,
          kind: body.kind,
          slot: isReviewAttachment ? REVIEW_ATTACHMENT_SLOT : (body.slot ?? null),
          storageKey: key,
          originalName: body.fileName,
          displayName,
          contentType: body.contentType ?? null,
          sizeBytes: BigInt(body.sizeBytes),
          sha256: body.sha256 ?? null,
          uploadId,
          uploadedById: userId,
          isOriginal: isInput,
        },
      });
    });
    return {
      fileId: file.id,
      uploadId,
      partSize,
      parts: urls,
      expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
    };
  }

  private async assertSlotRoom(
    db: Prisma.TransactionClient,
    caseId: string,
    slotCode: string,
    slot: { label: string; maxFiles: number },
  ): Promise<void> {
    const inSlot = await db.caseFile.count({
      where: {
        caseId,
        slot: slotCode,
        deletedAt: null,
        uploadStatus: { in: ['UPLOADED', 'PENDING'] },
      },
    });
    if (inSlot >= slot.maxFiles)
      throw new AppError(
        'CONFLICT',
        `${slot.label} takes at most ${slot.maxFiles} file${slot.maxFiles === 1 ? '' : 's'} — delete one first`,
      );
  }

  private async pending(fileId: string) {
    const f = await this.prisma.caseFile.findFirst({
      where: { id: fileId, deletedAt: null },
      include: { case: { select: { status: true, organizationId: true } } },
    });
    if (!f) throw new AppError('NOT_FOUND', 'Upload not found');
    if (f.uploadStatus !== 'PENDING' || !f.uploadId)
      throw new AppError('CONFLICT', `Upload is already ${f.uploadStatus}`);
    return f;
  }

  async presignParts(
    fileId: string,
    partNumbers: number[],
  ): Promise<{ parts: PresignedPart[]; expiresAt: string }> {
    const f = await this.pending(fileId);
    const max = partCount(Number(f.sizeBytes));
    if (partNumbers.some((p) => p > max))
      throw new AppError('VALIDATION_FAILED', `Part numbers go up to ${max}`);
    const ttl = await this.urlTtlSeconds();
    const parts = await this.storage.presignUploadParts({
      key: f.storageKey,
      uploadId: f.uploadId!,
      partNumbers,
      expiresInSeconds: ttl,
    });
    return { parts, expiresAt: new Date(Date.now() + ttl * 1000).toISOString() };
  }

  async complete(
    userId: string,
    fileId: string,
    body: CompleteUploadRequest,
  ): Promise<CaseFileDto> {
    const f = await this.pending(fileId);
    const fail = async (message: string) => {
      await this.prisma.caseFile.update({ where: { id: f.id }, data: { uploadStatus: 'FAILED' } });
      await this.storage.delete(f.storageKey).catch(() => undefined);
      throw new AppError('UNPROCESSABLE', message);
    };
    try {
      await this.storage.completeMultipartUpload({
        key: f.storageKey,
        uploadId: f.uploadId!,
        parts: body.parts,
      });
    } catch (e) {
      throw new AppError('UNPROCESSABLE', `Upload could not be completed: ${(e as Error).message}`);
    }
    const head = await this.storage.head(f.storageKey);
    if (!head) return fail('Uploaded file not found in storage');
    const expected = body.sizeBytes ?? Number(f.sizeBytes);
    if (head.sizeBytes !== expected)
      return fail(`Size mismatch: expected ${expected} bytes, stored ${head.sizeBytes}`);
    // Re-check the intake limits on the stored size (an admin may have lowered them mid-upload).
    const tooBig = await this.intakeSizeIssue(
      f.slot,
      f.kind,
      f.originalName ?? f.displayName,
      head.sizeBytes,
    );
    if (tooBig) return fail(tooBig);
    const claimed = body.sha256 ?? f.sha256;
    let sha: string | null = claimed ?? null;
    let headBytes: Buffer | undefined;
    let whole: Buffer | undefined;
    if (head.sizeBytes <= SERVER_HASH_MAX) {
      whole = await this.storage.getObject(f.storageKey);
      headBytes = whole.subarray(0, 64 * 1024);
      sha = createHash('sha256').update(whole).digest('hex');
      if (claimed && claimed !== sha)
        return fail('Checksum mismatch — the file was corrupted in transit; upload it again');
    } else {
      headBytes = await this.storage.getRange(f.storageKey, 0, 64 * 1024 - 1);
    }
    // Content sniffing: the stored bytes must match the extension (never trust the client).
    const ext = extensionOf(f.storageKey) ?? '';
    const sniff = sniffContent(ext, headBytes, head.sizeBytes, {
      allowHtml: f.kind === 'DESIGN_HTML',
    });
    if (!sniff.ok) return fail(sniff.reason);
    if (ext === 'zip' || ext === '3mf') {
      const tailLen = Math.min(head.sizeBytes, 2 * 1024 * 1024);
      const tail = whole
        ? whole.subarray(head.sizeBytes - tailLen)
        : await this.storage.getRange(f.storageKey, head.sizeBytes - tailLen, head.sizeBytes - 1);
      const zip = checkZipDirectory(tail, head.sizeBytes);
      if (!zip.ok) return fail(zip.reason);
    }
    const updated = await this.prisma.caseFile.update({
      where: { id: f.id },
      data: {
        uploadStatus: 'UPLOADED',
        sizeBytes: BigInt(head.sizeBytes),
        sha256: sha,
        uploadId: null,
        virusStatus: 'SKIPPED',
        processingStatus: 'READY',
      },
    });
    await this.audit.record({
      action: 'file.uploaded',
      entityType: 'CaseFile',
      entityId: f.id,
      actorUserId: userId,
      onBehalfOfOrgId: f.case.organizationId,
      after: {
        caseId: f.caseId,
        kind: f.kind,
        slot: f.slot,
        sizeBytes: head.sizeBytes,
        sha256: sha,
      },
    });
    // Worker contract: DICOM / ZIP-of-DICOM inputs get a de-identified working copy.
    if (f.kind === 'VOICE_NOTE') {
      // Audio: nothing to process or pre-check.
    } else if (
      INPUT_FILE_KINDS.includes(f.kind as never) &&
      looksLikeDicom(f.kind, f.storageKey, headBytes)
    )
      await this.processing.enqueueDicom(f.id);
    // Phase 4: automatic scan pre-check (never fails the upload).
    else if (INPUT_FILE_KINDS.includes(f.kind as never))
      await this.scanAnalysis
        .afterUpload(f.id, f.kind, f.storageKey, f.case.organizationId)
        .catch((e: unknown) =>
          logger().event(
            'warn',
            'scan pre-check enqueue failed',
            { fileId: f.id, error: (e as Error).message },
            'Files',
          ),
        );
    return fileDto(updated, f.case.status);
  }

  async abort(userId: string, fileId: string): Promise<void> {
    const f = await this.pending(fileId);
    await this.storage
      .abortMultipartUpload({ key: f.storageKey, uploadId: f.uploadId! })
      .catch(() => undefined);
    await this.prisma.caseFile.update({
      where: { id: f.id },
      data: { uploadStatus: 'ABORTED', uploadId: null },
    });
    await this.audit.record({
      action: 'file.upload.aborted',
      entityType: 'CaseFile',
      entityId: f.id,
      actorUserId: userId,
    });
  }

  /** Remove an input file from a draft / on-hold case. */
  async remove(userId: string, fileId: string, access: AccessContext): Promise<void> {
    const f = await this.prisma.caseFile.findFirst({
      where: { id: fileId, deletedAt: null },
      include: { case: { select: { status: true } } },
    });
    if (!f) throw new AppError('NOT_FOUND', 'File not found');
    if (!INPUT_FILE_KINDS.includes(f.kind as never) || !access.permissions.has('file.upload'))
      throw new AppError('FORBIDDEN', 'This file cannot be removed');
    if (!INPUT_EDITABLE.includes(f.case.status))
      throw new AppError(
        'PRECONDITION_FAILED',
        'Files can only be removed from drafts or cases on hold',
      );
    await this.prisma.caseFile.update({ where: { id: f.id }, data: { deletedAt: new Date() } });
    await this.storage.delete(f.storageKey).catch(() => undefined);
    await this.audit.record({
      action: 'file.deleted',
      entityType: 'CaseFile',
      entityId: f.id,
      actorUserId: userId,
      before: { kind: f.kind, slot: f.slot },
    });
  }

  /**
   * Short-lived signed download link, permission-checked per kind:
   *  - inputs: file.download.input;
   *  - outputs: file.download.output AND case paid — staff producing the design are exempt;
   *  - previews / DESIGN_HTML: case.view once the draft reached the doctor;
   * rules in download-rules.ts (unit-tested).
   */
  async downloadLink(
    userId: string,
    fileId: string,
    access: AccessContext,
  ): Promise<DownloadLinkResponse> {
    const f = await this.prisma.caseFile.findFirst({
      where: { id: fileId, deletedAt: null },
      include: {
        case: { select: { id: true, status: true, organizationId: true } },
        designVersion: {
          select: { status: true, _count: { select: { revisions: true, approvals: true } } },
        },
      },
    });
    if (!f) throw new AppError('NOT_FOUND', 'File not found');
    if (f.uploadStatus !== 'UPLOADED')
      throw new AppError('PRECONDITION_FAILED', 'File is not uploaded yet');
    const isOutput = downloadClass(f.kind) === 'OUTPUT';
    const denied = checkDownload({
      kind: f.kind,
      caseStatus: f.case.status,
      versionStatus: f.designVersion?.status ?? null,
      versionShownToCustomer: f.designVersion
        ? f.designVersion._count.revisions + f.designVersion._count.approvals > 0 ||
          f.designVersion.status === 'PREVIEW_READY'
        : undefined,
      permissions: access.permissions,
      isStaff: access.isStaff,
    });
    if (denied) throw new AppError(denied.code, denied.message);
    const ttl = await this.urlTtlSeconds();
    const url = await this.storage.presignGet({
      key: f.storageKey,
      expiresInSeconds: ttl,
      downloadFileName: f.displayName,
    });
    await this.prisma.downloadEvent.create({
      data: { fileId: f.id, caseId: f.caseId, userId, ip: currentContext()?.ip ?? null },
    });
    await this.audit.record({
      action: 'file.download_link.issued',
      entityType: 'CaseFile',
      entityId: f.id,
      actorUserId: userId,
      onBehalfOfOrgId: f.case.organizationId,
      after: { kind: f.kind, caseId: f.caseId },
    });
    // Event layer: a customer taking a final file is the delivery conversion (staff downloads aren't).
    if (isOutput && !access.isStaff)
      await this.analytics.emit(
        'files_downloaded',
        { case_id: f.caseId, mode: 'single', files: 1, file_kind: f.kind },
        { userId, orgId: f.case.organizationId, key: `${f.id}:${userId}` },
      );
    return {
      url,
      expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
      fileName: f.displayName,
    };
  }
}
