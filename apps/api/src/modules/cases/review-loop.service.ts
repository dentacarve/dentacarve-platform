/**
 * Review loop: Draft N → doctor requests changes (text, images, voice notes)
 * → Draft N+1 → … → approved → paid → final files released.
 *
 *  - draft timeline (GET /v1/cases/:id/drafts);
 *  - the HTML 3D file per draft (exocad webview upload → pulled from the
 *    output ZIP → generated from the protected preview), downloadable while
 *    the draft awaits approval — the manufacturable STLs stay locked (BR-01);
 *  - notifications with the draft number at every step (status hook).
 */
import { randomUUID } from 'node:crypto';
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { type CaseFile, type Prisma } from '@prisma/client';
import { type DesignHtmlLinkResponse, type DraftHistory, REFERENCE_LIST_SEEDS } from '@dd/shared';
import { sha256Hex } from '../../common/crypto';
import { AppError } from '../../common/app-error';
import { type AccessContext } from '../../common/auth.decorators';
import { logger } from '../../common/logger';
import { currentContext } from '../../common/request-context';
import { PRISMA, type Db } from '../../db/prisma.module';
import { buildStorageKey, STORAGE, type Storage } from '../../infra/storage/storage';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../config-centre/settings.service';
import { checkDownload } from '../files/download-rules';
import { NotificationsService } from '../notifications/notifications.service';
import { fileDto } from './cases.service';
import {
  extractHtmlFromZip,
  loadViewerJs,
  MAX_GENERATED_MESH_BYTES,
  renderStandaloneViewerHtml,
} from './design-html';
import { buildDraftHistory, reviewLoopNotifications } from './review-loop';
import { resolveReviewAttachments } from './review-attachments';
import { WorkflowService } from './workflow.service';

const LIVE_FILE = { deletedAt: null, uploadStatus: 'UPLOADED' } as const;
/** Designer output ZIPs we read whole to pull the exocad HTML out of. */
const MAX_ZIP_READ_BYTES = 200 * 1024 * 1024;
const REVIEW_NOTIFY = ['PREVIEW_READY', 'REVISION_REQUESTED', 'APPROVED', 'FILES_RELEASED'];

/** Comment.attachments: [{fileId,…}] or ["fileId"] (lenient — the chat also writes here). */
export function attachmentIds(v: Prisma.JsonValue | null | undefined): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .map((a) =>
      typeof a === 'string'
        ? a
        : a && typeof a === 'object' && 'fileId' in a && typeof a.fileId === 'string'
          ? a.fileId
          : null,
    )
    .filter((x): x is string => Boolean(x));
}

const categoryLabels = Object.fromEntries(
  (REFERENCE_LIST_SEEDS.QC_FAIL_REASON ?? []).map((c) => [c.code, c.label]),
);

@Injectable()
export class ReviewLoopService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    @Inject(STORAGE) private readonly storage: Storage,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly workflow: WorkflowService,
  ) {}

  onModuleInit(): void {
    this.workflow.onStatus('review-loop.notify', (c) => this.notify(c));
  }

  // ── Notifications ────────────────────────────────────────────────

  async notify(c: {
    id: string;
    reference: string;
    status: string;
    organizationId: string;
    createdById: string;
    prescriberUserId: string | null;
    assignedDesignerId: string | null;
  }): Promise<void> {
    if (!REVIEW_NOTIFY.includes(c.status)) return;
    const latest = await this.prisma.designVersion.findFirst({
      where: { caseId: c.id },
      orderBy: { number: 'desc' },
      select: { id: true, number: true, designerId: true },
    });
    // The doctor is about to look: make sure the exocad HTML from the output ZIP is ready.
    if (c.status === 'PREVIEW_READY' && latest) await this.ensureFromZip(latest.id);
    let categories: string[] = [];
    let attachmentCount = 0;
    if (c.status === 'REVISION_REQUESTED' && latest) {
      const r = await this.prisma.revision.findFirst({
        where: { caseId: c.id, designVersionId: latest.id },
        orderBy: { createdAt: 'desc' },
        include: { comments: { orderBy: { createdAt: 'asc' } } },
      });
      categories = (r?.categories ?? []).map((x) => categoryLabels[x] ?? x);
      attachmentCount = attachmentIds(r?.comments.find((m) => !m.anchor)?.attachments).length;
    }
    const planned = reviewLoopNotifications({
      status: c.status,
      customerIds: [c.createdById, c.prescriberUserId].filter((x): x is string => Boolean(x)),
      designerId: c.assignedDesignerId ?? latest?.designerId ?? null,
      draftNumber: latest?.number ?? null,
      categories,
      attachmentCount,
    });
    for (const p of planned)
      await this.notifications.notifyUsers(
        p.recipients,
        p.event,
        { caseRef: c.reference, ...p.vars },
        {
          organizationId: p.to === 'customer' ? c.organizationId : null,
          caseId: c.id,
          data: { caseRef: c.reference, draft: p.vars.version ?? '' },
        },
      );
  }

  // ── Change-request attachments ───────────────────────────────────

  resolveAttachments(caseId: string, userId: string, fileIds: string[]) {
    return resolveReviewAttachments(this.prisma, caseId, userId, fileIds);
  }

  // ── Timeline ─────────────────────────────────────────────────────

  async drafts(caseId: string, access: AccessContext): Promise<DraftHistory> {
    const c = await this.prisma.case.findUniqueOrThrow({
      where: { id: caseId },
      select: { id: true, reference: true, status: true, paidAt: true, releasedAt: true },
    });
    const [versions, revisions, approvals, ready] = await Promise.all([
      this.prisma.designVersion.findMany({
        where: { caseId },
        orderBy: { number: 'asc' },
        include: { files: { where: LIVE_FILE, orderBy: { createdAt: 'asc' } } },
      }),
      this.prisma.revision.findMany({
        where: { caseId },
        include: {
          comments: {
            where: access.isStaff ? {} : { visibility: 'CUSTOMER' },
            orderBy: { createdAt: 'asc' },
          },
        },
      }),
      this.prisma.approval.findMany({ where: { caseId } }),
      this.prisma.caseStatusEvent.findMany({
        where: { caseId, toStatus: 'PREVIEW_READY' },
        select: { createdAt: true },
      }),
    ]);
    const attIds = revisions.flatMap((r) =>
      r.comments.flatMap((m) => attachmentIds(m.attachments)),
    );
    const attFiles = attIds.length
      ? await this.prisma.caseFile.findMany({ where: { id: { in: attIds }, deletedAt: null } })
      : [];
    const userIds = [
      ...versions.map((v) => v.designerId),
      ...revisions.map((r) => r.requestedById),
      ...approvals.map((a) => a.approverId),
    ];
    const names = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: [...new Set(userIds)] } },
          select: { id: true, name: true },
        })
      ).map((u) => [u.id, u.name]),
    );
    return buildDraftHistory({
      case: c,
      versions: versions.map((v) => {
        const html = v.files.filter((f) => f.kind === 'DESIGN_HTML').sort(preferDesignerHtml)[0];
        return {
          id: v.id,
          number: v.number,
          status: v.status,
          notes: v.notes,
          submittedAt: v.submittedAt,
          designerId: v.designerId,
          files: v.files
            .filter((f) => f.kind.startsWith('OUTPUT_') || f.kind === 'CASE_SUMMARY_PDF')
            .map((f) => fileDto(f, c.status)),
          hasPreview: v.files.some((f) => f.kind === 'PREVIEW_MESH' || f.kind === 'PREVIEW_GLB'),
          html: html
            ? { fileId: html.id, displayName: html.displayName, generated: isGenerated(html) }
            : null,
          hasZip: v.files.some((f) => f.kind.startsWith('OUTPUT_') && /\.zip$/i.test(f.storageKey)),
        };
      }),
      revisions: revisions.map((r) => {
        const main = r.comments.find((m) => !m.anchor);
        const ids = attachmentIds(main?.attachments);
        return {
          id: r.id,
          designVersionId: r.designVersionId,
          requestedById: r.requestedById,
          categories: r.categories,
          comment: r.comment,
          createdAt: r.createdAt,
          resolvedAt: r.resolvedAt,
          pins: r.comments.filter((m) => m.anchor).length,
          attachments: ids
            .map((id) => attFiles.find((f) => f.id === id))
            .filter((f): f is CaseFile => Boolean(f))
            .map((f) => ({
              fileId: f.id,
              kind: f.kind,
              displayName: f.displayName,
              contentType: f.contentType,
              sizeBytes: Number(f.sizeBytes),
            })),
        };
      }),
      approvals,
      readyEvents: ready.map((e) => e.createdAt),
      names,
      categoryLabels,
      isStaff: access.isStaff,
    });
  }

  // ── HTML 3D file ─────────────────────────────────────────────────

  /** Best effort after a draft is submitted: pull the exocad HTML out of the output ZIP. */
  async ensureFromZip(designVersionId: string): Promise<void> {
    try {
      const v = await this.prisma.designVersion.findUnique({
        where: { id: designVersionId },
        include: {
          files: { where: LIVE_FILE },
          case: { select: { organizationId: true, reference: true } },
        },
      });
      if (!v || v.files.some((f) => f.kind === 'DESIGN_HTML')) return;
      await this.fromZip(v, v.case);
    } catch (e) {
      logger().event(
        'warn',
        'design html extraction failed',
        { designVersionId, error: (e as Error).message },
        'ReviewLoop',
      );
    }
  }

  private async fromZip(
    v: { id: string; caseId: string; number: number; files: CaseFile[] },
    c: { organizationId: string; reference: string },
  ): Promise<CaseFile | null> {
    const zip = v.files.find(
      (f) =>
        f.kind.startsWith('OUTPUT_') &&
        /\.zip$/i.test(f.storageKey) &&
        Number(f.sizeBytes) <= MAX_ZIP_READ_BYTES,
    );
    if (!zip) return null;
    const html = extractHtmlFromZip(await this.storage.getObject(zip.storageKey));
    if (!html) return null;
    return this.storeHtml(v, c, html.body, { source: 'DESIGNER', extractedFrom: zip.id });
  }

  private async generate(
    v: { id: string; caseId: string; number: number; files: CaseFile[] },
    c: { organizationId: string; reference: string },
  ): Promise<CaseFile | null> {
    const mesh = v.files.filter((f) => f.kind === 'PREVIEW_MESH').at(-1);
    if (!mesh) return null;
    if (Number(mesh.sizeBytes) > MAX_GENERATED_MESH_BYTES)
      throw new AppError('UNPROCESSABLE', 'This preview is too large to package as HTML');
    const body = Buffer.from(
      renderStandaloneViewerHtml({
        productName: (await this.settings.get('branding')).productName,
        reference: c.reference,
        versionNumber: v.number,
        format: /\.glb$/i.test(mesh.storageKey) ? 'glb' : 'stl',
        mesh: await this.storage.getObject(mesh.storageKey),
        viewerJs: loadViewerJs(),
      }),
      'utf8',
    );
    return this.storeHtml(v, c, body, {
      source: 'GENERATED',
      generated: true,
      fromPreview: mesh.id,
    });
  }

  private async storeHtml(
    v: { id: string; caseId: string; number: number },
    c: { organizationId: string; reference: string },
    body: Buffer,
    meta: Record<string, unknown>,
  ): Promise<CaseFile> {
    const key = buildStorageKey({
      organizationId: c.organizationId,
      caseId: v.caseId,
      area: meta.generated ? 'previews' : 'outputs',
      fileId: randomUUID().replace(/-/g, ''),
      extension: 'html',
    });
    await this.storage.putObject(key, body, 'text/html; charset=utf-8');
    return this.prisma.caseFile.create({
      data: {
        caseId: v.caseId,
        designVersionId: v.id,
        kind: 'DESIGN_HTML',
        storageKey: key,
        displayName: `${c.reference}_draft${v.number}${meta.generated ? '_preview' : ''}.html`,
        contentType: 'text/html',
        sizeBytes: BigInt(body.length),
        sha256: sha256Hex(body),
        deidentified: true,
        isOriginal: false,
        uploadStatus: 'UPLOADED',
        virusStatus: 'SKIPPED',
        processingStatus: 'READY',
        meta: meta as Prisma.InputJsonValue,
      },
    });
  }

  /**
   * Signed link to the draft's HTML 3D file (doctor: once the draft reached
   * them; staff: any time). Uploaded HTML wins, then the output ZIP's HTML,
   * then a generated one. Every link is a DownloadEvent + audit row.
   */
  async htmlLink(
    userId: string,
    caseId: string,
    versionId: string,
    access: AccessContext,
  ): Promise<DesignHtmlLinkResponse> {
    const v = await this.prisma.designVersion.findFirst({
      where: { id: versionId, caseId },
      include: {
        files: { where: LIVE_FILE, orderBy: { createdAt: 'asc' } },
        case: { select: { status: true, organizationId: true, reference: true } },
        _count: { select: { revisions: true, approvals: true } },
      },
    });
    if (!v) throw new AppError('NOT_FOUND', 'Draft not found');
    const denied = checkDownload({
      kind: 'DESIGN_HTML',
      caseStatus: v.case.status,
      versionStatus: v.status,
      versionShownToCustomer:
        v._count.revisions + v._count.approvals > 0 || v.status === 'PREVIEW_READY',
      permissions: access.permissions,
      isStaff: access.isStaff,
    });
    if (denied) throw new AppError(denied.code, denied.message);
    let file =
      v.files.filter((f) => f.kind === 'DESIGN_HTML').sort(preferDesignerHtml)[0] ??
      (await this.fromZip(v, v.case)) ??
      (await this.generate(v, v.case));
    if (!file) throw new AppError('NOT_FOUND', 'No 3D preview for this draft yet');
    file = file as CaseFile;
    const ttl = (await this.settings.get('files.rules')).signedUrlMinutes * 60;
    const url = await this.storage.presignGet({
      key: file.storageKey,
      expiresInSeconds: ttl,
      downloadFileName: file.displayName,
    });
    await this.prisma.downloadEvent.create({
      data: { fileId: file.id, caseId, userId, ip: currentContext()?.ip ?? null },
    });
    await this.audit.record({
      action: 'file.download_link.issued',
      entityType: 'CaseFile',
      entityId: file.id,
      actorUserId: userId,
      onBehalfOfOrgId: v.case.organizationId,
      after: { kind: 'DESIGN_HTML', caseId, draft: v.number },
    });
    return {
      fileId: file.id,
      url,
      expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
      fileName: file.displayName,
      source: isGenerated(file) ? 'GENERATED' : 'DESIGNER',
    };
  }
}

function isGenerated(f: Pick<CaseFile, 'meta'>): boolean {
  return Boolean(
    f.meta && typeof f.meta === 'object' && (f.meta as { generated?: unknown }).generated,
  );
}

/** Designer-made HTML first (newest), generated last. */
function preferDesignerHtml(a: CaseFile, b: CaseFile): number {
  const g = Number(isGenerated(a)) - Number(isGenerated(b));
  return g !== 0 ? g : b.createdAt.getTime() - a.createdAt.getTime();
}
