/** Plans, subscriptions, credits, bank transfers, refunds, invoices (Phase 2). */
import { z } from 'zod';
import { TranslationsSchema } from '../i18n';
import { PaginationQuerySchema } from '../api';
import { CurrencyCodeSchema } from '../money';
import { PaymentDtoSchema } from './payments';

// ── Plans ───────────────────────────────────────────────────────────────

/**
 * Membership / plan billing period. Stored as a plain string on Plan.period.
 * MONTH = 1 month, HALF_YEAR = 6 months, YEAR = 12 months.
 */
export const PLAN_PERIODS = ['MONTH', 'HALF_YEAR', 'YEAR'] as const;
export const PlanPeriodSchema = z.enum(PLAN_PERIODS);
export type PlanPeriod = z.infer<typeof PlanPeriodSchema>;

/** Months in one billing period (unknown values count as 1 month). */
export function planPeriodMonths(period: string): number {
  if (period === 'YEAR') return 12;
  if (period === 'HALF_YEAR') return 6;
  return 1;
}

/** "1 month" / "6 months" / "12 months". */
export function planPeriodLabel(period: string): string {
  const m = planPeriodMonths(period);
  return m === 1 ? '1 month' : `${m} months`;
}

/** Price suffix: "month" / "6 months" / "year" (as in "₹999 per month"). */
export function planPeriodPer(period: string): string {
  const m = planPeriodMonths(period);
  return m === 12 ? 'year' : m === 1 ? 'month' : `${m} months`;
}

/** Short suffix for prices: "mo" / "6 mo" / "yr". */
export function planPeriodShort(period: string): string {
  const m = planPeriodMonths(period);
  return m === 12 ? 'yr' : m === 1 ? 'mo' : `${m} mo`;
}

/** Credits per month for a plan granting `includedCreditsCenti` per period. */
export function monthlyCreditsCenti(period: string, includedCreditsCenti: number): number {
  return Math.floor(includedCreditsCenti / planPeriodMonths(period));
}

/**
 * Recurring interval for provider plan / price creation:
 * Razorpay plans take {period, interval}; Stripe prices take recurring {interval, interval_count}.
 */
export function providerBillingInterval(period: string): {
  razorpay: { period: 'monthly' | 'yearly'; interval: number };
  stripe: { interval: 'month' | 'year'; interval_count: number };
} {
  const m = planPeriodMonths(period);
  return m === 12
    ? {
        razorpay: { period: 'yearly', interval: 1 },
        stripe: { interval: 'year', interval_count: 1 },
      }
    : {
        razorpay: { period: 'monthly', interval: m },
        stripe: { interval: 'month', interval_count: m },
      };
}

/** A discount membership: % off every case and no included credits. */
export function isMembershipPlan(p: {
  includedCreditsCenti: number;
  perCaseDiscountBps: number | null;
}): boolean {
  return p.includedCreditsCenti === 0 && (p.perCaseDiscountBps ?? 0) > 0;
}

/** Admin preview line, e.g. "10% off every case for 1 month — ₹999". */
export function planOfferSummary(p: {
  period: string;
  perCaseDiscountBps: number | null;
  includedCreditsCenti: number;
  priceText: string;
}): string {
  const parts: string[] = [];
  if (p.perCaseDiscountBps) parts.push(`${p.perCaseDiscountBps / 100}% off every case`);
  if (p.includedCreditsCenti > 0)
    parts.push(`${Math.floor(p.includedCreditsCenti / 100)} design credits`);
  const what = parts.length ? parts.join(' + ') : 'Membership';
  return `${what} for ${planPeriodLabel(p.period)} — ${p.priceText}`;
}

export const PlanDtoSchema = z.object({
  id: z.string(),
  code: z.string(),
  version: z.number().int(),
  name: z.string(),
  period: PlanPeriodSchema,
  /** Primary currency + price. */
  currency: z.string(),
  priceMinor: z.number().int(),
  /** Price per enabled currency (includes the primary). */
  prices: z.record(z.number().int()),
  includedCreditsCenti: z.number().int(),
  overageUnitMinor: z.number().int().nullable(),
  perCaseDiscountBps: z.number().int().nullable(),
  rolloverPeriods: z.number().int(),
  rolloverMaxCenti: z.number().int().nullable(),
  defaultTierCode: z.string().nullable(),
  includedTierCodes: z.array(z.string()),
  includedRushUpgrades: z.number().int().nullable(),
  eligibleCaseTypeCodes: z.array(z.string()),
  perks: z.array(z.string()),
  visibility: z.enum(['PUBLIC', 'PRIVATE']),
  organizationId: z.string().nullable(),
  active: z.boolean(),
  sortOrder: z.number().int(),
  /** Admin views only: ar/fr/ru {"name": …, "perks": "one perk per line"}. name/perks above are already in the caller's language. */
  translations: TranslationsSchema.optional(),
});
export type PlanDto = z.infer<typeof PlanDtoSchema>;

/**
 * Marketing-safe plan view for the unauthenticated `GET /v1/public/plans`
 * (landing page pricing band). Only PUBLIC + active plans, latest version, no
 * ids / org ids / provider plan ids / internal rules.
 */
export const PublicPlanDtoSchema = z.object({
  code: z.string(),
  name: z.string(),
  period: PlanPeriodSchema,
  /** Currency of `priceMinor`: the requested one when the plan has a price in it, else the plan's primary. */
  currency: z.string(),
  priceMinor: z.number().int(),
  /** Price per enabled currency (includes the primary). */
  prices: z.record(z.number().int()),
  /** Credits granted per billing period (centi-credits). */
  includedCreditsCenti: z.number().int(),
  /** Credits per month (includedCreditsCenti / months in the period). */
  monthlyCreditsCenti: z.number().int(),
  /** Turnaround tiers covered by credits (empty = all eligible tiers). */
  includedTierCodes: z.array(z.string()),
  /** Marketing highlights (the plan's perks). */
  highlights: z.array(z.string()),
  sortOrder: z.number().int(),
});
export type PublicPlanDto = z.infer<typeof PublicPlanDtoSchema>;

export const PublicPlansQuerySchema = z.object({
  /** ISO 4217; prices fall back to the plan's primary currency when not offered. */
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/)
    .transform((c) => c.toUpperCase())
    .optional(),
});
export type PublicPlansQuery = z.input<typeof PublicPlansQuerySchema>;

/**
 * Admin plan form checks beyond the schema (shown inline before saving).
 * Returns human-readable problems; empty = OK.
 */
export function planDraftIssues(d: {
  name: string;
  priceMinor: number;
  prices?: Record<string, number>;
  includedCreditsCenti: number;
  perCaseDiscountBps?: number | null;
}): string[] {
  const out: string[] = [];
  if (!d.name.trim()) out.push('Give the plan a name.');
  const prices = [d.priceMinor, ...Object.values(d.prices ?? {})];
  if (prices.some((p) => !Number.isFinite(p) || p < 0)) out.push('Prices cannot be negative.');
  const bps = d.perCaseDiscountBps ?? 0;
  if (bps < 0 || bps > 10_000) out.push('Discount must be between 0% and 100%.');
  if (d.includedCreditsCenti < 0) out.push('Included credits cannot be negative.');
  if (bps === 0 && d.includedCreditsCenti === 0)
    out.push('Add a discount on every case, included credits, or both.');
  return out;
}

export const UpsertPlanRequestSchema = z.object({
  code: z
    .string()
    .regex(/^[A-Z][A-Z0-9_]{1,40}$/)
    .optional(),
  name: z.string().trim().min(1).max(120),
  period: PlanPeriodSchema,
  currency: CurrencyCodeSchema,
  priceMinor: z.number().int().nonnegative(),
  prices: z.record(CurrencyCodeSchema, z.number().int().nonnegative()).default({}),
  includedCreditsCenti: z.number().int().nonnegative(),
  overageUnitMinor: z.number().int().nonnegative().nullable().default(null),
  perCaseDiscountBps: z.number().int().min(0).max(10_000).nullable().default(null),
  rolloverPeriods: z.number().int().min(0).max(12).default(0),
  rolloverMaxCenti: z.number().int().nonnegative().nullable().default(null),
  defaultTierCode: z.string().nullable().default(null),
  includedTierCodes: z.array(z.string()).default([]),
  includedRushUpgrades: z.number().int().nonnegative().nullable().default(null),
  eligibleCaseTypeCodes: z.array(z.string()).default([]),
  perks: z.array(z.string().max(200)).default([]),
  visibility: z.enum(['PUBLIC', 'PRIVATE']).default('PUBLIC'),
  organizationId: z.string().nullable().default(null),
  active: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
  /** ar/fr/ru {"name": …, "perks": "one perk per line"}. Omit to keep the current translations. */
  translations: TranslationsSchema.optional(),
  /** Why; kept in the audit log. */
  reason: z.string().trim().max(500).optional(),
});
export type UpsertPlanRequest = z.input<typeof UpsertPlanRequestSchema>;

// ── Subscriptions ───────────────────────────────────────────────────────

export const SubscriptionDtoSchema = z.object({
  id: z.string(),
  organizationId: z.string(),
  plan: PlanDtoSchema,
  status: z.string(),
  currency: z.string(),
  priceMinor: z.number().int(),
  currentPeriodStart: z.string().datetime(),
  currentPeriodEnd: z.string().datetime(),
  cancelAtPeriodEnd: z.boolean(),
  pendingPlanCode: z.string().nullable(),
  provider: z.string().nullable(),
  /** Payment to complete for the first period / an upgrade (null when nothing is due). */
  pendingPayment: PaymentDtoSchema.nullable(),
  creditsBalanceCenti: z.number().int(),
});
export type SubscriptionDto = z.infer<typeof SubscriptionDtoSchema>;

export const SubscribeRequestSchema = z.object({
  planCode: z.string(),
  /** Billing currency; defaults to the organisation's. */
  currency: CurrencyCodeSchema.optional(),
  /** Omit to route by currency (payments.routing); BANK_TRANSFER pays the first period manually. */
  provider: z.enum(['TEST', 'RAZORPAY', 'STRIPE', 'BANK_TRANSFER']).optional(),
});
export type SubscribeRequest = z.infer<typeof SubscribeRequestSchema>;

export const ChangePlanRequestSchema = z.object({
  planCode: z.string(),
  /** Overrides subscriptions.proration for this change (staff only). */
  when: z.enum(['NOW', 'PERIOD_END']).optional(),
});
export type ChangePlanRequest = z.infer<typeof ChangePlanRequestSchema>;

export const ChangePlanResultSchema = z.object({
  subscription: SubscriptionDtoSchema,
  kind: z.enum(['UPGRADE', 'DOWNGRADE', 'SAME']),
  effective: z.enum(['NOW', 'PERIOD_END']),
  /** Credits granted now for the rest of the period (prorated upgrade). */
  creditsGrantedCenti: z.number().int(),
  /** Charged now (prorated price difference), minor units. */
  chargeMinor: z.number().int(),
});
export type ChangePlanResult = z.infer<typeof ChangePlanResultSchema>;

export const CancelSubscriptionRequestSchema = z.object({
  reason: z.string().max(500).optional(),
  /** Staff override of subscriptions.proration.cancel. */
  immediate: z.boolean().optional(),
});
export type CancelSubscriptionRequest = z.infer<typeof CancelSubscriptionRequestSchema>;

// ── Credits ─────────────────────────────────────────────────────────────

export const CreditLedgerEntryDtoSchema = z.object({
  id: z.string(),
  type: z.enum(['GRANT', 'DEBIT', 'REFUND', 'EXPIRY', 'ROLLOVER', 'ADJUSTMENT']),
  amountCenti: z.number().int(),
  caseId: z.string().nullable(),
  caseReference: z.string().nullable(),
  isBonus: z.boolean(),
  expiresAt: z.string().datetime().nullable(),
  reason: z.string().nullable(),
  createdAt: z.string().datetime(),
});
export type CreditLedgerEntryDto = z.infer<typeof CreditLedgerEntryDtoSchema>;

export const CreditsSummarySchema = z.object({
  organizationId: z.string(),
  /** Usable now (unexpired grants minus debits). Null when there is no active plan. */
  balanceCenti: z.number().int().nullable(),
  /** Earliest expiry among positive balances. */
  nextExpiryAt: z.string().datetime().nullable(),
  expiringCenti: z.number().int(),
  planCode: z.string().nullable(),
  periodEnd: z.string().datetime().nullable(),
  entries: z.array(CreditLedgerEntryDtoSchema),
  nextCursor: z.string().nullable(),
});
export type CreditsSummary = z.infer<typeof CreditsSummarySchema>;

export const CreditAdjustRequestSchema = z.object({
  amountCenti: z
    .number()
    .int()
    .refine((n) => n !== 0, 'Non-zero'),
  reason: z.string().trim().min(3).max(500),
  isBonus: z.boolean().default(false),
  expiresAt: z.coerce.date().optional(),
  /** Retry key so a double-click can't grant twice. */
  idempotencyKey: z.string().max(100).optional(),
});
export type CreditAdjustRequest = z.input<typeof CreditAdjustRequestSchema>;

// ── Bank transfer ───────────────────────────────────────────────────────

/** POST /v1/payments/:id/bank-transfer — customer submits the UTR + optional proof file. */
export const SubmitBankTransferRequestSchema = z.object({
  reference: z
    .string()
    .trim()
    .min(6)
    .max(64)
    .regex(/^[A-Za-z0-9\-/ ]+$/, 'Letters, digits, - and / only'),
  /** Optional proof (screenshot / PDF) uploaded via POST /v1/payments/:id/proof-upload. */
  proofKey: z.string().max(300).optional(),
  paidAt: z.coerce.date().optional(),
  note: z.string().max(500).optional(),
});
export type SubmitBankTransferRequest = z.input<typeof SubmitBankTransferRequestSchema>;

export const ProofUploadRequestSchema = z.object({
  fileName: z.string().min(1).max(200),
  contentType: z.enum(['image/jpeg', 'image/png', 'application/pdf']),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(10 * 1024 * 1024),
});
export type ProofUploadRequest = z.infer<typeof ProofUploadRequestSchema>;

export const ProofUploadResponseSchema = z.object({
  uploadUrl: z.string().url(),
  proofKey: z.string(),
  expiresAt: z.string().datetime(),
  headers: z.record(z.string()),
});
export type ProofUploadResponse = z.infer<typeof ProofUploadResponseSchema>;

/** Admin: POST /v1/admin/payments/:id/verify (the earlier app dqr modes: verify | reject). */
export const VerifyBankTransferRequestSchema = z.object({
  decision: z.enum(['VERIFY', 'REJECT']),
  /** Amount actually received (minor units). Must equal the payment amount to VERIFY unless force. */
  receivedMinor: z.number().int().nonnegative().optional(),
  /** VERIFY despite an amount mismatch (audited, reason required). */
  force: z.boolean().default(false),
  reason: z.string().max(500).optional(),
});
export type VerifyBankTransferRequest = z.input<typeof VerifyBankTransferRequestSchema>;

export const AdminPaymentDtoSchema = PaymentDtoSchema.extend({
  organizationId: z.string(),
  organizationName: z.string(),
  providerRef: z.string().nullable(),
  providerOrderId: z.string().nullable(),
  purpose: z.string(),
  method: z.string().nullable(),
  proofUrl: z.string().url().nullable(),
  rejectedReason: z.string().nullable(),
  verifiedById: z.string().nullable(),
  verifiedAt: z.string().datetime().nullable(),
  refundedMinor: z.number().int(),
  caseReferences: z.array(z.string()),
});
export type AdminPaymentDto = z.infer<typeof AdminPaymentDtoSchema>;

export const AdminPaymentListQuerySchema = PaginationQuerySchema.extend({
  status: z.string().optional(),
  provider: z.string().optional(),
  organizationId: z.string().optional(),
  q: z.string().max(80).optional(),
});
export type AdminPaymentListQuery = z.input<typeof AdminPaymentListQuerySchema>;

// ── Refunds ─────────────────────────────────────────────────────────────

export const RefundRequestSchema = z.object({
  amountMinor: z.number().int().positive(),
  reason: z.string().trim().min(3).max(500),
  /** Cancel the paid cases too (credits are refunded by the cancel). */
  cancelCases: z.boolean().default(false),
});
export type RefundRequest = z.input<typeof RefundRequestSchema>;

export const RefundDtoSchema = z.object({
  id: z.string(),
  paymentId: z.string(),
  amountMinor: z.number().int(),
  currency: z.string(),
  reason: z.string(),
  status: z.string(),
  providerRefundId: z.string().nullable(),
  createdAt: z.string().datetime(),
});
export type RefundDto = z.infer<typeof RefundDtoSchema>;

// ── Invoices ────────────────────────────────────────────────────────────

export const InvoiceLineSchema = z.object({
  description: z.string(),
  caseId: z.string().nullable().default(null),
  sac: z.string().nullable().default(null),
  quantity: z.number(),
  unitMinor: z.number().int(),
  amountMinor: z.number().int(),
});
export type InvoiceLine = z.infer<typeof InvoiceLineSchema>;

export const InvoiceDtoSchema = z.object({
  id: z.string(),
  number: z.string(),
  kind: z.enum(['INVOICE', 'CREDIT_NOTE']),
  status: z.string(),
  organizationId: z.string(),
  currency: z.string(),
  subtotalMinor: z.number().int(),
  taxMinor: z.number().int(),
  totalMinor: z.number().int(),
  lines: z.array(InvoiceLineSchema),
  taxBreakdown: z.array(
    z.object({ name: z.string(), rateBps: z.number().int(), amountMinor: z.number().int() }),
  ),
  /** Export of services (zero-rated under LUT). */
  isExport: z.boolean(),
  exportLutText: z.string().nullable(),
  financialYear: z.string().nullable(),
  paymentId: z.string().nullable(),
  issuedAt: z.string().datetime().nullable(),
  paidAt: z.string().datetime().nullable(),
  /** GET this (authenticated) for the branded PDF. */
  pdfPath: z.string(),
});
export type InvoiceDto = z.infer<typeof InvoiceDtoSchema>;

export const InvoiceListQuerySchema = PaginationQuerySchema.extend({
  organizationId: z.string().optional(),
  status: z.string().optional(),
});
export type InvoiceListQuery = z.input<typeof InvoiceListQuerySchema>;

export const BankDetailsResponseSchema = z.object({
  currency: z.string(),
  accountName: z.string(),
  accountNumber: z.string(),
  bankName: z.string(),
  ifsc: z.string().optional(),
  swift: z.string().optional(),
  iban: z.string().optional(),
  upiId: z.string().optional(),
  notes: z.string().optional(),
  /** Quote this so finance can match the transfer. */
  reference: z.string(),
  amountMinor: z.number().int(),
});
export type BankDetailsResponse = z.infer<typeof BankDetailsResponseSchema>;

// ── Phase 4: payments-messaging (credit top-ups) ──

/** A credit pack customers can buy (credits.topUpPacks setting). */
export const CreditTopUpPackSchema = z.object({
  code: z.string().regex(/^[A-Z0-9_]{2,32}$/),
  name: z.string(),
  creditsCenti: z.number().int().positive(),
  /** Price per currency in minor units, e.g. {"INR": 2000000, "USD": 25000}. */
  prices: z.record(z.string().regex(/^[A-Z]{3}$/), z.number().int().positive()),
  active: z.boolean().default(true),
});
export type CreditTopUpPack = z.infer<typeof CreditTopUpPackSchema>;

export const CreditTopUpOptionSchema = z.object({
  code: z.string(),
  name: z.string(),
  creditsCenti: z.number().int(),
  priceMinor: z.number().int(),
  currency: z.string(),
});
export type CreditTopUpOption = z.infer<typeof CreditTopUpOptionSchema>;

export const CreditTopUpOptionsResponseSchema = z.object({
  enabled: z.boolean(),
  currency: z.string(),
  packs: z.array(CreditTopUpOptionSchema),
});
export type CreditTopUpOptionsResponse = z.infer<typeof CreditTopUpOptionsResponseSchema>;

/** POST /v1/credits/top-ups — buy a pack; returns the payment to complete (same pay sheet as cases). */
export const CreateCreditTopUpRequestSchema = z.object({
  packCode: z.string(),
  currency: CurrencyCodeSchema.optional(),
  provider: z.enum(['TEST', 'RAZORPAY', 'STRIPE', 'BANK_TRANSFER']).optional(),
});
export type CreateCreditTopUpRequest = z.infer<typeof CreateCreditTopUpRequestSchema>;
