/**
 * Default QC checklists per case-type category (FR-084). Stored on
 * CaseType.qcChecklist and editable in the admin (rows are data). A failed
 * required row must carry a QC_FAIL_REASON code.
 */
import type { QcChecklistItem } from '../schemas/designers';

const COMMON: QcChecklistItem[] = [
  {
    code: 'RX_MATCH',
    label: 'Design matches the prescription (material, shade, type)',
    required: true,
    reasonCode: 'RX_MISMATCH',
  },
  {
    code: 'FILE_NAMING',
    label: 'Output files named and complete',
    required: true,
    reasonCode: null,
  },
];

const FIXED: QcChecklistItem[] = [
  {
    code: 'MARGIN',
    label: 'Margin line follows the prep, no gaps or overhangs',
    required: true,
    reasonCode: 'MARGIN',
  },
  {
    code: 'CONTACTS',
    label: 'Proximal contacts present and within tolerance',
    required: true,
    reasonCode: 'CONTACTS',
  },
  {
    code: 'OCCLUSION',
    label: 'Occlusion checked against the antagonist',
    required: true,
    reasonCode: 'OCCLUSION',
  },
  {
    code: 'THICKNESS',
    label: 'Minimum material thickness respected',
    required: true,
    reasonCode: 'THICKNESS',
  },
  {
    code: 'ANATOMY',
    label: 'Anatomy and emergence profile acceptable',
    required: false,
    reasonCode: 'ANATOMY',
  },
];

const SURGICAL: QcChecklistItem[] = [
  {
    code: 'SLEEVE_POSITION',
    label: 'Sleeve positions match the implant plan',
    required: true,
    reasonCode: 'RX_MISMATCH',
  },
  {
    code: 'SEATING',
    label: 'Guide seats fully, inspection windows present',
    required: true,
    reasonCode: 'ANATOMY',
  },
  {
    code: 'THICKNESS',
    label: 'Guide thickness and rigidity adequate',
    required: true,
    reasonCode: 'THICKNESS',
  },
];

const REMOVABLE: QcChecklistItem[] = [
  { code: 'BORDERS', label: 'Borders / extensions correct', required: true, reasonCode: 'ANATOMY' },
  {
    code: 'OCCLUSION',
    label: 'Occlusion / vertical dimension checked',
    required: true,
    reasonCode: 'OCCLUSION',
  },
  {
    code: 'THICKNESS',
    label: 'Minimum thickness respected',
    required: true,
    reasonCode: 'THICKNESS',
  },
];

export const QC_CHECKLIST_BY_CATEGORY: Record<string, QcChecklistItem[]> = {
  FIXED: [...FIXED, ...COMMON],
  IMPLANT: [...FIXED, ...COMMON],
  AESTHETIC: [...FIXED.filter((r) => r.code !== 'OCCLUSION'), ...COMMON],
  SURGICAL: [...SURGICAL, ...COMMON],
  REMOVABLE: [...REMOVABLE, ...COMMON],
  ORTHO: [
    {
      code: 'STAGING',
      label: 'Staging and movements plausible',
      required: true,
      reasonCode: 'ANATOMY',
    },
    ...COMMON,
  ],
};

export function defaultQcChecklist(category: string): QcChecklistItem[] {
  return QC_CHECKLIST_BY_CATEGORY[category] ?? COMMON;
}
