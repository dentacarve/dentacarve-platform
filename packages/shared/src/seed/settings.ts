/** Seeded setting overrides (on top of code defaults in settings-registry). */
import type { SettingOverride } from '../settings-registry';
import { GLOBAL_SCOPE_ID } from '../settings-registry';

export const SETTING_SEEDS: SettingOverride[] = [
  // C-38: others -> EMAIL, India -> SMS (MSG91) + email.
  {
    key: 'otp.channels',
    scopeType: 'GLOBAL',
    scopeId: GLOBAL_SCOPE_ID,
    value: { channels: ['EMAIL'], emailProvider: 'RESEND' },
  },
  {
    key: 'otp.channels',
    scopeType: 'COUNTRY',
    scopeId: 'IN',
    value: { channels: ['SMS', 'EMAIL'], smsProvider: 'MSG91', emailProvider: 'RESEND' },
  },
];

/** Reference lists (C-06/C-44) — data rows, activate/deactivate in admin. */
export const REFERENCE_LIST_SEEDS: Record<string, { code: string; label: string }[]> = {
  ORG_TYPE: [
    { code: 'CLINIC', label: 'Clinic' },
    { code: 'LAB', label: 'Lab' },
    { code: 'INDIVIDUAL', label: 'Individual practitioner' },
    { code: 'OTHER', label: 'Other' },
    { code: 'INTERNAL', label: 'Platform (internal)' },
  ],
  MANUFACTURING_METHOD: [
    { code: 'MILL', label: 'Milling' },
    { code: 'PRINT', label: '3D printing' },
  ],
  MATERIAL: [
    { code: 'ZIRCONIA', label: 'Zirconia' },
    { code: 'LITHIUM_DISILICATE', label: 'Lithium disilicate' },
    { code: 'PMMA', label: 'PMMA (temporary)' },
    { code: 'PRINTED_RESIN', label: 'Printed permanent resin' },
    { code: 'COMPOSITE', label: 'Composite' },
    { code: 'METAL', label: 'Metal / PFM' },
  ],
  HOLD_REASON: [
    { code: 'MISSING_SCAN', label: 'Scan missing' },
    { code: 'POOR_SCAN', label: 'Scan quality too low' },
    { code: 'MARGIN_UNCLEAR', label: 'Margin not visible' },
    { code: 'RX_INCOMPLETE', label: 'Rx incomplete' },
    { code: 'CLARIFICATION', label: 'Clarification needed' },
  ],
  QC_FAIL_REASON: [
    { code: 'MARGIN', label: 'Margin' },
    { code: 'CONTACTS', label: 'Contacts' },
    { code: 'OCCLUSION', label: 'Occlusion' },
    { code: 'THICKNESS', label: 'Minimum thickness' },
    { code: 'ANATOMY', label: 'Anatomy / aesthetics' },
    { code: 'RX_MISMATCH', label: 'Does not match Rx' },
  ],
  TOOTH_ROLE: [
    { code: 'PREP', label: 'Prepared tooth' },
    { code: 'PONTIC', label: 'Pontic' },
    { code: 'IMPLANT', label: 'Implant site' },
    { code: 'ABUTMENT', label: 'Abutment' },
  ],
};
