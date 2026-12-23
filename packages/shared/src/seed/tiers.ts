/** Default turnaround tiers (C-07/FR-132). Sample values — founder to confirm. */
export interface TierSeed {
  code: string;
  name: string;
  durationMinutes: number;
  /** Lower bound of the promise for display ("2–3 h"). */
  minDurationMinutes?: number;
  calendar: '24x7' | 'BUSINESS_HOURS' | 'STAFFED_HOURS';
  timeZone: string;
  /** Max concurrent cases (rush capacity C-08); null = unlimited. */
  capacityLimit: number | null;
  whenFull: 'HIDE' | 'WAITLIST' | 'SHOW_NEXT_SLOT';
  priceMultiplierBps: number;
  sortOrder: number;
}

export const TIER_SEEDS: TierSeed[] = [
  {
    code: 'STANDARD',
    name: 'Standard (24 h)',
    durationMinutes: 24 * 60,
    calendar: '24x7',
    timeZone: 'Asia/Kolkata',
    capacityLimit: null,
    whenFull: 'SHOW_NEXT_SLOT',
    priceMultiplierBps: 10_000,
    sortOrder: 10,
  },
  {
    code: 'EXPRESS',
    name: 'Express (8 h)',
    durationMinutes: 8 * 60,
    calendar: '24x7',
    timeZone: 'Asia/Kolkata',
    capacityLimit: null,
    whenFull: 'SHOW_NEXT_SLOT',
    priceMultiplierBps: 14_500,
    sortOrder: 20,
  },
  {
    code: 'RUSH',
    name: 'Rush (2–3 h)',
    durationMinutes: 3 * 60,
    minDurationMinutes: 2 * 60,
    calendar: 'STAFFED_HOURS',
    timeZone: 'Asia/Kolkata',
    capacityLimit: 5,
    whenFull: 'SHOW_NEXT_SLOT',
    priceMultiplierBps: 20_000,
    sortOrder: 30,
  },
];
