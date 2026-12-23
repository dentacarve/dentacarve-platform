/**
 * Rule-based, versioned pricing engine (FR-133..FR-136, BR-41..43).
 *
 * A PricingRuleSet is a versioned price book for one currency. It holds
 *  - BASE rules: unit price for (caseType x tier [x plan] [x country] [x org])
 *    — the MOST SPECIFIC matching base rule wins;
 *  - MODIFIER rules: percentage (bps) or fixed adjustments with priority and
 *    a stack group — within a stack group only the highest-priority match
 *    applies; different groups stack, in priority order.
 *
 * The result is a line breakdown in integer minor units that is stored as an
 * immutable snapshot on the case (never recalculated from live rules).
 * Tax is applied later by tax rules (not part of v1 quote).
 */
import { z } from 'zod';
import { CurrencyCodeSchema, divRoundHalfUp } from './money';
import { PriceBasisSchema } from './enums';

const Criteria = {
  caseTypeCode: z.string().optional(),
  tierCode: z.string().optional(),
  planCode: z.string().optional(),
  countryCode: z.string().optional(),
  organizationId: z.string().optional(),
};

export const BasePriceRuleSchema = z.object({
  id: z.string(),
  kind: z.literal('BASE'),
  label: z.string().optional(),
  ...Criteria,
  caseTypeCode: z.string(),
  tierCode: z.string(),
  basis: PriceBasisSchema,
  unitAmountMinor: z.number().int().nonnegative(),
  minimumMinor: z.number().int().nonnegative().optional(),
  active: z.boolean().default(true),
});
export type BasePriceRule = z.infer<typeof BasePriceRuleSchema>;

export const ModifierRuleSchema = z
  .object({
    id: z.string(),
    kind: z.literal('MODIFIER'),
    code: z.string(),
    label: z.string(),
    ...Criteria,
    /** Negative = discount, positive = surcharge. Exactly one of bps / fixed. */
    adjustmentBps: z.number().int().optional(),
    adjustmentMinor: z.number().int().optional(),
    /** Fixed adjustments apply per case (default) or per unit. */
    fixedPer: z.enum(['CASE', 'UNIT']).default('CASE'),
    priority: z.number().int().default(0),
    stackGroup: z.string().default('default'),
    /** Minimum number of units for volume modifiers. */
    minUnits: z.number().int().positive().optional(),
    active: z.boolean().default(true),
  })
  .refine((r) => (r.adjustmentBps === undefined) !== (r.adjustmentMinor === undefined), {
    message: 'A modifier needs exactly one of adjustmentBps or adjustmentMinor',
  });
export type ModifierRule = z.infer<typeof ModifierRuleSchema>;

export const PricingRuleSchema = z.union([BasePriceRuleSchema, ModifierRuleSchema]);
export type PricingRule = z.infer<typeof PricingRuleSchema>;

export const PricingRuleSetSchema = z.object({
  id: z.string(),
  code: z.string(),
  version: z.number().int().positive(),
  currency: CurrencyCodeSchema,
  effectiveFrom: z.coerce.date(),
  effectiveTo: z.coerce.date().nullable().optional(),
  rules: z.array(PricingRuleSchema),
});
export type PricingRuleSet = z.infer<typeof PricingRuleSetSchema>;

export const QuoteInputSchema = z.object({
  caseTypeCode: z.string(),
  tierCode: z.string(),
  /** Units (teeth / arches); PER_CASE prices ignore it. */
  units: z.number().int().positive(),
  currency: CurrencyCodeSchema,
  planCode: z.string().optional(),
  countryCode: z.string().optional(),
  organizationId: z.string().optional(),
  /** Pricing date (defaults to now); selects the effective rule set. */
  at: z.coerce.date().optional(),
});
export type QuoteInput = z.infer<typeof QuoteInputSchema>;

export const QuoteLineSchema = z.object({
  kind: z.enum(['BASE', 'MODIFIER', 'MINIMUM']),
  code: z.string(),
  label: z.string(),
  ruleId: z.string(),
  quantity: z.number().int(),
  unitAmountMinor: z.number().int(),
  amountMinor: z.number().int(),
  bps: z.number().int().optional(),
});
export type QuoteLine = z.infer<typeof QuoteLineSchema>;

export const PriceSnapshotSchema = z.object({
  engineVersion: z.literal(1),
  ruleSetId: z.string(),
  ruleSetCode: z.string(),
  ruleSetVersion: z.number().int(),
  currency: CurrencyCodeSchema,
  input: QuoteInputSchema,
  basis: PriceBasisSchema,
  lines: z.array(QuoteLineSchema),
  subtotalMinor: z.number().int(),
  adjustmentsMinor: z.number().int(),
  totalMinor: z.number().int(),
  computedAt: z.string(),
});
export type PriceSnapshot = z.infer<typeof PriceSnapshotSchema>;

export class PricingError extends Error {
  constructor(
    public readonly code:
      'NO_RULE_SET' | 'CURRENCY_MISMATCH' | 'NO_BASE_PRICE' | 'RULE_SET_NOT_EFFECTIVE',
    message: string,
  ) {
    super(message);
    this.name = 'PricingError';
  }
}

type CriteriaKeys = 'caseTypeCode' | 'tierCode' | 'planCode' | 'countryCode' | 'organizationId';
const CRITERIA: CriteriaKeys[] = [
  'caseTypeCode',
  'tierCode',
  'planCode',
  'countryCode',
  'organizationId',
];
/** Organisation beats plan beats country (BRD §8 precedence). */
const SPECIFICITY: Record<CriteriaKeys, number> = {
  organizationId: 16,
  planCode: 8,
  countryCode: 4,
  tierCode: 2,
  caseTypeCode: 1,
};

function matches(
  rule: Partial<Record<CriteriaKeys, string | undefined>>,
  input: QuoteInput,
): boolean {
  return CRITERIA.every((k) => rule[k] === undefined || rule[k] === input[k]);
}

function specificity(rule: Partial<Record<CriteriaKeys, string | undefined>>): number {
  return CRITERIA.reduce((s, k) => (rule[k] !== undefined ? s + SPECIFICITY[k] : s), 0);
}

export function isEffective(
  set: Pick<PricingRuleSet, 'effectiveFrom' | 'effectiveTo'>,
  at: Date,
): boolean {
  return set.effectiveFrom <= at && (!set.effectiveTo || at < set.effectiveTo);
}

/** Pick the effective rule set for a currency: latest effectiveFrom <= at, highest version wins ties. */
export function selectRuleSet(sets: PricingRuleSet[], currency: string, at: Date): PricingRuleSet {
  const candidates = sets
    .filter((s) => s.currency === currency && isEffective(s, at))
    .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime() || b.version - a.version);
  const chosen = candidates[0];
  if (!chosen) throw new PricingError('NO_RULE_SET', `No effective price book for ${currency}`);
  return chosen;
}

export function quote(set: PricingRuleSet, rawInput: QuoteInput): PriceSnapshot {
  const input = QuoteInputSchema.parse(rawInput);
  const at = input.at ?? new Date();
  if (set.currency !== input.currency) {
    throw new PricingError(
      'CURRENCY_MISMATCH',
      `Price book is ${set.currency}, quote asked for ${input.currency}`,
    );
  }
  if (!isEffective(set, at))
    throw new PricingError(
      'RULE_SET_NOT_EFFECTIVE',
      `Price book ${set.code} v${set.version} not effective`,
    );

  const base = set.rules
    .filter((r): r is BasePriceRule => r.kind === 'BASE' && r.active && matches(r, input))
    .sort((a, b) => specificity(b) - specificity(a))[0];
  if (!base) {
    throw new PricingError(
      'NO_BASE_PRICE',
      `No price for ${input.caseTypeCode} / ${input.tierCode} in ${set.code}`,
    );
  }

  const quantity = base.basis === 'PER_CASE' ? 1 : input.units;
  const lines: QuoteLine[] = [
    {
      kind: 'BASE',
      code: `${base.caseTypeCode}:${base.tierCode}`,
      label: base.label ?? `${base.caseTypeCode} (${base.tierCode})`,
      ruleId: base.id,
      quantity,
      unitAmountMinor: base.unitAmountMinor,
      amountMinor: base.unitAmountMinor * quantity,
    },
  ];
  let running = base.unitAmountMinor * quantity;
  const subtotal = running;

  if (base.minimumMinor !== undefined && running < base.minimumMinor) {
    lines.push({
      kind: 'MINIMUM',
      code: 'MINIMUM_CHARGE',
      label: 'Minimum charge',
      ruleId: base.id,
      quantity: 1,
      unitAmountMinor: base.minimumMinor - running,
      amountMinor: base.minimumMinor - running,
    });
    running = base.minimumMinor;
  }

  // Modifiers: best match per stack group, then apply in priority order (desc).
  const eligible = set.rules.filter(
    (r): r is ModifierRule =>
      r.kind === 'MODIFIER' &&
      r.active &&
      matches(r, input) &&
      (r.minUnits === undefined || input.units >= r.minUnits),
  );
  const byGroup = new Map<string, ModifierRule>();
  for (const m of eligible) {
    const cur = byGroup.get(m.stackGroup);
    if (
      !cur ||
      m.priority > cur.priority ||
      (m.priority === cur.priority && specificity(m) > specificity(cur))
    ) {
      byGroup.set(m.stackGroup, m);
    }
  }
  const applied = [...byGroup.values()].sort(
    (a, b) => b.priority - a.priority || a.code.localeCompare(b.code),
  );
  for (const m of applied) {
    let amount: number;
    if (m.adjustmentBps !== undefined) {
      amount = divRoundHalfUp(running * m.adjustmentBps, 10_000);
    } else {
      amount = (m.adjustmentMinor ?? 0) * (m.fixedPer === 'UNIT' ? quantity : 1);
    }
    // Never discount below zero.
    if (running + amount < 0) amount = -running;
    running += amount;
    const line: QuoteLine = {
      kind: 'MODIFIER',
      code: m.code,
      label: m.label,
      ruleId: m.id,
      quantity: 1,
      unitAmountMinor: amount,
      amountMinor: amount,
    };
    if (m.adjustmentBps !== undefined) line.bps = m.adjustmentBps;
    lines.push(line);
  }

  return {
    engineVersion: 1,
    ruleSetId: set.id,
    ruleSetCode: set.code,
    ruleSetVersion: set.version,
    currency: set.currency,
    input: { ...input, at },
    basis: base.basis,
    lines,
    subtotalMinor: subtotal,
    adjustmentsMinor: running - subtotal,
    totalMinor: running,
    computedAt: at.toISOString(),
  };
}

/** Recompute the total from a stored snapshot's lines (FR-136: snapshot can recompute the same total). */
export function snapshotTotal(s: PriceSnapshot): number {
  return s.lines.reduce((acc, l) => acc + l.amountMinor, 0);
}
