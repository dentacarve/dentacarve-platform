/**
 * Review loop — pure parts (unit-tested in test/review-loop.test.ts):
 *  - which notifications a status change triggers (doctor + designer);
 *  - the per-case Draft 1 … Draft N timeline.
 */
import {
  type CaseFileDto,
  type DraftEntry,
  type DraftHistory,
  type DraftStatus,
  draftStatusLabel,
} from '@dd/shared';

// ── Notifications ───────────────────────────────────────────────────

export interface ReviewLoopNotifyInput {
  status: string;
  /** Doctor-side recipients (case creator + prescriber). */
  customerIds: string[];
  /** Assigned designer (falls back to the latest draft's designer). */
  designerId: string | null;
  /** Latest draft number. */
  draftNumber: number | null;
  /** Labels of the latest change request's categories. */
  categories?: string[];
  attachmentCount?: number;
}

export interface PlannedNotification {
  to: 'customer' | 'designer';
  recipients: string[];
  event: string;
  vars: Record<string, string>;
}

export function reviewLoopNotifications(x: ReviewLoopNotifyInput): PlannedNotification[] {
  const n = x.draftNumber ?? 1;
  const version = String(n);
  const customers = [...new Set(x.customerIds.filter(Boolean))];
  const designer = x.designerId ? [x.designerId] : [];
  const out: PlannedNotification[] = [];
  const push = (to: PlannedNotification['to'], recipients: string[], event: string, vars = {}) => {
    if (recipients.length) out.push({ to, recipients, event, vars: { version, ...vars } });
  };
  switch (x.status) {
    case 'PREVIEW_READY':
      if (n <= 1) push('customer', customers, 'PREVIEW_READY');
      else push('customer', customers, 'REVISED_DRAFT_READY', { previous: String(n - 1) });
      break;
    case 'REVISION_REQUESTED': {
      push('customer', customers, 'REVISION_REQUESTED');
      const cats = (x.categories ?? []).filter(Boolean);
      const att = x.attachmentCount ?? 0;
      push('designer', designer, 'DESIGNER_CHANGES_REQUESTED', {
        next: String(n + 1),
        categories: cats.length ? cats.join(', ') : 'see the comment',
        attachments: att ? ` (+${att} attachment${att === 1 ? '' : 's'})` : '',
      });
      break;
    }
    case 'APPROVED':
      push('designer', designer, 'DESIGNER_DRAFT_APPROVED');
      break;
    case 'FILES_RELEASED':
      push('designer', designer, 'DESIGNER_FILES_RELEASED');
      break;
  }
  return out;
}

// ── Draft timeline ──────────────────────────────────────────────────

export interface DraftVersionRow {
  id: string;
  number: number;
  status: string;
  notes: string | null;
  submittedAt: Date | null;
  designerId: string;
  files: CaseFileDto[];
  hasPreview: boolean;
  /** DESIGN_HTML file of the version, if any. */
  html: { fileId: string; displayName: string; generated: boolean } | null;
  /** A designer output ZIP the HTML can be pulled from. */
  hasZip: boolean;
}

export interface DraftRevisionRow {
  id: string;
  designVersionId: string;
  requestedById: string;
  categories: string[];
  comment: string;
  createdAt: Date;
  resolvedAt: Date | null;
  pins: number;
  attachments: {
    fileId: string;
    kind: string;
    displayName: string;
    contentType: string | null;
    sizeBytes: number;
  }[];
}

export interface DraftHistoryInput {
  case: {
    id: string;
    reference: string;
    status: string;
    paidAt: Date | null;
    releasedAt: Date | null;
  };
  versions: DraftVersionRow[];
  revisions: DraftRevisionRow[];
  approvals: { designVersionId: string; approverId: string; createdAt: Date }[];
  /** CaseStatusEvent rows with toStatus PREVIEW_READY (any order). */
  readyEvents: Date[];
  names: Map<string, string | null>;
  categoryLabels: Record<string, string>;
  isStaff: boolean;
}

export function draftStatus(
  versionStatus: string,
  hasRevision: boolean,
  hasApproval: boolean,
): DraftStatus {
  if (hasApproval || versionStatus === 'APPROVED') return 'APPROVED';
  if (hasRevision) return 'CHANGES_REQUESTED';
  if (versionStatus === 'PREVIEW_READY') return 'SUBMITTED';
  if (versionStatus === 'SUPERSEDED') return 'REPLACED';
  return 'IN_QC';
}

/** Drafts a doctor has been shown (QC still gates what customers see). */
export function visibleToCustomer(s: DraftStatus): boolean {
  return s === 'SUBMITTED' || s === 'CHANGES_REQUESTED' || s === 'APPROVED';
}

export function buildDraftHistory(x: DraftHistoryInput): DraftHistory {
  const versions = [...x.versions].sort((a, b) => a.number - b.number);
  const ready = [...x.readyEvents].sort((a, b) => a.getTime() - b.getTime());
  const latestNumber = versions.at(-1)?.number;
  const entries: DraftEntry[] = [];
  versions.forEach((v, i) => {
    const rev = x.revisions
      .filter((r) => r.designVersionId === v.id)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    const appr = x.approvals.find((a) => a.designVersionId === v.id);
    const status = draftStatus(v.status, Boolean(rev), Boolean(appr));
    if (!x.isStaff && !visibleToCustomer(status)) return;
    const from = v.submittedAt?.getTime() ?? 0;
    const nextAt = versions[i + 1]?.submittedAt?.getTime() ?? Infinity;
    const readyAt =
      status === 'IN_QC' || status === 'REPLACED'
        ? null
        : (ready.find((d) => d.getTime() >= from && d.getTime() < nextAt) ?? null);
    entries.push({
      versionId: v.id,
      number: v.number,
      label: `Draft ${v.number}`,
      status,
      statusLabel: draftStatusLabel(status, x.isStaff),
      versionStatus: v.status,
      submittedAt: v.submittedAt?.toISOString() ?? null,
      readyAt: readyAt?.toISOString() ?? null,
      designerName: x.isStaff ? (x.names.get(v.designerId) ?? null) : null,
      designerNotes: v.notes,
      files: v.files,
      hasPreview: v.hasPreview,
      html: v.html
        ? {
            fileId: v.html.fileId,
            source: v.html.generated ? 'GENERATED' : 'DESIGNER',
            displayName: v.html.displayName,
          }
        : null,
      canDownloadHtml: Boolean(v.html) || v.hasPreview || v.hasZip,
      changeRequest: rev
        ? {
            revisionId: rev.id,
            requestedAt: rev.createdAt.toISOString(),
            requestedByName: x.names.get(rev.requestedById) ?? null,
            categories: rev.categories.map((code) => ({
              code,
              label: x.categoryLabels[code] ?? code.replace(/_/g, ' ').toLowerCase(),
            })),
            comment: rev.comment,
            pins: rev.pins,
            attachments: rev.attachments,
            resolvedAt: rev.resolvedAt?.toISOString() ?? null,
          }
        : null,
      approval: appr
        ? {
            approvedAt: appr.createdAt.toISOString(),
            approverName: x.names.get(appr.approverId) ?? null,
          }
        : null,
      isLatest: v.number === latestNumber,
    });
  });
  return {
    caseId: x.case.id,
    reference: x.case.reference,
    caseStatus: x.case.status,
    paidAt: x.case.paidAt?.toISOString() ?? null,
    releasedAt: x.case.releasedAt?.toISOString() ?? null,
    entries,
  };
}
