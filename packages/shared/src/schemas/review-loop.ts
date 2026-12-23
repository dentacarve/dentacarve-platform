import { z } from 'zod';
import { CaseFileDtoSchema } from './cases';

/**
 * Review loop: designer sends Draft N → doctor requests changes → designer
 * sends Draft N+1 → … → doctor approves → pays → final files release.
 * GET /v1/cases/:id/drafts returns one entry per design version.
 */

/**
 * Doctor-facing draft status:
 *  - IN_QC: submitted by the designer, not yet shown to the doctor (staff only);
 *  - SUBMITTED: waiting for the doctor's review;
 *  - CHANGES_REQUESTED: the doctor asked for changes (a Revision exists);
 *  - APPROVED: the doctor approved this draft;
 *  - REPLACED: superseded before the doctor saw it (QC rework; staff only).
 */
export const DRAFT_STATUSES = [
  'IN_QC',
  'SUBMITTED',
  'CHANGES_REQUESTED',
  'APPROVED',
  'REPLACED',
] as const;
export const DraftStatusSchema = z.enum(DRAFT_STATUSES);
export type DraftStatus = z.infer<typeof DraftStatusSchema>;

export const DRAFT_STATUS_LABELS: Record<DraftStatus, string> = {
  IN_QC: 'In quality check',
  SUBMITTED: 'Awaiting your review',
  CHANGES_REQUESTED: 'Changes requested',
  APPROVED: 'Approved',
  REPLACED: 'Replaced',
};

/** Same statuses as the designer sees them. */
export const DRAFT_STATUS_LABELS_STAFF: Record<DraftStatus, string> = {
  IN_QC: 'In QC',
  SUBMITTED: 'With the doctor',
  CHANGES_REQUESTED: 'Changes requested',
  APPROVED: 'Approved',
  REPLACED: 'Replaced (QC rework)',
};

export function draftStatusLabel(s: DraftStatus, staff = false): string {
  return (staff ? DRAFT_STATUS_LABELS_STAFF : DRAFT_STATUS_LABELS)[s];
}

export const DraftAttachmentSchema = z.object({
  fileId: z.string(),
  kind: z.string(),
  displayName: z.string(),
  contentType: z.string().nullable(),
  sizeBytes: z.number().int(),
});
export type DraftAttachment = z.infer<typeof DraftAttachmentSchema>;

export const DraftChangeRequestSchema = z.object({
  revisionId: z.string(),
  requestedAt: z.string().datetime(),
  requestedByName: z.string().nullable(),
  categories: z.array(z.object({ code: z.string(), label: z.string() })),
  comment: z.string(),
  /** Number of 3D pins dropped on the preview. */
  pins: z.number().int(),
  attachments: z.array(DraftAttachmentSchema),
  /** Set when the designer submitted the next draft. */
  resolvedAt: z.string().datetime().nullable(),
});
export type DraftChangeRequest = z.infer<typeof DraftChangeRequestSchema>;

export const DraftEntrySchema = z.object({
  versionId: z.string(),
  number: z.number().int(),
  /** "Draft 3" */
  label: z.string(),
  status: DraftStatusSchema,
  statusLabel: z.string(),
  /** Raw DesignVersion.status (DRAFT | SUBMITTED | QC_PASSED | PREVIEW_READY | APPROVED | SUPERSEDED). */
  versionStatus: z.string(),
  submittedAt: z.string().datetime().nullable(),
  /** When the doctor could first review it (PREVIEW_READY). */
  readyAt: z.string().datetime().nullable(),
  designerName: z.string().nullable(),
  designerNotes: z.string().nullable(),
  /** Final files of this draft (metadata only; `locked` until approval + payment). */
  files: z.array(CaseFileDtoSchema),
  hasPreview: z.boolean(),
  /** HTML 3D file: DESIGNER (uploaded), GENERATED (made from the preview), null = can be generated. */
  html: z
    .object({
      fileId: z.string().nullable(),
      source: z.enum(['DESIGNER', 'GENERATED']).nullable(),
      displayName: z.string().nullable(),
    })
    .nullable(),
  /** The caller may download the HTML now (POST …/design-versions/:versionId/html). */
  canDownloadHtml: z.boolean(),
  changeRequest: DraftChangeRequestSchema.nullable(),
  approval: z
    .object({ approvedAt: z.string().datetime(), approverName: z.string().nullable() })
    .nullable(),
  isLatest: z.boolean(),
});
export type DraftEntry = z.infer<typeof DraftEntrySchema>;

export const DraftHistorySchema = z.object({
  caseId: z.string(),
  reference: z.string(),
  caseStatus: z.string(),
  paidAt: z.string().datetime().nullable(),
  releasedAt: z.string().datetime().nullable(),
  /** Oldest first (Draft 1 … Draft N). */
  entries: z.array(DraftEntrySchema),
});
export type DraftHistory = z.infer<typeof DraftHistorySchema>;

/** POST /v1/cases/:id/design-versions/:versionId/html — signed link to the HTML 3D file. */
export const DesignHtmlLinkResponseSchema = z.object({
  fileId: z.string(),
  url: z.string().url(),
  expiresAt: z.string().datetime(),
  fileName: z.string(),
  source: z.enum(['DESIGNER', 'GENERATED']),
});
export type DesignHtmlLinkResponse = z.infer<typeof DesignHtmlLinkResponseSchema>;
