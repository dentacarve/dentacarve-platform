import { describe, expect, it } from 'vitest';
import {
  CASE_TYPE_SEEDS,
  PriceSnapshotSchema,
  PricingError,
  type PricingRule,
  type PricingRuleSet,
  quote,
  selectRuleSet,
  snapshotTotal,
  USD_PRICE_CARD,
} from '../src';

const at = new Date('2027-01-15T10:00:00Z');

function seedRuleSet(extra: PricingRule[] = [], version = 1): PricingRuleSet {
  const rules: PricingRule[] = [];
  for (const ct of CASE_TYPE_SEEDS) {
    const card = USD_PRICE_CARD[ct.code]!;
    for (const tier of ['STANDARD', 'EXPRESS', 'RUSH'] as const) {
      const amount = card[tier];
      if (amount === null) continue;
      rules.push({
        id: `${ct.code}-${tier}`,
        kind: 'BASE',
        caseTypeCode: ct.code,
        tierCode: tier,
        basis: ct.basis,
        unitAmountMinor: amount,
        active: true,
      });
    }
  }
  return {
    id: `rs-${version}`,
    code: 'USD-DEFAULT',
    version,
    currency: 'USD',
    effectiveFrom: new Date('2027-01-01T00:00:00Z'),
    rules: [...rules, ...extra],
  };
}

describe('pricing engine', () => {
  it('prices a single crown from the seed card', () => {
    const s = quote(seedRuleSet(), {
      caseTypeCode: 'CROWN',
      tierCode: 'STANDARD',
      units: 1,
      currency: 'USD',
      at,
    });
    expect(s.totalMinor).toBe(1100);
    expect(s.lines).toHaveLength(1);
    expect(s.ruleSetVersion).toBe(1);
  });

  it('multiplies per-unit and ignores units for per-case', () => {
    expect(
      quote(seedRuleSet(), {
        caseTypeCode: 'BRIDGE_UNIT',
        tierCode: 'RUSH',
        units: 3,
        currency: 'USD',
        at,
      }).totalMinor,
    ).toBe(6000);
    expect(
      quote(seedRuleSet(), {
        caseTypeCode: 'SURGICAL_GUIDE',
        tierCode: 'EXPRESS',
        units: 4,
        currency: 'USD',
        at,
      }).totalMinor,
    ).toBe(15000);
  });

  it('refuses tiers not offered (rush denture)', () => {
    expect(() =>
      quote(seedRuleSet(), {
        caseTypeCode: 'DENTURE_ARCH',
        tierCode: 'RUSH',
        units: 1,
        currency: 'USD',
        at,
      }),
    ).toThrow(PricingError);
  });

  it('most specific base rule wins (org override > plan > default)', () => {
    const set = seedRuleSet([
      {
        id: 'plan',
        kind: 'BASE',
        caseTypeCode: 'CROWN',
        tierCode: 'STANDARD',
        planCode: 'LAB_100',
        basis: 'PER_UNIT',
        unitAmountMinor: 900,
        active: true,
      },
      {
        id: 'org',
        kind: 'BASE',
        caseTypeCode: 'CROWN',
        tierCode: 'STANDARD',
        organizationId: 'org_1',
        basis: 'PER_UNIT',
        unitAmountMinor: 800,
        active: true,
      },
    ]);
    const base = { caseTypeCode: 'CROWN', tierCode: 'STANDARD', units: 2, currency: 'USD', at };
    expect(quote(set, base).totalMinor).toBe(2200);
    expect(quote(set, { ...base, planCode: 'LAB_100' }).totalMinor).toBe(1800);
    expect(quote(set, { ...base, planCode: 'LAB_100', organizationId: 'org_1' }).totalMinor).toBe(
      1600,
    );
  });

  it('applies modifiers: best per stack group, groups stack in priority order, half-up rounding', () => {
    const set = seedRuleSet([
      {
        id: 'm1',
        kind: 'MODIFIER',
        code: 'VOLUME_10',
        label: 'Volume 10+',
        adjustmentBps: -1000,
        fixedPer: 'CASE',
        priority: 10,
        stackGroup: 'volume',
        minUnits: 10,
        active: true,
      },
      {
        id: 'm2',
        kind: 'MODIFIER',
        code: 'VOLUME_5',
        label: 'Volume 5+',
        adjustmentBps: -500,
        fixedPer: 'CASE',
        priority: 5,
        stackGroup: 'volume',
        minUnits: 5,
        active: true,
      },
      {
        id: 'm3',
        kind: 'MODIFIER',
        code: 'MODEL_ADDON',
        label: 'Model STL add-on',
        adjustmentMinor: 300,
        fixedPer: 'CASE',
        priority: 1,
        stackGroup: 'addon',
        active: true,
      },
      {
        id: 'm4',
        kind: 'MODIFIER',
        code: 'OFF',
        label: 'Inactive',
        adjustmentBps: -9000,
        fixedPer: 'CASE',
        priority: 99,
        stackGroup: 'x',
        active: false,
      },
    ]);
    const s = quote(set, {
      caseTypeCode: 'CROWN',
      tierCode: 'EXPRESS',
      units: 11,
      currency: 'USD',
      at,
    });
    // 11 x 1600 = 17600; -10% = -1760 -> 15840; +300 -> 16140
    expect(s.subtotalMinor).toBe(17600);
    expect(s.lines.map((l) => l.code)).toEqual(['CROWN:EXPRESS', 'VOLUME_10', 'MODEL_ADDON']);
    expect(s.totalMinor).toBe(16140);
    expect(snapshotTotal(s)).toBe(s.totalMinor);

    const s5 = quote(set, {
      caseTypeCode: 'CROWN',
      tierCode: 'STANDARD',
      units: 7,
      currency: 'USD',
      at,
    });
    // 7 x 1100 = 7700; -5% = -385 -> 7315; +300 = 7615
    expect(s5.totalMinor).toBe(7615);
  });

  it('never discounts below zero and enforces minimum charge', () => {
    const set = seedRuleSet([
      {
        id: 'free',
        kind: 'MODIFIER',
        code: 'FIRST_CASE_FREE',
        label: 'First case free',
        adjustmentBps: -10000,
        fixedPer: 'CASE',
        priority: 100,
        stackGroup: 'promo',
        organizationId: 'org_new',
        active: true,
      },
      {
        id: 'flat',
        kind: 'MODIFIER',
        code: 'FLAT',
        label: 'Flat off',
        adjustmentMinor: -5000,
        fixedPer: 'CASE',
        priority: 1,
        stackGroup: 'flat',
        organizationId: 'org_new',
        active: true,
      },
      {
        id: 'min',
        kind: 'BASE',
        caseTypeCode: 'VENEER',
        tierCode: 'STANDARD',
        countryCode: 'GB',
        basis: 'PER_UNIT',
        unitAmountMinor: 1100,
        minimumMinor: 3000,
        active: true,
      },
    ]);
    expect(
      quote(set, {
        caseTypeCode: 'CROWN',
        tierCode: 'STANDARD',
        units: 1,
        currency: 'USD',
        organizationId: 'org_new',
        at,
      }).totalMinor,
    ).toBe(0);
    const m = quote(set, {
      caseTypeCode: 'VENEER',
      tierCode: 'STANDARD',
      units: 1,
      currency: 'USD',
      countryCode: 'GB',
      at,
    });
    expect(m.totalMinor).toBe(3000);
    expect(m.lines.some((l) => l.kind === 'MINIMUM')).toBe(true);
  });

  it('produces a serialisable snapshot', () => {
    const s = quote(seedRuleSet(), {
      caseTypeCode: 'IMPLANT_CROWN',
      tierCode: 'RUSH',
      units: 2,
      currency: 'USD',
      at,
    });
    const round = PriceSnapshotSchema.parse(JSON.parse(JSON.stringify(s)));
    expect(round.totalMinor).toBe(9000);
    expect(round.lines.every((l) => Number.isInteger(l.amountMinor))).toBe(true);
  });

  it('rejects currency mismatch', () => {
    expect(() =>
      quote(seedRuleSet(), {
        caseTypeCode: 'CROWN',
        tierCode: 'STANDARD',
        units: 1,
        currency: 'INR',
        at,
      }),
    ).toThrow(/Price book is USD/);
  });

  it('selects the effective rule set by date and version (BR-43)', () => {
    const v1 = seedRuleSet([], 1);
    const v2 = { ...seedRuleSet([], 2), effectiveFrom: new Date('2027-02-01T00:00:00Z') };
    expect(selectRuleSet([v1, v2], 'USD', at).version).toBe(1);
    expect(selectRuleSet([v1, v2], 'USD', new Date('2027-03-01')).version).toBe(2);
    expect(() => selectRuleSet([v1, v2], 'EUR', at)).toThrow(PricingError);
  });
});
