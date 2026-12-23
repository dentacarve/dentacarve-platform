import type { PublicCatalogDto } from '@dd/shared';
import {
  caseTypeNames,
  fallbackCaseTypes,
  fallbackTiers,
  faqs,
  homeCurrency,
  regionFromLocale,
  steps,
  tierCards,
  usps,
} from '../src/screens/home/homeContent';
import { setLocale } from '../src/i18n/core';
import { actionCallouts, summarizeCases } from '../src/screens/cases/casesDashboard';
import { storeReviewUrl } from '../src/config/reviews';

const catalog: PublicCatalogDto = {
  currency: 'INR',
  priced: true,
  tiers: [
    {
      code: 'RUSH',
      name: 'Rush',
      durationMinutes: 180,
      minDurationMinutes: 120,
      calendar: 'STAFFED_HOURS',
      sortOrder: 3,
    },
    {
      code: 'STANDARD',
      name: 'Standard',
      durationMinutes: 1440,
      minDurationMinutes: null,
      calendar: '24x7',
      sortOrder: 1,
    },
  ],
  caseTypes: [
    {
      code: 'CROWN',
      name: 'Crown',
      category: 'FIXED',
      basis: 'PER_UNIT',
      creditWeightCenti: 100,
      eligibleTierCodes: ['STANDARD', 'RUSH'],
      minUnits: null,
      maxUnits: null,
      units: 1,
      prices: [
        { tierCode: 'STANDARD', totalMinor: 120000 },
        { tierCode: 'RUSH', totalMinor: 250000 },
      ],
    },
    {
      code: 'BRIDGE',
      name: 'Bridge',
      category: 'FIXED',
      basis: 'PER_UNIT',
      creditWeightCenti: 100,
      eligibleTierCodes: ['STANDARD'],
      minUnits: 3,
      maxUnits: null,
      units: 3,
      prices: [{ tierCode: 'STANDARD', totalMinor: 330000 }],
    },
  ],
} as unknown as PublicCatalogDto;

describe('home content', () => {
  it('keeps the USP list and steps short', () => {
    expect(usps()).toHaveLength(6);
    expect(steps().length).toBeGreaterThanOrEqual(3);
    expect(steps().length).toBeLessThanOrEqual(4);
    expect(usps()[0]!.title).toBe('One app for everything');
  });

  it('follows the active language', () => {
    setLocale('fr');
    try {
      expect(usps()[0]!.title).toBe('Une seule application');
      expect(faqs()).toHaveLength(5);
      expect(fallbackTiers()[2]!.name).toBe('Urgent');
      expect(fallbackTiers()[2]!.turnaround).toBe('2–3 h');
    } finally {
      setLocale('en');
    }
  });

  it('builds tier cards in sort order with the cheapest list price', () => {
    const cards = tierCards(catalog);
    expect(cards.map((c) => c.code)).toEqual(['STANDARD', 'RUSH']);
    expect(cards[0]!.turnaround).toBe('24 h');
    expect(cards[0]!.fromPrice).toMatch(/^from .*1,200/);
    expect(cards[0]!.allDay).toBe(true);
    expect(cards[1]!.turnaround).toBe('2–3 h');
    expect(cards[1]!.allDay).toBe(false);
  });

  it('shows tiers without prices when the catalogue is unpriced or missing', () => {
    expect(tierCards({ ...catalog, priced: false }).every((c) => c.fromPrice === null)).toBe(true);
    expect(tierCards(null)).toEqual(fallbackTiers());
    expect(tierCards(null).map((c) => c.turnaround)).toEqual(['24 h', '8 h', '2–3 h']);
    expect(caseTypeNames(undefined)).toEqual(fallbackCaseTypes());
    expect(caseTypeNames(catalog)).toEqual(['Crown', 'Bridge']);
  });

  it('picks the price currency from the user, then the device region', () => {
    expect(regionFromLocale('en-IN')).toBe('IN');
    expect(regionFromLocale('en_US')).toBe('US');
    expect(regionFromLocale('en')).toBeNull();
    expect(homeCurrency('US', 'en-IN')).toBe('USD');
    expect(homeCurrency(null, 'en-IN')).toBe('INR');
    expect(homeCurrency(null, null)).toBe('INR');
  });
});

describe('cases dashboard summary', () => {
  const items = [
    { status: 'PREVIEW_READY' },
    { status: 'PREVIEW_READY' },
    { status: 'AWAITING_PAYMENT' },
    { status: 'IN_DESIGN' },
    { status: 'ON_HOLD' },
    { status: 'FILES_RELEASED' },
  ];

  it('counts cases by stage', () => {
    const s = summarizeCases(items);
    expect(s.awaitingApproval).toBe(2);
    expect(s.toPay).toBe(1);
    expect(s.needsInfo).toBe(1);
    expect(s.inDesign).toBe(1);
    expect(s.done).toBe(1);
    expect(s.toApprove).toBe(3);
  });

  it('writes the action call-outs, most urgent first', () => {
    expect(actionCallouts(summarizeCases(items)).map((c) => c.text)).toEqual([
      '2 designs waiting for your approval',
      '1 approved case ready to pay',
      '1 case needs information from you',
    ]);
    expect(actionCallouts(summarizeCases([]))).toEqual([]);
  });
});

describe('storeReviewUrl', () => {
  const cfg = { iosAppStoreId: '', androidPackage: 'com.example.app', googleReviewUrl: '' };
  it('opens the write-review sheet on iOS when the app id is set', () => {
    expect(storeReviewUrl('ios', { ...cfg, iosAppStoreId: '123' })).toBe(
      'https://apps.apple.com/app/id123?action=write-review',
    );
    expect(storeReviewUrl('ios', cfg)).toContain('apps.apple.com/search');
  });
  it('opens the Play listing on Android', () => {
    expect(storeReviewUrl('android', cfg)).toContain('details?id=com.example.app');
  });
});
