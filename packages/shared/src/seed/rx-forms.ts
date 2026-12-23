/**
 * Default Rx forms per case type (FR-048..FR-054), seeded as RxFormVersion v1.
 * Admin edits create new versions; submitted cases keep their version (FR-049).
 * Patient-identifying fields are deliberately absent (FR-026 / FR-153).
 */
import type { RxField, RxForm } from '../schemas/catalog';

export const VITA_CLASSIC_SHADES = [
  'A1',
  'A2',
  'A3',
  'A3.5',
  'A4',
  'B1',
  'B2',
  'B3',
  'B4',
  'C1',
  'C2',
  'C3',
  'C4',
  'D2',
  'D3',
  'D4',
  'BL1',
  'BL2',
  'BL3',
  'BL4',
];

const opt = (values: string[]) => values.map((v) => ({ value: v, label: v }));
const shade: RxField = {
  key: 'shade',
  label: 'Shade (informational)',
  type: 'shade',
  required: false,
  options: opt(VITA_CLASSIC_SHADES),
};
const material: RxField = {
  key: 'material',
  label: 'Material',
  type: 'select',
  required: true,
  optionsList: 'MATERIAL',
};
const method: RxField = {
  key: 'manufacturingMethod',
  label: 'Manufacturing method',
  type: 'select',
  required: true,
  optionsList: 'MANUFACTURING_METHOD',
};
const notes: RxField = {
  key: 'notes',
  label: 'Notes for the designer',
  type: 'textarea',
  required: false,
  help: 'No patient names — use the case ID.',
};
const marginType: RxField = {
  key: 'marginType',
  label: 'Margin type',
  type: 'select',
  required: false,
  options: [
    { value: 'CHAMFER', label: 'Chamfer' },
    { value: 'SHOULDER', label: 'Shoulder' },
    { value: 'FEATHER', label: 'Feather edge' },
    { value: 'KNIFE', label: 'Knife edge' },
  ],
};
const contact: RxField = {
  key: 'contactStrength',
  label: 'Contact strength',
  type: 'select',
  required: false,
  options: [
    { value: 'LIGHT', label: 'Light' },
    { value: 'MEDIUM', label: 'Medium' },
    { value: 'HEAVY', label: 'Heavy' },
  ],
  default: 'MEDIUM',
};
const occlusion: RxField = {
  key: 'occlusalContact',
  label: 'Occlusal contact',
  type: 'select',
  required: false,
  options: [
    { value: 'LIGHT', label: 'Light' },
    { value: 'MEDIUM', label: 'Medium' },
    { value: 'OUT', label: 'Out of occlusion' },
  ],
  default: 'MEDIUM',
};
const cementGap: RxField = {
  key: 'cementGapMicrons',
  label: 'Cement gap',
  type: 'number',
  required: false,
  min: 0,
  max: 200,
  unit: 'µm',
  default: 40,
};
const minThickness: RxField = {
  key: 'minThicknessMm',
  label: 'Minimum thickness',
  type: 'number',
  required: false,
  min: 0.2,
  max: 3,
  unit: 'mm',
};

const FIXED: RxField[] = [
  material,
  method,
  shade,
  marginType,
  contact,
  occlusion,
  cementGap,
  minThickness,
  notes,
];

const IMPLANT: RxField[] = [
  { key: 'implantSystem', label: 'Implant system', type: 'text', required: true },
  { key: 'platform', label: 'Platform / diameter', type: 'text', required: false },
  { key: 'scanBody', label: 'Scan body', type: 'text', required: true },
  {
    key: 'retention',
    label: 'Retention',
    type: 'select',
    required: true,
    options: [
      { value: 'SCREW', label: 'Screw-retained' },
      { value: 'CEMENT', label: 'Cemented' },
    ],
  },
  material,
  method,
  shade,
  notes,
];

const NIGHT_GUARD: RxField[] = [
  {
    key: 'arch',
    label: 'Arch',
    type: 'select',
    required: true,
    options: [
      { value: 'UPPER', label: 'Upper' },
      { value: 'LOWER', label: 'Lower' },
    ],
  },
  {
    key: 'thicknessMm',
    label: 'Thickness',
    type: 'number',
    required: true,
    min: 0.5,
    max: 5,
    unit: 'mm',
    default: 2,
  },
  {
    key: 'hardness',
    label: 'Hard / soft',
    type: 'select',
    required: true,
    options: [
      { value: 'HARD', label: 'Hard' },
      { value: 'SOFT', label: 'Soft' },
      { value: 'DUAL', label: 'Dual laminate' },
    ],
  },
  method,
  notes,
];

const GENERIC: RxField[] = [method, notes];

export function defaultRxForm(caseTypeCode: string, category: string): RxForm {
  if (category === 'IMPLANT') return { version: 1, fields: IMPLANT };
  if (caseTypeCode === 'NIGHT_GUARD') return { version: 1, fields: NIGHT_GUARD };
  if (category === 'FIXED' || category === 'AESTHETIC') {
    return caseTypeCode === 'SMILE_DESIGN'
      ? { version: 1, fields: [shade, notes] }
      : { version: 1, fields: FIXED };
  }
  return { version: 1, fields: GENERIC };
}
