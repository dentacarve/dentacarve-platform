/**
 * Default case-type catalogue (seed data, admin-editable — C-03/C-04/FR-162).
 * Credit weights from reports/Dental design business case.md (price card).
 * Weights are centi-credits: 250 = 2.5 credits.
 */
import type { PriceBasis } from '../enums';
import type { InputSlot } from '../schemas/catalog';
import { INTAKE_SLOTS } from '../customer/intake';

export interface CaseTypeSeed {
  code: string;
  name: string;
  category: 'FIXED' | 'IMPLANT' | 'REMOVABLE' | 'ORTHO' | 'SURGICAL' | 'AESTHETIC';
  basis: PriceBasis;
  creditWeightCenti: number;
  eligibleTierCodes: string[];
  inputs: InputSlot[];
  minUnits: number | null;
  maxUnits: number | null;
  requiresConsecutiveTeeth: boolean;
  skill: string;
  aiExpectation: 'NONE' | 'DRAFT' | 'ASSIST';
  sortOrder: number;
  icon: string;
  regulatoryNotes?: string;
}

const MESH = ['stl', 'ply', 'obj', 'zip'];
const prep: InputSlot = {
  code: 'prep',
  label: 'Prepared arch scan',
  kinds: ['SCAN_PREP'],
  required: true,
  extensions: MESH,
  maxFiles: 1,
};
const opposing: InputSlot = {
  code: 'opposing',
  label: 'Opposing arch scan',
  kinds: ['SCAN_OPPOSING'],
  required: true,
  extensions: MESH,
  maxFiles: 1,
};
const bite: InputSlot = {
  code: 'bite',
  label: 'Bite scan',
  kinds: ['SCAN_BITE'],
  required: true,
  extensions: MESH,
  maxFiles: 2,
};
const arch: InputSlot = {
  code: 'arch',
  label: 'Arch scan(s)',
  kinds: ['SCAN_ARCH'],
  required: true,
  extensions: MESH,
  maxFiles: 2,
};
const cbct: InputSlot = {
  code: 'cbct',
  label: 'CBCT (DICOM folder or ZIP)',
  kinds: ['CBCT_DICOM'],
  required: true,
  extensions: ['dcm', 'zip'],
  maxFiles: 1,
};
const photos = (required: boolean): InputSlot => ({
  code: 'photos',
  label: 'Photos',
  kinds: ['PHOTO'],
  required,
  extensions: ['jpg', 'jpeg', 'png', 'heic'],
  maxFiles: 12,
});
const attachments: InputSlot = {
  code: 'attachments',
  label: 'Other attachments',
  kinds: ['ATTACHMENT', 'XRAY'],
  required: false,
  extensions: ['pdf', 'jpg', 'jpeg', 'png'],
  maxFiles: 10,
};

const ALL_TIERS = ['STANDARD', 'EXPRESS', 'RUSH'];
const NO_RUSH = ['STANDARD', 'EXPRESS'];

export const CASE_TYPE_SEEDS: CaseTypeSeed[] = [
  {
    code: 'CROWN',
    name: 'Crown',
    category: 'FIXED',
    basis: 'PER_UNIT',
    creditWeightCenti: 100,
    eligibleTierCodes: ALL_TIERS,
    inputs: [prep, opposing, bite, attachments],
    minUnits: 1,
    maxUnits: 16,
    requiresConsecutiveTeeth: false,
    skill: 'crown_bridge',
    aiExpectation: 'DRAFT',
    sortOrder: 10,
    icon: 'crown',
  },
  {
    code: 'BRIDGE_UNIT',
    name: 'Bridge (per unit)',
    category: 'FIXED',
    basis: 'PER_UNIT',
    creditWeightCenti: 100,
    eligibleTierCodes: ALL_TIERS,
    inputs: [prep, opposing, bite, attachments],
    minUnits: 3,
    maxUnits: 14,
    requiresConsecutiveTeeth: true,
    skill: 'crown_bridge',
    aiExpectation: 'ASSIST',
    sortOrder: 20,
    icon: 'bridge',
  },
  {
    code: 'INLAY_ONLAY',
    name: 'Inlay / onlay',
    category: 'FIXED',
    basis: 'PER_UNIT',
    creditWeightCenti: 100,
    eligibleTierCodes: ALL_TIERS,
    inputs: [prep, opposing, bite, attachments],
    minUnits: 1,
    maxUnits: 8,
    requiresConsecutiveTeeth: false,
    skill: 'crown_bridge',
    aiExpectation: 'DRAFT',
    sortOrder: 30,
    icon: 'inlay',
  },
  {
    code: 'VENEER',
    name: 'Veneer',
    category: 'AESTHETIC',
    basis: 'PER_UNIT',
    creditWeightCenti: 100,
    eligibleTierCodes: ALL_TIERS,
    inputs: [prep, opposing, bite, photos(false), attachments],
    minUnits: 1,
    maxUnits: 12,
    requiresConsecutiveTeeth: false,
    skill: 'aesthetic',
    aiExpectation: 'ASSIST',
    sortOrder: 40,
    icon: 'veneer',
  },
  {
    code: 'IMPLANT_CROWN',
    name: 'Implant crown (stock Ti-base, screw-retained)',
    category: 'IMPLANT',
    basis: 'PER_UNIT',
    creditWeightCenti: 200,
    eligibleTierCodes: ALL_TIERS,
    inputs: [{ ...prep, label: 'Arch scan with scan body' }, opposing, bite, attachments],
    minUnits: 1,
    maxUnits: 8,
    requiresConsecutiveTeeth: false,
    skill: 'implant',
    aiExpectation: 'ASSIST',
    sortOrder: 50,
    icon: 'implant',
  },
  {
    code: 'CUSTOM_ABUTMENT',
    name: 'Custom abutment + crown',
    category: 'IMPLANT',
    basis: 'PER_UNIT',
    creditWeightCenti: 250,
    eligibleTierCodes: ALL_TIERS,
    inputs: [{ ...prep, label: 'Arch scan with scan body' }, opposing, bite, attachments],
    minUnits: 1,
    maxUnits: 8,
    requiresConsecutiveTeeth: false,
    skill: 'implant',
    aiExpectation: 'NONE',
    sortOrder: 60,
    icon: 'abutment',
    regulatoryNotes:
      'US: switched off until regulatory advice (custom abutments may be FDA-regulated devices).',
  },
  {
    code: 'SURGICAL_GUIDE',
    name: 'Surgical guide (incl. planning)',
    category: 'SURGICAL',
    basis: 'PER_CASE',
    creditWeightCenti: 900,
    eligibleTierCodes: ALL_TIERS,
    inputs: [cbct, arch, attachments],
    minUnits: 1,
    maxUnits: 16,
    requiresConsecutiveTeeth: false,
    skill: 'guided_surgery',
    aiExpectation: 'NONE',
    sortOrder: 70,
    icon: 'guide',
  },
  {
    code: 'NIGHT_GUARD',
    name: 'Night guard / splint',
    category: 'REMOVABLE',
    basis: 'PER_ARCH',
    creditWeightCenti: 200,
    eligibleTierCodes: ALL_TIERS,
    inputs: [arch, bite, attachments],
    minUnits: 1,
    maxUnits: 2,
    requiresConsecutiveTeeth: false,
    skill: 'removable',
    aiExpectation: 'DRAFT',
    sortOrder: 80,
    icon: 'nightguard',
  },
  {
    code: 'DENTURE_ARCH',
    name: 'Complete denture (per arch)',
    category: 'REMOVABLE',
    basis: 'PER_ARCH',
    creditWeightCenti: 800,
    eligibleTierCodes: NO_RUSH,
    inputs: [arch, bite, photos(false), attachments],
    minUnits: 1,
    maxUnits: 2,
    requiresConsecutiveTeeth: false,
    skill: 'denture',
    aiExpectation: 'ASSIST',
    sortOrder: 90,
    icon: 'denture',
  },
  {
    code: 'ALIGNER_CASE',
    name: 'Clear aligner setup and staging',
    category: 'ORTHO',
    basis: 'PER_CASE',
    creditWeightCenti: 1000,
    eligibleTierCodes: NO_RUSH,
    inputs: [arch, bite, photos(false), attachments],
    minUnits: null,
    maxUnits: null,
    requiresConsecutiveTeeth: false,
    skill: 'ortho',
    aiExpectation: 'ASSIST',
    sortOrder: 100,
    icon: 'aligner',
  },
  {
    code: 'SMILE_DESIGN',
    name: 'Smile design / mock-up',
    category: 'AESTHETIC',
    basis: 'PER_CASE',
    creditWeightCenti: 400,
    eligibleTierCodes: ALL_TIERS,
    inputs: [arch, photos(true), attachments],
    minUnits: null,
    maxUnits: null,
    requiresConsecutiveTeeth: false,
    skill: 'aesthetic',
    aiExpectation: 'ASSIST',
    sortOrder: 110,
    icon: 'smile',
  },
];

/**
 * Hidden placeholder for upload-first intake drafts (see customer/intake.ts).
 * Kept OUT of CASE_TYPE_SEEDS (no prices, never listed): disabled, so pricing,
 * catalogues and quotes skip it, and a case cannot be submitted while it has it.
 * The API upserts it on first use.
 */
export const UNSPECIFIED_CASE_TYPE_SEED: CaseTypeSeed = {
  code: 'UNSPECIFIED',
  name: 'Not chosen yet',
  category: 'FIXED',
  basis: 'PER_CASE',
  creditWeightCenti: 0,
  eligibleTierCodes: [],
  inputs: [...INTAKE_SLOTS],
  minUnits: null,
  maxUnits: null,
  requiresConsecutiveTeeth: false,
  skill: 'general',
  aiExpectation: 'NONE',
  sortOrder: 9999,
  icon: 'upload',
};
