/**
 * Designer case brief (GET /v1/designer/cases/:id/brief): one de-identified
 * read with everything needed to design the file — doctor uploads (scans,
 * attachments, comment, voice notes), Rx answers with labels, SLA, drafts,
 * doctor approval status, change requests and the final files.
 *
 * FR-026: never returns the patient reference, clinic / doctor names, prices
 * or original upload file names (display names are system-generated).
 */
import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  type BriefChangeRequest,
  type BriefFile,
  type BriefRxAnswer,
  type DesignerCaseBrief,
  type DoctorApprovalStatus,
  designPartOf,
  REVIEW_ATTACHMENT_SLOT,
  RxFormSchema,
  type RxField,
  teethFromFileName,
  translateText,
} from '@dd/shared';
import { contentLocale } from '../../common/request-context';
import { AppError } from '../../common/app-error';
import { PRISMA, type Db } from '../../db/prisma.module';
import { FieldCryptoService } from '../../infra/crypto/field-crypto';
import { SettingsService } from '../config-centre/settings.service';
import { DesignersService } from './designers.service';
import { slaRisk } from './sla';

/** Statuses after which the doctor has paid (or credits covered it) and files are released. */
const RELEASED = ['PAID', 'FILES_RELEASED', 'COMPLETED', 'REMAKE_REQUESTED', 'CLOSED'];
const SCAN_KINDS = new Set([
  'SCAN_PREP',
  'SCAN_OPPOSING',
  'SCAN_BITE',
  'SCAN_ARCH',
  'SCANNER_EXPORT_ZIP',
  'CBCT_DICOM',
]);
const ATTACHMENT_KINDS = new Set(['PHOTO', 'XRAY', 'ATTACHMENT']);
export const VOICE_NOTE_KIND = 'VOICE_NOTE';
export const DESIGN_HTML_KIND = 'DESIGN_HTML';
const SERVER_ONLY_KINDS = new Set(['PREVIEW_GLB', 'PREVIEW_MESH']);

type FileRow = {
  id: string;
  kind: string;
  slot: string | null;
  displayName: string;
  sizeBytes: bigint | number;
  contentType: string | null;
  uploadStatus: string;
  createdAt: Date;
  meta: Prisma.JsonValue | null;
  designVersionId: string | null;
  uploadedById: string | null;
  originalName?: string | null;
};

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

/**
 * Design files carry a part label + teeth derived from the designer's upload
 * name (exocad naming); the name itself is never returned (it may hold the
 * clinic's own case label).
 */
export function toBriefFile(f: FileRow): BriefFile {
  const m = obj(f.meta);
  const d = m.durationSeconds ?? m.durationSec ?? m.duration;
  const design = !!f.designVersionId || f.kind.startsWith('OUTPUT_') || f.kind === DESIGN_HTML_KIND;
  const name = f.originalName ?? f.displayName;
  return {
    id: f.id,
    kind: f.kind,
    slot: f.slot,
    displayName: f.displayName,
    sizeBytes: Number(f.sizeBytes),
    contentType: f.contentType,
    uploadStatus: f.uploadStatus,
    createdAt: f.createdAt.toISOString(),
    durationSeconds: typeof d === 'number' && Number.isFinite(d) ? d : null,
    part: design ? designPartOf(name) : null,
    teeth: design ? teethFromFileName(name) : [],
  };
}

/** Rx answers in form order with labels; unknown keys follow, title-cased. */
export function rxAnswers(
  rx: Record<string, unknown>,
  fields: RxField[],
  listLabels: Map<string, Map<string, string>> = new Map(),
): BriefRxAnswer[] {
  const humanKey = (k: string) =>
    k
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/_/g, ' ')
      .replace(/^./, (c) => c.toUpperCase());
  const show = (field: RxField | undefined, v: unknown): string => {
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'boolean') return v ? 'Yes' : 'No';
    if (Array.isArray(v))
      return v
        .map((x) => show(field, x))
        .filter(Boolean)
        .join(', ');
    if (typeof v === 'object') return JSON.stringify(v);
    const s = String(v);
    const opt = field?.options?.find((o) => o.value === s)?.label;
    const listed = field?.optionsList ? listLabels.get(field.optionsList)?.get(s) : undefined;
    const out = opt ?? listed ?? s;
    return field?.unit && typeof v === 'number' ? `${out} ${field.unit}` : out;
  };
  const out: BriefRxAnswer[] = [];
  const seen = new Set<string>();
  for (const f of fields) {
    seen.add(f.key);
    const value = show(f, rx[f.key]);
    if (value) out.push({ key: f.key, label: f.label, value });
  }
  for (const [k, v] of Object.entries(rx)) {
    if (seen.has(k)) continue;
    const value = show(undefined, v);
    if (value) out.push({ key: k, label: humanKey(k), value });
  }
  return out;
}

/** Where the design stands with the doctor. */
export function approvalStatus(c: {
  status: string;
  approvedVersionId: string | null;
  versions: { status: string }[];
  openRevisions: number;
}): DoctorApprovalStatus {
  if (c.approvedVersionId) return 'APPROVED';
  const latest = c.versions.at(-1);
  if (latest?.status === 'PREVIEW_READY' || c.status === 'PREVIEW_READY') return 'AWAITING_DOCTOR';
  if (c.status === 'REVISION_REQUESTED' || c.openRevisions > 0) return 'CHANGES_REQUESTED';
  return 'NOT_SENT';
}

/** File ids a comment's `attachments` JSON points at (strings, {fileId} or {id}). */
export function attachmentFileIds(attachments: unknown): string[] {
  if (!Array.isArray(attachments)) return [];
  return attachments
    .map((a) =>
      typeof a === 'string' ? a : (obj(a).fileId ?? obj(a).caseFileId ?? obj(a).id ?? null),
    )
    .filter((x): x is string => typeof x === 'string');
}

/** Group files under the change request they belong to (meta.revisionId / via a comment). */
export function filesByRevision(
  voice: FileRow[],
  comments: { id: string; revisionId: string | null; attachments: unknown }[],
): { byRevision: Map<string, FileRow[]>; general: FileRow[] } {
  const viaComment = new Map<string, string>(); // fileId -> revisionId
  const commentRevision = new Map<string, string>();
  for (const c of comments) {
    if (!c.revisionId) continue;
    commentRevision.set(c.id, c.revisionId);
    for (const id of attachmentFileIds(c.attachments)) viaComment.set(id, c.revisionId);
  }
  const byRevision = new Map<string, FileRow[]>();
  const general: FileRow[] = [];
  for (const f of voice) {
    const m = obj(f.meta);
    const rev =
      (typeof m.revisionId === 'string' ? m.revisionId : undefined) ??
      (typeof m.commentId === 'string' ? commentRevision.get(m.commentId) : undefined) ??
      viaComment.get(f.id);
    if (rev) byRevision.set(rev, [...(byRevision.get(rev) ?? []), f]);
    else general.push(f);
  }
  return { byRevision, general };
}

const isStl = (f: FileRow) =>
  f.kind === 'OUTPUT_RESTORATION' ||
  f.kind === 'OUTPUT_MODEL' ||
  /\.(stl|ply)$/i.test(f.displayName);

@Injectable()
export class DesignerBriefService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly crypto: FieldCryptoService,
    private readonly settings: SettingsService,
    private readonly designers: DesignersService,
  ) {}

  async brief(caseId: string, userId: string): Promise<DesignerCaseBrief> {
    const c = await this.prisma.case.findUnique({
      where: { id: caseId },
      select: {
        id: true,
        reference: true,
        status: true,
        organizationId: true,
        intakeNote: true,
        rx: true,
        rxFormVersion: { select: { schema: true } },
        caseType: { select: { code: true, name: true, translations: true } },
        tier: { select: { code: true, name: true, durationMinutes: true, translations: true } },
        teeth: { select: { fdi: true }, orderBy: { fdi: 'asc' } },
        slaDueAt: true,
        slaPausedAt: true,
        slaStoppedAt: true,
        slaBreached: true,
        approvedVersionId: true,
        approvedAt: true,
        releasedAt: true,
        paidAt: true,
      },
    });
    if (!c) throw new AppError('NOT_FOUND', 'Case not found');

    const [files, versions, revisions, comments, assignment, orgMembers] = await Promise.all([
      this.prisma.caseFile.findMany({
        where: { caseId, deletedAt: null, uploadStatus: { not: 'ABORTED' } },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          kind: true,
          slot: true,
          displayName: true,
          sizeBytes: true,
          contentType: true,
          uploadStatus: true,
          createdAt: true,
          meta: true,
          designVersionId: true,
          uploadedById: true,
          originalName: true,
        },
      }),
      this.prisma.designVersion.findMany({
        where: { caseId },
        orderBy: { number: 'asc' },
        select: {
          id: true,
          number: true,
          status: true,
          submittedAt: true,
          notes: true,
          aiUsed: true,
        },
      }),
      this.prisma.revision.findMany({ where: { caseId }, orderBy: { createdAt: 'asc' } }),
      this.prisma.comment.findMany({
        where: { caseId, hiddenAt: null, revisionId: { not: null } },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          revisionId: true,
          authorId: true,
          body: true,
          attachments: true,
          createdAt: true,
        },
      }),
      this.prisma.assignment.findFirst({
        where: { caseId, role: 'DESIGNER', endedAt: null },
        orderBy: { assignedAt: 'desc' },
      }),
      this.prisma.membership.findMany({
        where: { organizationId: c.organizationId },
        select: { userId: true },
      }),
    ]);
    const doctorSide = new Set(orgMembers.map((m) => m.userId));
    const fromDoctor = (uid: string | null) => !uid || doctorSide.has(uid);

    // Rx with labels from the case's form version (+ reference-list option labels).
    const form = RxFormSchema.safeParse(c.rxFormVersion?.schema);
    const fields = form.success ? form.data.fields : [];
    const lists = [...new Set(fields.map((f) => f.optionsList).filter((x): x is string => !!x))];
    const listRows = lists.length
      ? await this.prisma.referenceListItem.findMany({
          where: { listCode: { in: lists } },
          select: { listCode: true, code: true, label: true },
        })
      : [];
    const listLabels = new Map<string, Map<string, string>>();
    for (const r of listRows) {
      if (!listLabels.has(r.listCode)) listLabels.set(r.listCode, new Map());
      listLabels.get(r.listCode)!.set(r.code, r.label);
    }
    const rx = this.crypto.openRx(obj(c.rx));

    let intakeNote: string | null = null;
    try {
      intakeNote = this.crypto.decryptOpt(c.intakeNote, 'Case.intakeNote');
    } catch {
      intakeNote = null;
    }

    const { atRiskRemainingBps } = await this.settings.get('sla.rules');
    const { risk, minutesRemaining } = slaRisk(c, c.tier.durationMinutes, atRiskRemainingBps);

    const me = (await this.designers.designers()).find((d) => d.userId === userId);

    const inputs = files.filter((f) => !f.designVersionId && fromDoctor(f.uploadedById));
    const { byRevision, general } = filesByRevision(
      inputs.filter((f) => f.kind === VOICE_NOTE_KIND || f.slot === REVIEW_ATTACHMENT_SLOT),
      comments,
    );
    // Change-request files that aren't linked to a request still show, as general doctor uploads.
    const generalVoice = general.filter((f) => f.kind === VOICE_NOTE_KIND);
    const generalReview = general.filter((f) => f.kind !== VOICE_NOTE_KIND);

    const versionNo = new Map(versions.map((v) => [v.id, v.number]));
    const filesOf = (versionId: string) =>
      files.filter((f) => f.designVersionId === versionId && !SERVER_ONLY_KINDS.has(f.kind));
    const approved = c.approvedVersionId
      ? versions.find((v) => v.id === c.approvedVersionId)
      : undefined;
    const approvedFiles = approved ? filesOf(approved.id) : [];
    const html = approvedFiles.find((f) => f.kind === DESIGN_HTML_KIND);

    const changeRequests: BriefChangeRequest[] = revisions.map((r) => ({
      id: r.id,
      versionNumber: versionNo.get(r.designVersionId) ?? 0,
      categories: r.categories,
      comment: r.comment,
      createdAt: r.createdAt.toISOString(),
      dueAt: r.dueAt?.toISOString() ?? null,
      resolvedAt: r.resolvedAt?.toISOString() ?? null,
      comments: comments
        .filter((cm) => cm.revisionId === r.id && cm.body.trim() !== r.comment.trim())
        .map((cm) => ({
          id: cm.id,
          body: cm.body,
          fromDoctor: fromDoctor(cm.authorId),
          createdAt: cm.createdAt.toISOString(),
        })),
      voiceNotes: (byRevision.get(r.id) ?? [])
        .filter((f) => f.kind === VOICE_NOTE_KIND)
        .map(toBriefFile),
      attachments: (byRevision.get(r.id) ?? [])
        .filter((f) => f.kind !== VOICE_NOTE_KIND)
        .map(toBriefFile),
    }));

    return {
      caseId: c.id,
      reference: c.reference,
      status: c.status,
      caseTypeCode: c.caseType.code,
      caseTypeName: translateText(
        c.caseType.translations,
        contentLocale(),
        'name',
        c.caseType.name,
      ),
      teeth: c.teeth.map((t) => t.fdi),
      intakeNote,
      rxAnswers: rxAnswers(rx, fields, listLabels),
      assignment: {
        assignedToMe: assignment?.userId === userId,
        assignedAt: assignment?.assignedAt.toISOString() ?? null,
        how: assignment?.reason ?? null,
        myActiveCases: me?.active ?? 0,
        myMaxActiveCases: me?.profile?.maxActiveCases ?? 3,
      },
      sla: {
        tierCode: c.tier.code,
        tierName: translateText(c.tier.translations, contentLocale(), 'name', c.tier.name),
        tierMinutes: c.tier.durationMinutes,
        dueAt: c.slaDueAt?.toISOString() ?? null,
        risk,
        minutesRemaining,
        paused: !!c.slaPausedAt,
      },
      doctorUploads: {
        scans: inputs.filter((f) => SCAN_KINDS.has(f.kind)).map(toBriefFile),
        attachments: [
          ...inputs.filter(
            (f) => ATTACHMENT_KINDS.has(f.kind) && f.slot !== REVIEW_ATTACHMENT_SLOT,
          ),
          ...generalReview,
        ].map(toBriefFile),
        voiceNotes: generalVoice.map(toBriefFile),
      },
      drafts: versions.map((v) => ({
        id: v.id,
        number: v.number,
        status: v.status,
        submittedAt: v.submittedAt?.toISOString() ?? null,
        notes: v.notes,
        aiUsed: v.aiUsed,
        files: filesOf(v.id).map(toBriefFile),
      })),
      approval: {
        status: approvalStatus({
          status: c.status,
          approvedVersionId: c.approvedVersionId,
          versions,
          openRevisions: revisions.filter((r) => !r.resolvedAt).length,
        }),
        versionNumber: approved?.number ?? null,
        approvedAt: c.approvedAt?.toISOString() ?? null,
        paid: RELEASED.includes(c.status),
        releasedAt: c.releasedAt?.toISOString() ?? null,
      },
      final: {
        versionNumber: approved?.number ?? null,
        stl: approvedFiles.filter(isStl).map(toBriefFile),
        html: html ? toBriefFile(html) : null,
      },
      changeRequests,
    };
  }
}
