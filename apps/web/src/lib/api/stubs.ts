/**
 * Preview data used ONLY when an intended Phase 2 route is not deployed yet
 * (API answers "Cannot GET …"). Shapes are the @dd/shared Phase 2 DTOs; the
 * catalogue parts come from the @dd/shared seeds so they match the API seed.
 * Pages show a "Preview data" badge whenever a value comes from here.
 */
import {
  ALL_PERMISSION_CODES,
  CASE_TYPE_SEEDS,
  DEFAULT_WORKFLOW,
  INR_PRICE_CARD,
  MODULE_SEEDS,
  PLAN_SEEDS,
  ROLE_SEEDS,
  TIER_SEEDS,
  USD_PRICE_CARD,
  defaultRxForm,
  type AdminCaseTypeDto,
  type AdminOrgDto,
  type AdminPaymentDto,
  type AdminTierDto,
  type AdminUserDto,
  type AppVersionGateDto,
  type DashboardKpis,
  type DesignerProfileDto,
  type EarningsSummary,
  type ErrorGroupDto,
  type HealthSummary,
  type InvoiceDto,
  type JobRunDto,
  type OtaReleaseDto,
  type PermissionDto,
  type PlanDto,
  type PricingRuleDto,
  type PricingRuleSetDto,
  type QcChecklistItem,
  type QueueItem,
  type RoleDto,
  type SlaRisk,
  type WorkflowDto,
} from '@dd/shared';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const iso = (msFromNow: number) => new Date(Date.now() + msFromNow).toISOString();
const ctName = (code: string) => CASE_TYPE_SEEDS.find((c) => c.code === code)?.name ?? code;
const tierName = (code: string) => TIER_SEEDS.find((t) => t.code === code)?.name ?? code;

export const STUB_ME = 'stub-designer-me';

function risk(minutes: number, tier: string): SlaRisk {
  const total = TIER_SEEDS.find((t) => t.code === tier)?.durationMinutes ?? 1440;
  if (minutes <= 0) return 'BREACHED';
  return minutes <= total * 0.25 ? 'AT_RISK' : 'ON_TRACK';
}

function q(
  ref: string,
  type: string,
  units: number,
  tier: string,
  dueMin: number,
  status: string,
  mine: boolean,
  rev = 0,
  version = 0,
): QueueItem {
  return {
    caseId: `stub-${ref}`,
    reference: ref,
    status,
    caseTypeCode: type,
    caseTypeName: ctName(type),
    skill: CASE_TYPE_SEEDS.find((c) => c.code === type)?.skill ?? null,
    tierCode: tier,
    tierName: tierName(tier),
    units,
    creditsCenti: (CASE_TYPE_SEEDS.find((c) => c.code === type)?.creditWeightCenti ?? 100) * units,
    slaDueAt: iso(dueMin * MIN),
    minutesRemaining: dueMin,
    slaRisk: status === 'ON_HOLD' ? 'PAUSED' : risk(dueMin, tier),
    assignedDesignerId: mine ? STUB_ME : null,
    assignedDesignerName: mine ? 'You' : null,
    qcReviewerId: null,
    latestVersion: version,
    revisionCount: rev,
    canClaim: !mine,
    submittedAt: iso(-3 * HOUR),
  };
}

export const stubQueue = (): QueueItem[] => [
  q('DF-24790', 'BRIDGE_UNIT', 3, 'EXPRESS', 38, 'IN_DESIGN', true),
  q('DF-24817', 'CROWN', 1, 'RUSH', 72, 'REVISION_REQUESTED', true, 1, 1),
  q('DF-24779', 'IMPLANT_CROWN', 1, 'EXPRESS', 190, 'IN_DESIGN', true, 0, 1),
  q('DF-24822', 'IMPLANT_CROWN', 1, 'RUSH', 125, 'READY_FOR_ASSIGNMENT', false),
  q('DF-24831', 'VENEER', 2, 'EXPRESS', 280, 'READY_FOR_ASSIGNMENT', false),
  q('DF-24805', 'NIGHT_GUARD', 1, 'STANDARD', 555, 'READY_FOR_ASSIGNMENT', false),
  q('DF-24799', 'CROWN', 1, 'STANDARD', 870, 'READY_FOR_ASSIGNMENT', false),
  q('DF-24808', 'INLAY_ONLAY', 1, 'STANDARD', 1085, 'READY_FOR_ASSIGNMENT', false),
];

export const stubQcQueue = (): QueueItem[] => [
  {
    ...q('DF-24786', 'CROWN', 1, 'EXPRESS', 180, 'IN_QC', false, 0, 1),
    assignedDesignerId: 'stub-sana',
    assignedDesignerName: 'Sana Q.',
    canClaim: false,
  },
  {
    ...q('DF-24781', 'SURGICAL_GUIDE', 1, 'STANDARD', 540, 'IN_QC', false, 0, 2),
    assignedDesignerId: 'stub-rahul',
    assignedDesignerName: 'Rahul M.',
    canClaim: false,
  },
];

export const stubProfile = (userId: string, name: string | null): DesignerProfileDto => ({
  userId,
  name,
  roleCode: 'DESIGNER',
  isFreelancer: false,
  skills: ['CROWN_BRIDGE', 'IMPLANT', 'REMOVABLE'],
  seniority: 'Senior',
  timeZone: 'Asia/Kolkata',
  shiftStartMinute: 6 * 60,
  shiftEndMinute: 14 * 60,
  capacityPerDay: 25,
  maxActiveCases: 6,
  payoutCurrency: 'USD',
  rateCard: { defaultPerCreditMinor: 350, byCaseType: {} },
  active: true,
  activeCases: 3,
  onShift: true,
});

export const QC_REASONS = [
  { code: 'MARGIN', label: 'Margin' },
  { code: 'THICKNESS', label: 'Thickness' },
  { code: 'CONTACTS', label: 'Contacts' },
  { code: 'OCCLUSION', label: 'Occlusion' },
  { code: 'MESH_ERROR', label: 'Mesh error' },
  { code: 'RX_MISMATCH', label: 'Rx mismatch' },
  { code: 'FILE_NAMING', label: 'File naming' },
];

export const stubChecklist = (): QcChecklistItem[] => [
  { code: 'MARGIN', label: 'Margin line traced and closed', required: true, reasonCode: 'MARGIN' },
  {
    code: 'CONTACTS',
    label: 'Proximal contacts within Rx tolerance',
    required: true,
    reasonCode: 'CONTACTS',
  },
  {
    code: 'OCCLUSION',
    label: 'Occlusion: light, even contact, no prematurities',
    required: true,
    reasonCode: 'OCCLUSION',
  },
  { code: 'THICKNESS', label: 'Minimum thickness met', required: true, reasonCode: 'THICKNESS' },
  { code: 'CEMENT_GAP', label: 'Cement gap per preset', required: false, reasonCode: null },
  {
    code: 'MANIFOLD',
    label: 'Mesh watertight and manifold',
    required: true,
    reasonCode: 'MESH_ERROR',
  },
  {
    code: 'NAMING',
    label: 'File names follow the naming rule',
    required: true,
    reasonCode: 'FILE_NAMING',
  },
];

export const stubEarnings = (): EarningsSummary => {
  const rows: [string, number, number, 'PENDING' | 'APPROVED' | 'PAID'][] = [
    ['DF-24702', 100, 350, 'PAID'],
    ['DF-24711', 300, 1050, 'PAID'],
    ['DF-24733', 200, 700, 'APPROVED'],
    ['DF-24741', 200, 700, 'APPROVED'],
    ['DF-24750', 200, 700, 'PENDING'],
  ];
  const items = rows.map(([ref, credits, amt, status], i) => ({
    id: `stub-earn-${i}`,
    designerUserId: STUB_ME,
    caseId: `stub-${ref}`,
    caseReference: ref,
    type: 'CASE' as const,
    creditsCenti: credits,
    amountMinor: amt,
    currency: 'USD',
    status,
    note: null,
    createdAt: iso(-(i + 1) * DAY),
    paidAt: status === 'PAID' ? iso(-i * DAY) : null,
  }));
  const totals = (['PENDING', 'APPROVED', 'PAID'] as const).map((s) => ({
    currency: 'USD',
    status: s,
    amountMinor: items.filter((i) => i.status === s).reduce((a, b) => a + b.amountMinor, 0),
  }));
  return { items, nextCursor: null, totals };
};

// ------------------------------------------------------------------ admin

export const stubKpis = (): DashboardKpis => ({
  generatedAt: new Date().toISOString(),
  casesByStatus: Object.entries({
    SUBMITTED: 3,
    INTAKE_REVIEW: 4,
    ON_HOLD: 2,
    READY_FOR_ASSIGNMENT: 7,
    ASSIGNED: 3,
    IN_DESIGN: 9,
    IN_QC: 4,
    PREVIEW_READY: 6,
    REVISION_REQUESTED: 2,
    AWAITING_PAYMENT: 5,
    PAYMENT_VERIFICATION: 2,
  }).map(([status, count]) => ({ status, count })),
  sla: { atRisk: 3, breached: 0, onTrack: 31, paused: 2 },
  revenueByDay: Array.from({ length: 14 }, (_, i) => {
    const day = new Date(Date.now() - (13 - i) * DAY).toISOString().slice(0, 10);
    return [
      { day, currency: 'USD', amountMinor: 30000 + ((i * 7919) % 25000) },
      { day, currency: 'INR', amountMinor: 1200000 + ((i * 104729) % 900000) },
    ];
  }).flat(),
  pendingBankTransfers: 2,
  orphanedPayments: 0,
  designerUtilisation: [
    ['stub-rahul', 'Rahul M.', 4, 6, 12],
    ['stub-sana', 'Sana Q.', 5, 6, 15],
    ['stub-meera', 'Meera K.', 2, 6, 9],
    ['stub-arjun', 'Arjun P.', 3, 5, 11],
  ].map(([userId, name, a, m, c]) => ({
    userId: userId as string,
    name: name as string,
    activeCases: a as number,
    maxActiveCases: m as number,
    utilisationBps: Math.round(((a as number) / (m as number)) * 10_000),
    completedLast7d: c as number,
  })),
});

export const stubAdminQueue = (): QueueItem[] =>
  [...stubQueue(), ...stubQcQueue()].map((c, i) =>
    c.assignedDesignerId === STUB_ME
      ? { ...c, assignedDesignerId: 'stub-rahul', assignedDesignerName: 'Rahul M.' }
      : i % 4 === 3
        ? c
        : c,
  );

export const stubCaseTypes = (): AdminCaseTypeDto[] =>
  CASE_TYPE_SEEDS.map((c) => ({
    id: `stub-${c.code}`,
    code: c.code,
    name: c.name,
    category: c.category,
    basis: c.basis,
    enabled: true,
    creditWeightCenti: c.creditWeightCenti,
    eligibleTierCodes: [...c.eligibleTierCodes],
    inputs: c.inputs.map((i) => ({ ...i, kinds: [...i.kinds], extensions: [...i.extensions] })),
    minUnits: c.minUnits,
    maxUnits: c.maxUnits,
    requiresConsecutiveTeeth: c.requiresConsecutiveTeeth,
    skill: c.skill,
    qcChecklist: stubChecklist(),
    icon: c.icon,
    sortOrder: c.sortOrder,
    rxForm: {
      id: `stub-rx-${c.code}`,
      version: 1,
      schema: defaultRxForm(c.code, c.category),
      publishedAt: iso(-11 * DAY),
    },
    updatedAt: iso(-11 * DAY),
  }));

export const stubTiers = (): AdminTierDto[] =>
  TIER_SEEDS.map((t) => ({
    id: `stub-${t.code}`,
    code: t.code,
    name: t.name,
    durationMinutes: t.durationMinutes,
    minDurationMinutes: t.minDurationMinutes ?? null,
    calendar: t.calendar,
    timeZone: t.timeZone,
    capacityLimit: t.capacityLimit,
    whenFull: t.whenFull,
    priceMultiplierBps: t.priceMultiplierBps,
    enabled: true,
    sortOrder: t.sortOrder,
  }));

function rulesFor(currency: 'USD' | 'INR', setId: string, draft: boolean): PricingRuleDto[] {
  const card = currency === 'INR' ? INR_PRICE_CARD : USD_PRICE_CARD;
  const rules: PricingRuleDto[] = [];
  for (const [code, prices] of Object.entries(card))
    for (const tier of ['STANDARD', 'EXPRESS', 'RUSH'] as const) {
      const p = prices[tier];
      if (p === null) continue;
      rules.push({
        id: `${setId}-${code}-${tier}`,
        kind: 'BASE',
        code: null,
        label: null,
        caseTypeCode: code,
        tierCode: tier,
        planCode: null,
        countryCode: null,
        organizationId: null,
        basis: CASE_TYPE_SEEDS.find((c) => c.code === code)?.basis ?? 'PER_UNIT',
        unitAmountMinor: draft && code === 'NIGHT_GUARD' && tier === 'EXPRESS' ? p - 200 : p,
        minimumMinor: null,
        adjustmentBps: null,
        adjustmentMinor: null,
        fixedPer: null,
        priority: 0,
        stackGroup: null,
        minUnits: null,
        active: true,
      });
    }
  rules.push({
    id: `${setId}-vol`,
    kind: 'MODIFIER',
    code: 'VOLUME_10',
    label: 'Volume discount (10+ units, 5%)',
    caseTypeCode: null,
    tierCode: null,
    planCode: null,
    countryCode: null,
    organizationId: null,
    basis: null,
    unitAmountMinor: null,
    minimumMinor: null,
    adjustmentBps: -500,
    adjustmentMinor: null,
    fixedPer: null,
    priority: 10,
    stackGroup: 'volume',
    minUnits: 10,
    active: true,
  });
  return rules;
}

export const stubRuleSets = (): PricingRuleSetDto[] =>
  (
    [
      ['stub-usd-2', 'USD-DEFAULT', 2, 'USD', 'DRAFT', 20 * DAY],
      ['stub-usd-1', 'USD-DEFAULT', 1, 'USD', 'PUBLISHED', -11 * DAY],
      ['stub-inr-1', 'INR-DEFAULT', 1, 'INR', 'PUBLISHED', -11 * DAY],
    ] as const
  ).map(([id, code, version, currency, status, eff]) => {
    const rules = rulesFor(currency, id, status === 'DRAFT');
    return {
      id,
      code,
      version,
      currency,
      status,
      effectiveFrom: iso(eff),
      effectiveTo: null,
      notes: status === 'DRAFT' ? 'Night guard express −$2' : null,
      publishedAt: status === 'PUBLISHED' ? iso(eff) : null,
      ruleCount: rules.length,
      rules,
      createdAt: iso(-12 * DAY),
    };
  });

export const stubWorkflows = (): WorkflowDto[] => [
  {
    id: 'stub-wf-2',
    code: DEFAULT_WORKFLOW.code,
    version: DEFAULT_WORKFLOW.version,
    name: DEFAULT_WORKFLOW.name,
    caseTypeCode: null,
    status: 'PUBLISHED',
    active: true,
    publishedAt: iso(-11 * DAY),
    caseCount: 47,
    definition: DEFAULT_WORKFLOW,
    createdAt: iso(-11 * DAY),
  },
];

export const stubPlans = (): PlanDto[] =>
  PLAN_SEEDS.map((p) => ({
    id: `stub-${p.code}`,
    code: p.code,
    version: 1,
    name: p.name,
    period: p.period,
    currency: p.currency,
    priceMinor: p.priceMinor,
    prices: { [p.currency]: p.priceMinor },
    includedCreditsCenti: p.includedCreditsCenti,
    overageUnitMinor: p.overageUnitMinor,
    perCaseDiscountBps: null,
    rolloverPeriods: p.rolloverPeriods,
    rolloverMaxCenti: null,
    defaultTierCode: p.defaultTierCode,
    includedTierCodes: [],
    includedRushUpgrades: p.includedRushUpgrades,
    eligibleCaseTypeCodes: [],
    perks: p.perks,
    visibility: p.visibility,
    organizationId: null,
    active: true,
    sortOrder: p.sortOrder,
  }));

export const stubOrgs = (): AdminOrgDto[] =>
  (
    [
      ['Brightline Dental Lab', 'LAB', 'GB', 'USD', 'LAB_100', 8200, 4, 112],
      ['Harbour Dental Studio', 'LAB', 'AU', 'USD', 'LAB_300', 21400, 6, 402],
      ['Northgate Smiles', 'CLINIC', 'US', 'USD', 'CLINIC_PRO', 0, 3, 64],
      ['Shree Dental Clinic', 'CLINIC', 'IN', 'INR', 'CLINIC_STARTER', 400, 2, 19],
      ['Demo Dental Clinic', 'CLINIC', 'IN', 'INR', null, null, 3, 12],
    ] as const
  ).map(([name, type, cc, cur, plan, credits, members, cases], i) => ({
    id: `stub-org-${i}`,
    displayName: name,
    typeCode: type,
    countryCode: cc,
    billingCurrency: cur,
    status: 'ACTIVE',
    isInternal: false,
    memberCount: members,
    caseCount: cases,
    planCode: plan,
    creditsBalanceCenti: credits,
    createdAt: iso(-(30 + i * 9) * DAY),
  }));

export const stubUsers = (): AdminUserDto[] =>
  [
    ['Platform Admin', 'a••••@dentaforge.local', 'DentaCarve Platform', true, 'SUPER_ADMIN'],
    ['Demo Designer', 'd•••••••@dentaforge.local', 'DentaCarve Platform', true, 'DESIGNER'],
    ['Dr Demo', '+91•••••43210', 'Demo Dental Clinic', false, 'ORG_OWNER'],
  ].map(([name, ident, org, internal, role], i) => ({
    id: `stub-user-${i}`,
    name: name as string,
    identifiers: [
      {
        type: (ident as string).startsWith('+') ? 'PHONE' : 'EMAIL',
        value: ident as string,
        verified: true,
      },
    ],
    status: 'ACTIVE',
    memberships: [
      {
        organizationId: `stub-org-x${i}`,
        organizationName: org as string,
        isInternal: internal as boolean,
        roleCode: role as string,
        status: 'ACTIVE',
      },
    ],
    createdAt: iso(-(20 + i) * DAY),
    lastLoginAt: iso(-(i + 1) * HOUR),
  }));

export const stubRoles = (): RoleDto[] =>
  ROLE_SEEDS.map((r) => ({
    code: r.code,
    name: r.name,
    description: r.description,
    scope: r.scope,
    permissions: r.permissions === '*' ? [...ALL_PERMISSION_CODES] : r.permissions,
  }));

export const stubPermissions = (): PermissionDto[] =>
  MODULE_SEEDS.flatMap((m) =>
    m.permissions.map((p) => ({ code: p.code, description: p.description, moduleCode: m.code })),
  );

export const stubDesigners = (): DesignerProfileDto[] =>
  (
    [
      ['stub-rahul', 'Rahul M.', false, ['CROWN_BRIDGE', 'IMPLANT', 'REMOVABLE'], 25, 6, 4, 360],
      ['stub-sana', 'Sana Q.', false, ['CROWN_BRIDGE', 'SURGICAL'], 24, 6, 5, 840],
      ['stub-meera', 'Meera K.', false, ['CROWN_BRIDGE', 'AESTHETIC'], 20, 6, 2, 360],
      ['stub-lena', 'Lena V.', true, ['CROWN_BRIDGE'], 10, 3, 1, null],
    ] as const
  ).map(([id, name, free, skills, cap, max, active, start]) => ({
    userId: id,
    name,
    roleCode: free ? 'FREELANCER' : 'DESIGNER',
    isFreelancer: free,
    skills: [...skills],
    seniority: free ? null : 'Senior',
    timeZone: 'Asia/Kolkata',
    shiftStartMinute: start,
    shiftEndMinute: start === null ? null : start + 480,
    capacityPerDay: cap,
    maxActiveCases: max,
    payoutCurrency: 'USD',
    rateCard: { defaultPerCreditMinor: free ? 300 : 350, byCaseType: {} },
    active: true,
    activeCases: active,
    onShift: start !== 840,
  }));

const pay = (
  i: number,
  provider: string,
  status: string,
  amountMinor: number,
  currency: string,
  org: string,
  refs: string[],
  providerRef: string | null,
  hoursAgo: number,
): AdminPaymentDto => ({
  id: `stub-pay-${i}`,
  provider,
  status,
  amountMinor,
  currency,
  caseIds: refs.map((r) => `stub-${r}`),
  clientPayload: {},
  createdAt: iso(-hoursAgo * HOUR),
  confirmedAt: status === 'CAPTURED' ? iso(-hoursAgo * HOUR) : null,
  organizationId: `stub-org-${i}`,
  organizationName: org,
  providerRef,
  providerOrderId: null,
  purpose: 'CASES',
  method: provider === 'BANK_TRANSFER' ? 'NEFT/RTGS' : 'card',
  proofUrl: null,
  rejectedReason: null,
  verifiedById: null,
  verifiedAt: null,
  refundedMinor: 0,
  caseReferences: refs,
});

export const stubPayments = (): AdminPaymentDto[] => [
  pay(
    1,
    'BANK_TRANSFER',
    'VERIFYING',
    1800000,
    'INR',
    'Shree Dental Clinic',
    ['DF-24702', 'DF-24711'],
    'UTR402177881290',
    4,
  ),
  pay(
    2,
    'BANK_TRANSFER',
    'VERIFYING',
    9600,
    'USD',
    'Brightline Dental Lab',
    ['DF-24750'],
    'MT103-BRL-88231',
    26,
  ),
  pay(3, 'RAZORPAY', 'CAPTURED', 4800, 'USD', 'Northgate Smiles', ['DF-24733'], 'pay_Q8x2Lk', 48),
];

export const stubInvoices = (): InvoiceDto[] =>
  (
    [
      ['DF/2026-27/0042', 'INVOICE', 'ISSUED', 'INR', 1525424, 274576, false],
      ['DF/2026-27/0041', 'INVOICE', 'PAID', 'USD', 4800, 0, true],
      ['DF/2026-27/0040', 'INVOICE', 'PAID', 'USD', 195000, 0, true],
      ['DF/CN/2026-27/0003', 'CREDIT_NOTE', 'ISSUED', 'USD', 1100, 0, true],
    ] as const
  ).map(([number, kind, status, currency, sub, tax, exp], i) => ({
    id: `stub-inv-${i}`,
    number,
    kind,
    status,
    organizationId: `stub-org-${i}`,
    currency,
    subtotalMinor: sub,
    taxMinor: tax,
    totalMinor: sub + tax,
    lines: [],
    taxBreakdown: tax ? [{ name: 'IGST 18%', rateBps: 1800, amountMinor: tax }] : [],
    isExport: exp,
    exportLutText: exp ? 'Supply meant for export under LUT without payment of IGST' : null,
    financialYear: '2026-27',
    paymentId: null,
    issuedAt: iso(-(i + 1) * DAY),
    paidAt: status === 'PAID' ? iso(-i * DAY) : null,
    pdfPath: `/v1/invoices/stub-inv-${i}/pdf`,
  }));

export const stubErrors = (): ErrorGroupDto[] =>
  (
    [
      ['worker', 'PreviewBuildError: restoration mesh not manifold (DF-24811)', 3, 'req_7f3a91c2'],
      ['api', '409 Conflict on POST /cases/:id/approve (double submit)', 12, 'req_51be0d44'],
      [
        'web',
        "TypeError: cannot read 'units' of undefined · order wizard step 3",
        5,
        'req_c0921e7a',
      ],
      ['mobile', 'OTA bundle checksum mismatch · Android 1.4.2', 2, 'req_9a10ff3b'],
    ] as const
  ).map(([source, message, count, rid], i) => ({
    fingerprint: `stub-fp-${i}`,
    source,
    level: 'error',
    message,
    code: null,
    route: null,
    count,
    users: Math.max(1, count - 2),
    firstSeenAt: iso(-(i + 3) * HOUR),
    lastSeenAt: iso(-(i * 25 + 5) * MIN),
    lastRequestId: rid,
    lastRelease: null,
  }));

export const stubJobRuns = (): JobRunDto[] =>
  (
    [
      ['preview.build', null, 'RETRYING', 2, 'restoration mesh not manifold', 18700],
      ['credits.expire', 'hourly', 'SUCCEEDED', 1, null, 4200],
      ['monitoring.flush', 'hourly', 'SUCCEEDED', 1, null, 800],
      ['notify.digest', 'hourly', 'SUCCEEDED', 1, null, 1100],
      ['sla.at_risk_check', null, 'SUCCEEDED', 1, null, 300],
      ['payments.reconcile', 'hourly', 'FAILED', 3, 'Razorpay 503', 6500],
    ] as const
  ).map(([jobType, cronName, status, attempt, error, dur], i) => ({
    id: `stub-job-${i}`,
    jobId: `stub-jobid-${i}`,
    jobType,
    cronName,
    status,
    attempt,
    error,
    durationMs: dur,
    startedAt: iso(-(i * 12 + 2) * MIN),
    finishedAt: iso(-(i * 12 + 1) * MIN),
  }));

export const stubHealthSummary = (): HealthSummary => ({
  status: 'ok',
  version: '0.0.0-dev',
  uptimeSeconds: 3600,
  db: { status: 'ok', latencyMs: 1 },
  providers: {
    otp: { provider: 'dev', configured: false },
    storage: { provider: 'local', configured: true },
    payments: { provider: 'TEST', configured: true },
    push: { provider: 'log', configured: false },
  },
  jobs: { queued: 7, running: 0, dead: 0, oldestQueuedAt: null, failedLast24h: 1 },
  errorsLast24h: 22,
  latency: [
    {
      route: '/v1/cases',
      method: 'GET',
      count: 812,
      errors: 0,
      p50Ms: 42,
      p95Ms: 210,
      p99Ms: 380,
      maxMs: 610,
    },
    {
      route: '/v1/quotes',
      method: 'POST',
      count: 214,
      errors: 1,
      p50Ms: 55,
      p95Ms: 312,
      p99Ms: 520,
      maxMs: 900,
    },
    {
      route: '/v1/files/uploads',
      method: 'POST',
      count: 96,
      errors: 0,
      p50Ms: 80,
      p95Ms: 260,
      p99Ms: 410,
      maxMs: 480,
    },
  ],
  latencyWindowStartedAt: iso(-HOUR),
});

export const stubOtaReleases = (): OtaReleaseDto[] =>
  (
    [
      ['production', 'ios', '1.4.0', 14, 'PUBLISHED', 100, 'Fix approve button spacing'],
      ['production', 'ios', '1.4.0', 15, 'DRAFT', 0, 'Case list pull-to-refresh'],
      ['production', 'android', '1.4.0', 14, 'PUBLISHED', 40, 'Fix approve button spacing'],
      ['production', 'android', '1.4.0', 13, 'ARCHIVED', 100, 'Alerts badge count'],
      ['staging', 'ios', '1.5.0', 3, 'PUBLISHED', 100, 'New order wizard'],
    ] as const
  ).map(([channel, platform, rv, seq, status, pct, msg], i) => ({
    id: `stub-ota-${i}`,
    channel,
    runtimeVersion: rv,
    platform,
    kind: 'UPDATE',
    status,
    rolloutPercent: pct,
    sequence: seq,
    message: msg,
    gitCommit: 'a1b2c3d',
    assetCount: 42,
    publishedAt: status === 'DRAFT' ? null : iso(-(i + 1) * DAY),
    createdAt: iso(-(i + 1) * DAY),
  }));

export const stubVersionGates = (): AppVersionGateDto[] =>
  (['ios', 'android'] as const).map((platform) => ({
    id: `stub-gate-${platform}`,
    platform,
    channel: 'production',
    latestBuild: 202612101,
    latestVersionName: '1.4.0',
    latestIsLive: true,
    liveConfirmedAt: iso(-3 * DAY),
    minSupportedBuild: 202611010,
    storeUrl:
      platform === 'ios'
        ? 'https://apps.apple.com/app/id0000000000'
        : 'https://play.google.com/store/apps/details?id=com.dentaforge.app',
    message: null,
    updatedAt: iso(-3 * DAY),
  }));
