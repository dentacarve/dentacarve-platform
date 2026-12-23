/**
 * Who may download which case file, and when (BR-01 + review loop). Pure so
 * the rules are unit-tested (test/review-loop.test.ts):
 *
 *  - OUTPUT_* / CASE_SUMMARY_PDF (the manufacturable STL etc.): staff producing
 *    the design always; customers need file.download.output AND the case paid
 *    (approval comes before payment in every workflow, so RELEASED implies both);
 *  - PREVIEW_* (watermarked mesh) and DESIGN_HTML (HTML 3D viewer): anyone who
 *    can view the case — customers only once the draft was released to them
 *    (PREVIEW_READY and later; QC still gates what customers see);
 *  - inputs: file.download.input.
 */
import { RELEASED } from '../cases/cases.service';

export type DownloadClass = 'OUTPUT' | 'PREVIEW' | 'DESIGN_HTML' | 'INPUT';

export type DownloadDenial =
  | { code: 'FORBIDDEN'; message: string }
  | { code: 'PAYMENT_REQUIRED'; message: string }
  | { code: 'PRECONDITION_FAILED'; message: string };

/** Design-version statuses in which a customer has been shown the draft. */
export const CUSTOMER_VISIBLE_VERSION = ['PREVIEW_READY', 'APPROVED', 'SUPERSEDED'];

export function downloadClass(kind: string): DownloadClass {
  if (kind.startsWith('OUTPUT_') || kind === 'CASE_SUMMARY_PDF') return 'OUTPUT';
  if (kind === 'PREVIEW_MESH' || kind === 'PREVIEW_GLB') return 'PREVIEW';
  if (kind === 'DESIGN_HTML') return 'DESIGN_HTML';
  return 'INPUT';
}

export interface DownloadCheck {
  kind: string;
  caseStatus: string;
  /** DesignVersion.status of the file's version (null for inputs). */
  versionStatus: string | null;
  /** The version reached the doctor (has a Revision / Approval) — covers SUPERSEDED ambiguity. */
  versionShownToCustomer?: boolean;
  permissions: ReadonlySet<string>;
  isStaff: boolean;
}

/** null = allowed. */
export function checkDownload(x: DownloadCheck): DownloadDenial | null {
  const p = x.permissions;
  const producer =
    x.isStaff && (p.has('case.design') || p.has('case.qc') || p.has('case.view.all'));
  switch (downloadClass(x.kind)) {
    case 'OUTPUT':
      if (producer) return null;
      if (!p.has('file.download.output'))
        return { code: 'FORBIDDEN', message: 'You cannot download final files' };
      if (!RELEASED.includes(x.caseStatus))
        return {
          code: 'PAYMENT_REQUIRED',
          message: 'Final files unlock after approval and payment',
        };
      return null;
    case 'PREVIEW':
    case 'DESIGN_HTML':
      if (!p.has('case.view') && !p.has('case.view.all') && !producer)
        return { code: 'FORBIDDEN', message: 'You cannot view this design' };
      if (producer) return null;
      if (
        x.versionStatus &&
        !CUSTOMER_VISIBLE_VERSION.includes(x.versionStatus) &&
        !x.versionShownToCustomer
      )
        return {
          code: 'PRECONDITION_FAILED',
          message: 'This draft is not ready for review yet',
        };
      if (x.versionStatus === 'SUPERSEDED' && x.versionShownToCustomer === false)
        return { code: 'PRECONDITION_FAILED', message: 'This draft was replaced before review' };
      return null;
    default:
      return p.has('file.download.input')
        ? null
        : { code: 'FORBIDDEN', message: 'You cannot download case input files' };
  }
}
