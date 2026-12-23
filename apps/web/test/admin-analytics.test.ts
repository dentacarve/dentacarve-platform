import { describe, expect, it } from 'vitest';
import {
  lastDays,
  matchingPreset,
  pctLabel,
  propertyChips,
  signupsBySource,
  touchComparison,
} from '@/app/(admin)/admin/analytics/helpers';
import { ADMIN_NAV, permissionsFor } from '@/lib/nav';

const NOW = new Date('2026-12-13T22:30:00.000Z');

describe('admin analytics helpers', () => {
  it('builds UTC ranges that include today', () => {
    expect(lastDays(7, NOW)).toEqual({ from: '2026-12-07', to: '2026-12-13' });
    expect(lastDays(30, NOW)).toEqual({ from: '2026-11-14', to: '2026-12-13' });
  });

  it('recognises presets and custom ranges', () => {
    expect(matchingPreset(lastDays(90, NOW), NOW)).toBe(90);
    expect(matchingPreset({ from: '2026-12-01', to: '2026-12-13' }, NOW)).toBeNull();
  });

  it('renders properties as compact key=value chips', () => {
    const chips = propertyChips({ cta: 'hero_start', n: 3, ok: true, empty: '', nested: { a: 1 } });
    expect(chips.map((c) => c.text)).toEqual([
      'cta=hero_start',
      'n=3',
      'ok=true',
      'nested={"a":1}',
    ]);
    const long = propertyChips({ path: `/${'x'.repeat(100)}` }, 20)[0]!;
    expect(long.text).toHaveLength(20);
    expect(long.text.endsWith('…')).toBe(true);
    expect(long.full.length).toBeGreaterThan(100);
  });

  it('compares first and last touch sign-ups', () => {
    const data = {
      rows: [
        {
          source: 'google',
          medium: 'cpc',
          campaign: 'a',
          sessions: 9,
          visitors: 8,
          signups: 2,
          orders: 1,
        },
        {
          source: 'google',
          medium: 'cpc',
          campaign: 'b',
          sessions: 3,
          visitors: 3,
          signups: 1,
          orders: 0,
        },
        {
          source: '(direct)',
          medium: '(none)',
          campaign: '(not set)',
          sessions: 5,
          visitors: 5,
          signups: 0,
          orders: 0,
        },
      ],
      lastTouch: [
        { source: 'linkedin', medium: 'social', signups: 2 },
        { source: 'google', medium: 'cpc', signups: 1 },
      ],
    };
    expect(touchComparison(data)).toEqual([
      { source: 'google', medium: 'cpc', first: 3, last: 1 },
      { source: 'linkedin', medium: 'social', first: 0, last: 2 },
    ]);
    expect(signupsBySource(data)).toEqual([
      { source: 'google', first: 3, last: 1 },
      { source: 'linkedin', first: 0, last: 2 },
    ]);
  });

  it('formats percentages', () => {
    expect(pctLabel(12.345)).toBe('12.3%');
    expect(pctLabel(undefined)).toBe('—');
  });

  it('gates the nav entry exactly like reports', () => {
    const item = ADMIN_NAV.find((i) => i.href === '/admin/analytics');
    expect(item?.group).toBe(ADMIN_NAV.find((i) => i.href === '/admin/reports')?.group);
    expect(permissionsFor('/admin/analytics')).toEqual(permissionsFor('/admin/reports'));
  });
});
