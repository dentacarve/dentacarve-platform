/**
 * Seed data for mock mode. Catalogue (case types, tiers, price card, workflow
 * labels) comes straight from @dd/shared seeds so mock and API agree.
 */
import {
  CASE_TYPE_SEEDS,
  type CaseDetail,
  type CaseNoteDto,
  type CaseTypeDto,
  DEFAULT_WORKFLOW,
  INR_PRICE_CARD,
  type Me,
  type NotificationDto,
  type Organization,
  TIER_SEEDS,
  type TierDto,
  USD_PRICE_CARD,
} from '@dd/shared';

/** CaseDetail + mock-only bookkeeping. */
export type MockCase = CaseDetail & {
  designerNotes: CaseNoteDto[];
  /** mock-only: when the case auto-advances next */
  nextStepAt?: number;
  paid?: boolean;
};

export const DEMO_OTP = '246810';

const iso = (msFromNow: number) => new Date(Date.now() + msFromNow).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;

export function statusLabel(code: string): string {
  const s = DEFAULT_WORKFLOW.statuses.find((x) => x.code === code);
  return s?.customerLabel ?? s?.label ?? code;
}

export function statusCategory(code: string): string {
  return DEFAULT_WORKFLOW.statuses.find((x) => x.code === code)?.category ?? 'production';
}

type Event = CaseDetail['timeline'][number];
type Version = CaseDetail['designVersions'][number];
type CaseFile = CaseDetail['files'][number];

/** Full status event from the short form used in seeds. */
export function ev(
  fromStatus: string | null,
  toStatus: string,
  at: string,
  reasonCode: string | null = null,
  actorType = 'SYSTEM',
): Event {
  return {
    fromStatus,
    toStatus,
    label: statusLabel(toStatus),
    at,
    reasonCode,
    note: null,
    actorType,
  };
}

let noteSeq = 0;
/** Full CaseNoteDto (customer-visible) from the short form used in seeds. */
export function note(
  author: string,
  body: string,
  at: string,
  opts: { fromCustomer?: boolean; designVersionId?: string | null } = {},
): CaseNoteDto {
  noteSeq += 1;
  return {
    id: `cnt_${Date.parse(at) || Date.now()}_${noteSeq}`,
    body,
    visibility: 'CUSTOMER',
    authorName: author,
    fromCustomer: opts.fromCustomer ?? false,
    designVersionId: opts.designVersionId ?? null,
    source: 'NOTE',
    createdAt: at,
    author,
    at,
  };
}

export function dv(id: string, number: number, submittedAt: string, status = 'SUBMITTED'): Version {
  return { id, number, status, submittedAt, previewReady: true };
}

export function caseTypeName(code: string): string {
  return CASE_TYPE_SEEDS.find((c) => c.code === code)?.name ?? code;
}
export function tierName(code: string): string {
  return TIER_SEEDS.find((t) => t.code === code)?.name ?? code;
}

/** Defaults for CaseDetail fields the mock doesn't model in detail. */
export function detailDefaults(
  c: Pick<CaseDetail, 'id' | 'caseTypeCode' | 'tierCode' | 'status'>,
): Pick<
  CaseDetail,
  | 'orderId'
  | 'caseTypeName'
  | 'tierName'
  | 'statusCategory'
  | 'activity'
  | 'priceSnapshot'
  | 'creditsCenti'
  | 'approvedVersionId'
  | 'submittedAt'
  | 'approvedAt'
  | 'paidAt'
  | 'releasedAt'
  | 'filesReleased'
  | 'coveredByCredits'
> {
  return {
    orderId: `ord_${c.id}`,
    caseTypeName: caseTypeName(c.caseTypeCode),
    tierName: tierName(c.tierCode),
    statusCategory: statusCategory(c.status),
    activity: [],
    priceSnapshot: null,
    creditsCenti: null,
    approvedVersionId: null,
    submittedAt: null,
    approvedAt: null,
    paidAt: null,
    releasedAt: null,
    filesReleased: c.status === 'FILES_RELEASED' || c.status === 'COMPLETED',
    coveredByCredits: null,
  };
}

export const caseTypes: CaseTypeDto[] = CASE_TYPE_SEEDS.map((c, i) => ({
  id: `ct_${i + 1}`,
  code: c.code,
  name: c.name,
  category: c.category,
  basis: c.basis,
  creditWeightCenti: c.creditWeightCenti,
  eligibleTierCodes: c.eligibleTierCodes,
  inputs: c.inputs,
  minUnits: c.minUnits,
  maxUnits: c.maxUnits,
  requiresConsecutiveTeeth: c.requiresConsecutiveTeeth,
  rxFormVersionId: null,
  rxForm: null,
  icon: c.icon,
  sortOrder: c.sortOrder,
}));

export const tiers: (TierDto & { minDurationMinutes?: number })[] = TIER_SEEDS.map((t, i) => ({
  id: `tier_${i + 1}`,
  code: t.code,
  name: t.name,
  durationMinutes: t.durationMinutes,
  ...(t.minDurationMinutes ? { minDurationMinutes: t.minDurationMinutes } : {}),
  calendar: t.calendar,
  available: true,
  nextAvailableAt: null,
}));

export function unitPrice(caseTypeCode: string, tierCode: string, currency: string): number | null {
  const card = currency === 'INR' ? INR_PRICE_CARD : USD_PRICE_CARD;
  const row = card[caseTypeCode];
  if (!row) return null;
  return (row as Record<string, number | null>)[tierCode] ?? null;
}

export function initialOrg(): Organization {
  return {
    id: 'org_demo',
    typeCode: 'CLINIC',
    displayName: 'Smile Studio, Leeds',
    legalName: 'Smile Studio Ltd',
    countryCode: 'GB',
    billingCurrency: 'USD',
    taxId: null,
    status: 'ACTIVE',
    preferences: {},
    createdAt: iso(-90 * 24 * HOUR),
  };
}

export function initialMe(
  identifier: { type: 'PHONE' | 'EMAIL'; value: string },
  isNew: boolean,
): Me {
  return {
    id: 'usr_demo',
    name: isNew ? null : 'Dr Asha Mehta',
    countryCode: 'GB',
    timeZone: 'Europe/London',
    locale: 'en-GB',
    preferredCurrency: 'USD',
    identifiers: [
      {
        id: 'idf_1',
        type: identifier.type,
        value: identifier.value,
        verified: true,
        isPrimary: true,
      },
      ...(identifier.type === 'PHONE'
        ? [
            {
              id: 'idf_2',
              type: 'EMAIL' as const,
              value: 'asha@smilestudio.example',
              verified: true,
              isPrimary: false,
            },
          ]
        : []),
    ],
    memberships: isNew
      ? []
      : [
          {
            organizationId: 'org_demo',
            organizationName: 'Smile Studio, Leeds',
            roleCode: 'ORG_OWNER',
            permissions: ['cases.create', 'cases.approve', 'billing.pay'],
          },
        ],
    pendingPolicyAcceptances: [],
  };
}

let fileSeq = 100;
export function file(
  kind: CaseFile['kind'],
  name: string,
  size: number,
  slot: string | null = null,
): CaseFile {
  return {
    id: `fil_${++fileSeq}`,
    kind,
    slot,
    displayName: name,
    sizeBytes: size,
    contentType: 'model/stl',
    uploadStatus: 'COMPLETED',
    processingStatus: 'READY',
    designVersionId: null,
    locked: kind.startsWith('OUTPUT') || kind === 'CASE_SUMMARY_PDF',
    sha256: null,
    createdAt: iso(-3 * HOUR),
  };
}

function base(
  ref: string,
  caseTypeCode: string,
  tierCode: string,
  status: string,
  teeth: number[],
  opts: Partial<MockCase> & { dueIn?: number; createdAgo?: number } = {},
): MockCase {
  const price = unitPrice(caseTypeCode, tierCode, 'USD') ?? 0;
  const units = Math.max(1, teeth.length);
  const createdAt = iso(-(opts.createdAgo ?? 6 * HOUR));
  const id = `case_${ref}`;
  return {
    ...detailDefaults({ id, caseTypeCode, tierCode, status }),
    id,
    reference: ref,
    organizationId: 'org_demo',
    caseTypeCode,
    tierCode,
    status,
    statusLabel: statusLabel(status),
    teeth,
    slaDueAt: opts.dueIn !== undefined ? iso(opts.dueIn) : null,
    amountMinor: price * (caseTypeCode === 'NIGHT_GUARD' ? 1 : units),
    currency: 'USD',
    patientReference: opts.patientReference ?? null,
    createdAt,
    updatedAt: iso(-20 * MIN),
    rx: opts.rx ?? { shade: 'A2', material: 'ZIRCONIA', notes: '' },
    rxFormVersionId: null,
    files: opts.files ?? [
      file('SCAN_PREP', 'upper_prep.stl', 18_400_000, 'prep'),
      file('SCAN_OPPOSING', 'lower_opposing.stl', 16_100_000, 'opposing'),
      file('SCAN_BITE', 'bite.stl', 2_300_000, 'bite'),
    ],
    timeline: opts.timeline ?? [
      ev('DRAFT', 'SUBMITTED', createdAt, null),
      ev('SUBMITTED', 'READY_FOR_ASSIGNMENT', iso(-5 * HOUR), null),
      ev('READY_FOR_ASSIGNMENT', 'IN_DESIGN', iso(-4 * HOUR), null),
    ],
    designVersions: opts.designVersions ?? [],
    allowedActions: opts.allowedActions ?? [],
    designerNotes: opts.designerNotes ?? [],
    ...(opts.paid ? { paid: true } : {}),
    ...(opts.intakeChannel ? { intakeChannel: opts.intakeChannel } : {}),
  };
}

export function initialCases(): MockCase[] {
  return [
    base('DC-24817', 'CROWN', 'RUSH', 'PREVIEW_READY', [16], {
      createdAgo: 2 * HOUR,
      patientReference: 'PT-0412',
      designVersions: [dv('dv_24817_1', 1, iso(-80 * MIN)), dv('dv_24817_2', 2, iso(-12 * MIN))],
      allowedActions: ['approve', 'request_changes'],
      designerNotes: [
        note(
          'Ravi (designer)',
          'Distal contact opened 40 µm after your v1 comment. Occlusion checked against the bite scan — light centric contacts on the MB and DL cusps.',
          iso(-12 * MIN),
        ),
        note('QC', 'Margin continuous, min. thickness 0.6 mm everywhere. Passed.', iso(-8 * MIN)),
      ],
      timeline: [
        ev('DRAFT', 'SUBMITTED', iso(-2 * HOUR), null),
        ev('SUBMITTED', 'IN_DESIGN', iso(-110 * MIN), null),
        ev('IN_DESIGN', 'PREVIEW_READY', iso(-80 * MIN), null),
        ev('PREVIEW_READY', 'REVISION_REQUESTED', iso(-60 * MIN), 'CONTACTS'),
        ev('REVISION_REQUESTED', 'PREVIEW_READY', iso(-12 * MIN), null),
      ],
    }),
    base('DC-24801', 'CROWN', 'RUSH', 'IN_QC', [11, 21], { dueIn: 48 * MIN, createdAgo: 2 * HOUR }),
    base('DC-24812', 'IMPLANT_CROWN', 'EXPRESS', 'IN_DESIGN', [36], {
      dueIn: 5 * HOUR + 14 * MIN,
      intakeChannel: 'WHATSAPP',
    }),
    base('DC-24809', 'BRIDGE_UNIT', 'STANDARD', 'ON_HOLD', [24, 25, 26], {
      dueIn: 20 * HOUR,
      designerNotes: [
        note(
          'Intake',
          'Bite scan is missing. The SLA clock is paused until it arrives.',
          iso(-3 * HOUR),
        ),
      ],
      timeline: [
        ev('DRAFT', 'SUBMITTED', iso(-4 * HOUR), null),
        ev('SUBMITTED', 'ON_HOLD', iso(-3 * HOUR), 'MISSING_SCAN'),
      ],
    }),
    base('DC-24795', 'VENEER', 'STANDARD', 'READY_FOR_ASSIGNMENT', [12, 11, 21, 22], {
      dueIn: 19 * HOUR,
    }),
    base('DC-24760', 'CROWN', 'EXPRESS', 'AWAITING_PAYMENT', [26], {
      designVersions: [dv('dv_24760_1', 1, iso(-26 * HOUR))],
      allowedActions: ['pay'],
      createdAgo: 30 * HOUR,
    }),
    base('DC-24788', 'NIGHT_GUARD', 'EXPRESS', 'FILES_RELEASED', [], {
      createdAgo: 28 * HOUR,
      paid: true,
      designVersions: [dv('dv_24788_1', 1, iso(-22 * HOUR))],
      files: [
        file('SCAN_ARCH', 'upper_arch.stl', 21_000_000, 'arch'),
        file('OUTPUT_RESTORATION', 'DC-24788_night_guard.stl', 4_800_000),
        file('OUTPUT_PROJECT', 'DC-24788_project.zip', 12_600_000),
        file('CASE_SUMMARY_PDF', 'DC-24788_summary.pdf', 240_000),
      ],
    }),
    base('DC-24770', 'INLAY_ONLAY', 'STANDARD', 'COMPLETED', [46], {
      createdAgo: 4 * 24 * HOUR,
      paid: true,
    }),
  ];
}

export function initialNotifications(): NotificationDto[] {
  const n = (
    id: string,
    eventCode: string,
    title: string,
    body: string,
    ago: number,
    caseId: string | null,
    read = false,
  ): NotificationDto => ({
    id,
    eventCode,
    title,
    body,
    caseId,
    organizationId: 'org_demo',
    data: {},
    readAt: read ? iso(-ago + MIN) : null,
    createdAt: iso(-ago),
  });
  return [
    n(
      'ntf_1',
      'case.preview_ready',
      'Preview ready',
      'DC-24817 crown 16, version 2 is ready to review and approve.',
      12 * MIN,
      'case_DC-24817',
    ),
    n(
      'ntf_2',
      'case.on_hold',
      'Info needed',
      'DC-24809 bridge needs a bite scan. Clock is paused until it arrives.',
      3 * HOUR,
      'case_DC-24809',
    ),
    n(
      'ntf_3',
      'payment.received',
      'Payment received',
      '$17.00 for DC-24788. Invoice DC-INV-2026-0412 is in Billing.',
      4 * HOUR,
      'case_DC-24788',
      true,
    ),
    n(
      'ntf_4',
      'case.files_released',
      'Files delivered',
      'DC-24788 night guard files are ready to download.',
      26 * HOUR,
      'case_DC-24788',
      true,
    ),
    n(
      'ntf_5',
      'plan.renewal',
      'Plan renews 1 Jan',
      'Clinic Pro, $249. You have 12 credits left this month.',
      4 * 24 * HOUR,
      null,
      true,
    ),
  ];
}
