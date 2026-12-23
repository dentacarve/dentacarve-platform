/**
 * Memberships (unit, no DB): 6-month period math, member discount on case
 * prices, provider plan reuse and the default payment routing
 * (INR -> Razorpay, everything else -> Stripe).
 */
import { describe, expect, it } from 'vitest';
import { SETTINGS } from '@dd/shared';
import { applyMemberDiscount, CreditsService } from '../src/modules/billing/credits.service';
import {
  addPeriod,
  razorpayTotalCount,
  reusableProviderPlan,
} from '../src/modules/billing/subscriptions.service';
import { PaymentsService } from '../src/modules/payments/payments.service';

const day = (d: Date) => d.toISOString().slice(0, 10);

describe('period math', () => {
  it('adds 1 / 6 / 12 months', () => {
    const start = new Date('2026-12-22T00:00:00Z');
    expect(day(addPeriod(start, 'MONTH'))).toBe('2027-01-22');
    expect(day(addPeriod(start, 'HALF_YEAR'))).toBe('2027-06-22');
    expect(day(addPeriod(start, 'YEAR'))).toBe('2027-12-22');
    expect(day(addPeriod(start, 'HALF_YEAR', 2))).toBe('2027-12-22');
  });

  it('rolls credits over by whole periods', () => {
    const svc = Object.create(CreditsService.prototype) as CreditsService;
    const end = new Date('2027-06-22T00:00:00Z');
    expect(day(svc.lotExpiry(end, { period: 'HALF_YEAR', rolloverPeriods: 1 }))).toBe('2027-12-22');
    expect(day(svc.lotExpiry(end, { period: 'MONTH', rolloverPeriods: 2 }))).toBe('2027-08-22');
    expect(day(svc.lotExpiry(end, { period: 'YEAR', rolloverPeriods: 1 }))).toBe('2028-06-22');
    expect(day(svc.lotExpiry(end, { period: 'HALF_YEAR', rolloverPeriods: 0 }))).toBe('2027-06-22');
  });

  it('authorises about 5 years of Razorpay renewals', () => {
    expect(razorpayTotalCount('MONTH')).toBe(60);
    expect(razorpayTotalCount('HALF_YEAR')).toBe(10);
    expect(razorpayTotalCount('YEAR')).toBe(5);
  });
});

describe('member discount', () => {
  const monthly = { code: 'MEMBER_MONTHLY_PRO', name: 'Monthly Pro', perCaseDiscountBps: 1000 };

  it('takes the % off the case price, rounded half-up', () => {
    expect(applyMemberDiscount(500_000, monthly)).toEqual({
      payMinor: 450_000,
      discount: {
        planCode: 'MEMBER_MONTHLY_PRO',
        planName: 'Monthly Pro',
        bps: 1000,
        amountMinor: 50_000,
      },
    });
    // 15% of 999 = 149.85 -> 150
    expect(applyMemberDiscount(999, { ...monthly, perCaseDiscountBps: 1500 }).payMinor).toBe(849);
  });

  it('does nothing without a plan, a discount or an amount', () => {
    expect(applyMemberDiscount(500_000, null)).toEqual({ payMinor: 500_000, discount: null });
    expect(
      applyMemberDiscount(500_000, { ...monthly, perCaseDiscountBps: null }).discount,
    ).toBeNull();
    expect(applyMemberDiscount(0, monthly)).toEqual({ payMinor: 0, discount: null });
  });

  it('clamps bad discounts to 0..100%', () => {
    expect(applyMemberDiscount(1000, { ...monthly, perCaseDiscountBps: 20_000 }).payMinor).toBe(0);
    expect(applyMemberDiscount(1000, { ...monthly, perCaseDiscountBps: -5 }).payMinor).toBe(1000);
  });

  it('applies to a pure discount membership quote (no credits)', async () => {
    const svc = Object.create(CreditsService.prototype) as CreditsService;
    const plan = {
      ...monthly,
      includedCreditsCenti: 0,
      eligibleCaseTypeCodes: [],
      includedTierCodes: [],
    };
    Object.assign(svc, {
      activeSubscription: async () => ({ id: 'sub_1', plan }),
      balance: async () => 0,
      settings: { get: async () => ({ allowPartial: true }) },
    });
    const cov = await svc.coverage({
      organizationId: 'org_1',
      caseTypeCode: 'CROWN',
      tierCode: 'STANDARD',
      creditsRequiredCenti: 100,
      totalMinor: 500_000,
    });
    expect(cov).toMatchObject({
      status: 'PAY',
      payMinor: 450_000,
      reason: 'Monthly Pro member price',
      memberDiscount: { planName: 'Monthly Pro', bps: 1000, amountMinor: 50_000 },
    });
  });

  it('no plan: full price, no discount line', async () => {
    const svc = Object.create(CreditsService.prototype) as CreditsService;
    Object.assign(svc, { activeSubscription: async () => null, balance: async () => 0 });
    const cov = await svc.coverage({
      organizationId: 'org_1',
      caseTypeCode: 'CROWN',
      tierCode: 'STANDARD',
      creditsRequiredCenti: 100,
      totalMinor: 500_000,
    });
    expect(cov).toMatchObject({ status: 'NO_PLAN', payMinor: 500_000, memberDiscount: null });
  });
});

describe('provider plans', () => {
  it('reuses an auto-created plan only while price and period match', () => {
    const auto = { id: 'plan_rzp_1', amountMinor: 99_900, period: 'MONTH' };
    expect(reusableProviderPlan(auto, 99_900, 'MONTH')).toBe('plan_rzp_1');
    expect(reusableProviderPlan(auto, 89_900, 'MONTH')).toBeNull();
    expect(reusableProviderPlan(auto, 99_900, 'HALF_YEAR')).toBeNull();
    expect(reusableProviderPlan(undefined, 99_900, 'MONTH')).toBeNull();
  });
});

describe('default payment routing', () => {
  const svc = (keys: boolean) => {
    const s = Object.create(PaymentsService.prototype) as PaymentsService;
    Object.assign(s, {
      config: { PAYMENT_PROVIDER: '', isProduction: true },
      providers: {
        RAZORPAY: { isConfigured: () => keys, supportsCurrency: (c: string) => c === 'INR' },
        STRIPE: { isConfigured: () => keys, supportsCurrency: () => true },
        BANK_TRANSFER: { isConfigured: () => true },
      },
    });
    return s;
  };
  const routing = SETTINGS['payments.routing'].default;
  const methods = SETTINGS['payments.methods'].default;

  it('India (INR) goes to Razorpay, international currencies to Stripe', () => {
    expect(svc(true).explainRoute('INR', 'IN', routing, methods)).toMatchObject({
      provider: 'RAZORPAY',
      matchedRule: 0,
    });
    for (const cur of ['USD', 'EUR', 'GBP', 'AED'])
      expect(svc(true).explainRoute(cur, null, routing, methods).provider).toBe('STRIPE');
  });

  it('without keys in production, falls back to bank transfer', () => {
    expect(svc(false).explainRoute('INR', 'IN', routing, methods)).toMatchObject({
      provider: 'BANK_TRANSFER',
      routedProvider: 'RAZORPAY',
    });
  });
});
