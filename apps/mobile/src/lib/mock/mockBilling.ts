/**
 * Demo-mode billing: plans, subscription, credits, payments (test + bank
 * transfer), invoices and PDFs — enough for every Phase 2 screen to run with
 * no API. Mirrors the real API's rules where the UI depends on them:
 * credits are consumed at approval (fully covered → no payment), a bank
 * transfer goes VERIFYING → CAPTURED (auto-verified ~20 s later here), and a
 * capture moves the case PAID → FILES_RELEASED.
 */
import {
  PLAN_SEEDS,
  type CreditLedgerEntryDto,
  type InvoiceDto,
  type PaymentDto,
  type PlanDto,
  type SubscriptionDto,
} from '@dd/shared';
import type { MockCase } from './mockData';

export interface MockPayment extends PaymentDto {
  purpose: 'CASES' | 'SUBSCRIPTION' | 'CREDITS_TOPUP';
  planCode?: string;
  /** CREDITS_TOPUP: credits granted on capture. */
  topUp?: { packCode: string; name: string; creditsCenti: number };
  verifyAt?: number;
  reference?: string;
}

export interface BillingDb {
  payments: MockPayment[];
  sub: SubscriptionDto | null;
  ledger: CreditLedgerEntryDto[];
  invoices: InvoiceDto[];
  invoiceSeq: number;
}

const DAY = 24 * 3600_000;
const iso = (ms: number) => new Date(ms).toISOString();

export function mockPlans(): PlanDto[] {
  return PLAN_SEEDS.filter((p) => p.visibility === 'PUBLIC').map((p, i) => ({
    id: `plan_${i + 1}`,
    code: p.code,
    version: 1,
    name: p.name,
    period: p.period,
    currency: p.currency,
    priceMinor: p.priceMinor,
    prices: { [p.currency]: p.priceMinor },
    includedCreditsCenti: p.includedCreditsCenti,
    overageUnitMinor: p.overageUnitMinor,
    perCaseDiscountBps: 1000,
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
}

function subscription(orgId: string, plan: PlanDto, balance: number): SubscriptionDto {
  const start = Date.now() - 11 * DAY;
  return {
    id: 'sub_demo',
    organizationId: orgId,
    plan,
    status: 'ACTIVE',
    currency: plan.currency,
    priceMinor: plan.priceMinor,
    currentPeriodStart: iso(start),
    currentPeriodEnd: iso(start + 30 * DAY),
    cancelAtPeriodEnd: false,
    pendingPlanCode: null,
    provider: 'TEST',
    pendingPayment: null,
    creditsBalanceCenti: balance,
  };
}

export function freshBilling(orgId = 'org_demo'): BillingDb {
  const plan = mockPlans()[0]!;
  const ledger: CreditLedgerEntryDto[] = [
    {
      id: 'cl_1',
      type: 'GRANT',
      amountCenti: plan.includedCreditsCenti,
      caseId: null,
      caseReference: null,
      isBonus: false,
      expiresAt: iso(Date.now() + 50 * DAY),
      reason: `${plan.name} credits for the period`,
      createdAt: iso(Date.now() - 11 * DAY),
    },
    {
      id: 'cl_2',
      type: 'ADJUSTMENT',
      amountCenti: 200,
      caseId: null,
      caseReference: null,
      isBonus: true,
      expiresAt: null,
      reason: 'Welcome bonus',
      createdAt: iso(Date.now() - 11 * DAY),
    },
  ];
  const db: BillingDb = { payments: [], sub: null, ledger, invoices: [], invoiceSeq: 411 };
  db.sub = subscription(orgId, plan, balanceOf(db));
  return db;
}

export function balanceOf(b: BillingDb): number {
  return b.ledger.reduce((s, e) => s + e.amountCenti, 0);
}

function refreshBalance(b: BillingDb) {
  if (b.sub) b.sub.creditsBalanceCenti = balanceOf(b);
}

/** Credits debited at approval; true when they cover the whole case. */
export function consumeCredits(b: BillingDb, c: MockCase, weightCenti: number): boolean {
  if (!b.sub || b.sub.status !== 'ACTIVE' || balanceOf(b) < weightCenti) return false;
  b.ledger.unshift({
    id: `cl_${Date.now()}`,
    type: 'DEBIT',
    amountCenti: -weightCenti,
    caseId: c.id,
    caseReference: c.reference,
    isBonus: false,
    expiresAt: null,
    reason: null,
    createdAt: iso(Date.now()),
  });
  refreshBalance(b);
  return true;
}

export function createPayment(
  b: BillingDb,
  input: {
    cases: MockCase[];
    provider?: string;
    purpose?: MockPayment['purpose'];
    amountMinor?: number;
    currency?: string;
    planCode?: string;
    topUp?: MockPayment['topUp'];
  },
): MockPayment {
  const provider = input.provider ?? 'TEST';
  const id = `pay_${Date.now().toString(36)}${Math.round(Math.random() * 1e4)}`;
  const amountMinor =
    input.amountMinor ?? input.cases.reduce((s, c) => s + (c.amountMinor ?? 0), 0);
  const currency = input.currency ?? input.cases[0]?.currency ?? 'USD';
  const p: MockPayment = {
    id,
    provider,
    status: 'PENDING',
    amountMinor,
    currency,
    caseIds: input.cases.map((c) => c.id),
    clientPayload:
      provider === 'BANK_TRANSFER'
        ? {
            reference: id,
            amountMinor,
            currency,
            instructions: 'Pay the exact amount and quote the reference.',
          }
        : { testMode: true, amountMinor, currency, simulates: mockRoute(currency).routedProvider },
    createdAt: iso(Date.now()),
    confirmedAt: null,
    purpose: input.purpose ?? 'CASES',
    ...(input.planCode ? { planCode: input.planCode } : {}),
    ...(input.topUp ? { topUp: input.topUp } : {}),
  };
  b.payments.unshift(p);
  return p;
}

export function paymentDto(p: MockPayment): PaymentDto {
  const { purpose, planCode, verifyAt, reference, topUp, ...dto } = p;
  void purpose;
  void planCode;
  void verifyAt;
  void reference;
  void topUp;
  return dto;
}

export function issueInvoice(
  b: BillingDb,
  p: MockPayment,
  lines: { description: string; caseId: string | null; amountMinor: number }[],
) {
  b.invoiceSeq += 1;
  const total = p.amountMinor;
  b.invoices.unshift({
    id: `inv_${p.id}`,
    number: `DF-INV-2026-${String(b.invoiceSeq).padStart(4, '0')}`,
    kind: 'INVOICE',
    status: 'PAID',
    organizationId: 'org_demo',
    currency: p.currency,
    subtotalMinor: total,
    taxMinor: 0,
    totalMinor: total,
    lines: lines.map((l) => ({ ...l, sac: '998391', quantity: 1, unitMinor: l.amountMinor })),
    taxBreakdown: [],
    isExport: p.currency !== 'INR',
    exportLutText: p.currency !== 'INR' ? 'Export of services under LUT (demo).' : null,
    financialYear: '2026-27',
    paymentId: p.id,
    issuedAt: iso(Date.now()),
    paidAt: iso(Date.now()),
    pdfPath: `/v1/invoices/inv_${p.id}/pdf`,
  });
}

export function applyPlan(b: BillingDb, planCode: string) {
  const plan = mockPlans().find((x) => x.code === planCode);
  if (!plan || !b.sub) return;
  const prev = b.sub.plan;
  b.sub = {
    ...b.sub,
    plan,
    priceMinor: plan.priceMinor,
    currency: plan.currency,
    pendingPlanCode: null,
    cancelAtPeriodEnd: false,
    status: 'ACTIVE',
  };
  const extra = Math.max(0, plan.includedCreditsCenti - prev.includedCreditsCenti);
  if (extra) {
    b.ledger.unshift({
      id: `cl_${Date.now()}`,
      type: 'GRANT',
      amountCenti: extra,
      caseId: null,
      caseReference: null,
      isBonus: false,
      expiresAt: b.sub.currentPeriodEnd,
      reason: `Upgrade to ${plan.name} (prorated)`,
      createdAt: iso(Date.now()),
    });
  }
  refreshBalance(b);
}

/** A tiny valid one-page PDF with the given lines (demo invoices / receipts). */
export function demoPdf(title: string, lines: string[]): Uint8Array {
  const esc = (s: string) => s.replace(/[\\()]/g, (m) => `\\${m}`).replace(/[^\x20-\x7e]/g, '-');
  const text = [
    `BT /F1 20 Tf 56 780 Td (${esc(title)}) Tj ET`,
    ...lines.map((l, i) => `BT /F1 12 Tf 56 ${740 - i * 22} Td (${esc(l)}) Tj ET`),
  ].join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}

// ---- Phase 4 (payments-messaging): provider routing + credit top-ups

/** Mirrors payments.routing: INR → Razorpay, else Stripe; demo mode simulates both with TEST. */
export function mockRoute(currency: string) {
  return {
    provider: 'TEST',
    routedProvider: currency === 'INR' ? 'RAZORPAY' : 'STRIPE',
    simulated: true,
    bankTransfer: true,
  } as const;
}

const TOPUP_PACKS = [
  {
    code: 'CREDITS_10',
    name: '10 credits',
    creditsCenti: 1000,
    prices: { INR: 1_200_000, USD: 15_000 },
  },
  {
    code: 'CREDITS_25',
    name: '25 credits',
    creditsCenti: 2500,
    prices: { INR: 2_800_000, USD: 35_000 },
  },
  {
    code: 'CREDITS_60',
    name: '60 credits · best value',
    creditsCenti: 6000,
    prices: { INR: 6_000_000, USD: 75_000 },
  },
];

export function mockTopUpOptions(currency: string) {
  const cur = currency === 'INR' ? 'INR' : 'USD';
  return {
    enabled: true,
    currency: cur,
    packs: TOPUP_PACKS.map((p) => ({
      code: p.code,
      name: p.name,
      creditsCenti: p.creditsCenti,
      priceMinor: p.prices[cur],
      currency: cur,
    })),
  };
}

/** Credits land on capture (same as the API's CREDITS_TOPUP purpose). */
export function grantTopUp(b: BillingDb, p: MockPayment) {
  if (!p.topUp) return;
  b.ledger.unshift({
    id: `cl_${Date.now()}`,
    type: 'GRANT',
    amountCenti: p.topUp.creditsCenti,
    caseId: null,
    caseReference: null,
    isBonus: false,
    expiresAt: null,
    reason: `Top-up: ${p.topUp.name}`,
    createdAt: iso(Date.now()),
  });
  refreshBalance(b);
}
