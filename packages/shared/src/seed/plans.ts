/** Sample subscription plans (business case report). Credits in centi-credits, money in cents. */
export interface PlanSeed {
  code: string;
  name: string;
  currency: string;
  priceMinor: number;
  period: 'MONTH' | 'HALF_YEAR' | 'YEAR';
  includedCreditsCenti: number;
  overageUnitMinor: number | null;
  rolloverPeriods: number;
  defaultTierCode: string;
  includedRushUpgrades: number | null;
  perks: string[];
  visibility: 'PUBLIC' | 'PRIVATE';
  sortOrder: number;
}

export const PLAN_SEEDS: PlanSeed[] = [
  {
    code: 'CLINIC_STARTER',
    name: 'Clinic Starter',
    currency: 'USD',
    priceMinor: 9900,
    period: 'MONTH',
    includedCreditsCenti: 1000,
    overageUnitMinor: 1000,
    rolloverPeriods: 1,
    defaultTierCode: 'STANDARD',
    includedRushUpgrades: 2,
    perks: ['Standard by default', '2 free rush upgrades'],
    visibility: 'PUBLIC',
    sortOrder: 10,
  },
  {
    code: 'CLINIC_PRO',
    name: 'Clinic Pro',
    currency: 'USD',
    priceMinor: 24900,
    period: 'MONTH',
    includedCreditsCenti: 3000,
    overageUnitMinor: 900,
    rolloverPeriods: 1,
    defaultTierCode: 'EXPRESS',
    includedRushUpgrades: 5,
    perks: ['Express at standard price', '5 rush upgrades'],
    visibility: 'PUBLIC',
    sortOrder: 20,
  },
  {
    code: 'LAB_100',
    name: 'Lab 100',
    currency: 'USD',
    priceMinor: 74900,
    period: 'MONTH',
    includedCreditsCenti: 10000,
    overageUnitMinor: 750,
    rolloverPeriods: 1,
    defaultTierCode: 'EXPRESS',
    includedRushUpgrades: 10,
    perks: ['Express default', 'Priority queue', '10 rush upgrades'],
    visibility: 'PUBLIC',
    sortOrder: 30,
  },
  {
    code: 'LAB_300',
    name: 'Lab 300 / Dedicated pod',
    currency: 'USD',
    priceMinor: 195000,
    period: 'MONTH',
    includedCreditsCenti: 30000,
    overageUnitMinor: 650,
    rolloverPeriods: 1,
    defaultTierCode: 'EXPRESS',
    includedRushUpgrades: null,
    perks: ['Named designer pod', "Lab's own design presets", 'Rush in staffed hours'],
    visibility: 'PUBLIC',
    sortOrder: 40,
  },
];

/**
 * Discount memberships: no included credits, a flat % off every case for the
 * period. Placeholder prices (INR primary + USD); the admin edits them in
 * Admin → Plans.
 */
export interface MembershipPlanSeed {
  code: string;
  name: string;
  period: 'MONTH' | 'HALF_YEAR' | 'YEAR';
  /** Minor units per currency; the first entry is the primary currency. */
  prices: Record<string, number>;
  perCaseDiscountBps: number;
  perks: string[];
  sortOrder: number;
}

export const MEMBERSHIP_PLAN_SEEDS: MembershipPlanSeed[] = [
  {
    code: 'MEMBER_MONTHLY_PRO',
    name: 'Monthly Pro',
    period: 'MONTH',
    prices: { INR: 99_900, USD: 1_900 },
    perCaseDiscountBps: 1_000,
    perks: ['10% off every case', 'Cancel any time'],
    sortOrder: 5,
  },
  {
    code: 'MEMBER_HALF_YEARLY_PRO',
    name: 'Half-yearly Pro',
    period: 'HALF_YEAR',
    prices: { INR: 499_900, USD: 8_900 },
    perCaseDiscountBps: 1_500,
    perks: ['15% off every case', 'Best value for regular clinics'],
    sortOrder: 6,
  },
];
