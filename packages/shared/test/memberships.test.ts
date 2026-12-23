import { describe, expect, it } from 'vitest';
import {
  coverageLabel,
  isMembershipPlan,
  MEMBERSHIP_PLAN_SEEDS,
  memberDiscountLabel,
  monthlyCreditsCenti,
  planDraftIssues,
  planOfferSummary,
  planPeriodLabel,
  planPeriodMonths,
  planPeriodPer,
  planPeriodShort,
  PlanPeriodSchema,
  providerBillingInterval,
  QuoteResponseSchema,
  UpsertPlanRequestSchema,
} from '../src';

describe('plan periods', () => {
  it('supports 1, 6 and 12 months', () => {
    expect(PlanPeriodSchema.options).toEqual(['MONTH', 'HALF_YEAR', 'YEAR']);
    expect(['MONTH', 'HALF_YEAR', 'YEAR'].map(planPeriodMonths)).toEqual([1, 6, 12]);
    expect(['MONTH', 'HALF_YEAR', 'YEAR'].map(planPeriodLabel)).toEqual([
      '1 month',
      '6 months',
      '12 months',
    ]);
    expect(['MONTH', 'HALF_YEAR', 'YEAR'].map(planPeriodPer)).toEqual([
      'month',
      '6 months',
      'year',
    ]);
    expect(['MONTH', 'HALF_YEAR', 'YEAR'].map(planPeriodShort)).toEqual(['mo', '6 mo', 'yr']);
    expect(planPeriodMonths('UNKNOWN')).toBe(1);
  });

  it('splits credits per month', () => {
    expect(monthlyCreditsCenti('MONTH', 1000)).toBe(1000);
    expect(monthlyCreditsCenti('HALF_YEAR', 6000)).toBe(1000);
    expect(monthlyCreditsCenti('YEAR', 1250)).toBe(104);
  });

  it('maps to provider billing intervals', () => {
    expect(providerBillingInterval('MONTH')).toEqual({
      razorpay: { period: 'monthly', interval: 1 },
      stripe: { interval: 'month', interval_count: 1 },
    });
    expect(providerBillingInterval('HALF_YEAR')).toEqual({
      razorpay: { period: 'monthly', interval: 6 },
      stripe: { interval: 'month', interval_count: 6 },
    });
    expect(providerBillingInterval('YEAR')).toEqual({
      razorpay: { period: 'yearly', interval: 1 },
      stripe: { interval: 'year', interval_count: 1 },
    });
  });

  it('accepts HALF_YEAR in the admin upsert', () => {
    const r = UpsertPlanRequestSchema.safeParse({
      name: 'Half-yearly Pro',
      period: 'HALF_YEAR',
      currency: 'INR',
      priceMinor: 499_900,
      includedCreditsCenti: 0,
      perCaseDiscountBps: 1500,
    });
    expect(r.success).toBe(true);
  });
});

describe('membership plans', () => {
  it('detects discount-only memberships', () => {
    expect(isMembershipPlan({ includedCreditsCenti: 0, perCaseDiscountBps: 1000 })).toBe(true);
    expect(isMembershipPlan({ includedCreditsCenti: 1000, perCaseDiscountBps: 1000 })).toBe(false);
    expect(isMembershipPlan({ includedCreditsCenti: 0, perCaseDiscountBps: null })).toBe(false);
  });

  it('seeds Monthly Pro (10%, 1 month) and Half-yearly Pro (15%, 6 months)', () => {
    expect(
      MEMBERSHIP_PLAN_SEEDS.map((m) => [
        m.name,
        m.period,
        m.perCaseDiscountBps,
        (m.prices.INR ?? 0) > 0,
      ]),
    ).toEqual([
      ['Monthly Pro', 'MONTH', 1000, true],
      ['Half-yearly Pro', 'HALF_YEAR', 1500, true],
    ]);
  });

  it('builds the admin preview line', () => {
    expect(
      planOfferSummary({
        period: 'MONTH',
        perCaseDiscountBps: 1000,
        includedCreditsCenti: 0,
        priceText: '₹999.00',
      }),
    ).toBe('10% off every case for 1 month — ₹999.00');
    expect(
      planOfferSummary({
        period: 'YEAR',
        perCaseDiscountBps: 500,
        includedCreditsCenti: 3000,
        priceText: '$249.00',
      }),
    ).toBe('5% off every case + 30 design credits for 12 months — $249.00');
  });

  it('validates the admin draft', () => {
    const ok = { name: 'Monthly Pro', priceMinor: 99_900, includedCreditsCenti: 0 };
    expect(planDraftIssues({ ...ok, perCaseDiscountBps: 1000 })).toEqual([]);
    expect(planDraftIssues({ ...ok, perCaseDiscountBps: 0 })).toEqual([
      'Add a discount on every case, included credits, or both.',
    ]);
    expect(planDraftIssues({ ...ok, name: ' ', perCaseDiscountBps: 12_000 })).toEqual([
      'Give the plan a name.',
      'Discount must be between 0% and 100%.',
    ]);
    expect(planDraftIssues({ ...ok, perCaseDiscountBps: 1000, prices: { USD: -1 } })).toContain(
      'Prices cannot be negative.',
    );
  });
});

describe('member discount in quotes', () => {
  const fmt = (m: number) => `₹${(m / 100).toFixed(2)}`;
  const d = {
    planCode: 'MEMBER_MONTHLY_PRO',
    planName: 'Monthly Pro',
    bps: 1000,
    amountMinor: 50_000,
  };

  it('labels the discount', () => {
    expect(memberDiscountLabel(d)).toBe('Member discount (Monthly Pro) −10%');
    expect(memberDiscountLabel(null)).toBeNull();
    expect(memberDiscountLabel({ ...d, bps: 0 })).toBeNull();
  });

  it('shows it as the secondary line of the review price', () => {
    const cov = {
      status: 'PAY' as const,
      coveredByCredits: false,
      debitCenti: 0,
      payMinor: 450_000,
      memberDiscount: d,
    };
    expect(coverageLabel(cov, fmt, 500_000)).toEqual({
      primary: '₹4500.00',
      secondary: 'Member discount (Monthly Pro) −10% · list ₹5000.00',
      covered: false,
    });
    expect(
      coverageLabel({ ...cov, status: 'PARTIAL', debitCenti: 100 }, fmt, 500_000).secondary,
    ).toBe('After 1 credits · Member discount (Monthly Pro) −10% · list ₹5000.00');
    expect(coverageLabel({ ...cov, memberDiscount: null }, fmt, 500_000).secondary).toBeNull();
  });

  it('is part of the quote DTO', () => {
    const shape = QuoteResponseSchema.shape.coverage.unwrap();
    expect(
      shape.safeParse({
        status: 'PAY',
        coveredByCredits: false,
        debitCenti: 0,
        shortfallCenti: 100,
        payMinor: 450_000,
        reason: 'Monthly Pro member price',
        memberDiscount: d,
      }).success,
    ).toBe(true);
  });
});
