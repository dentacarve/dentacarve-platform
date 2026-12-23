/**
 * Unit tests for the DB-cost gate (scripts/db-cost.ts, run in CI by
 * scripts/check-db-cost.ts). Ported from the earlier app's db-cost rules.
 */
import { describe, expect, it } from 'vitest';
import {
  collectCrons,
  cronCost,
  expandField,
  fireMinutes,
  ruleViolations,
} from '../../../scripts/db-cost';

describe('expandField', () => {
  it('handles *, */n, a, a-b, a-b/n and lists', () => {
    expect(expandField('*', 0, 3)).toEqual([0, 1, 2, 3]);
    expect(expandField('*/15', 0, 59)).toEqual([0, 15, 30, 45]);
    expect(expandField('30', 0, 59)).toEqual([30]);
    expect(expandField('1-3', 0, 59)).toEqual([1, 2, 3]);
    expect(expandField('0-10/5', 0, 59)).toEqual([0, 5, 10]);
    expect(expandField('5,1,5', 0, 59)).toEqual([1, 5]);
    expect(expandField('30/15', 0, 59)).toEqual([30, 45]);
  });

  it('throws on anything it cannot parse rather than guessing', () => {
    expect(() => expandField('60', 0, 59)).toThrow();
    expect(() => expandField('MON', 0, 59)).toThrow();
    expect(() => expandField('*/0', 0, 59)).toThrow();
    expect(() => expandField('1-2-3', 0, 59)).toThrow();
  });
});

describe('fireMinutes', () => {
  it('expands minute × hour, ignoring day fields', () => {
    expect(fireMinutes('30 * * * *')).toHaveLength(24);
    expect(fireMinutes('30 2 * * 1')).toEqual([150]);
    expect(() => fireMinutes('30 * * *')).toThrow(/5-field/);
  });
});

describe('cronCost', () => {
  it('one hourly cron at :30 costs 24 wakes × 5 min = 120 min/day (the baseline)', () => {
    const r = cronCost([{ path: '/v1/internal/cron/hourly', schedule: '30 * * * *' }]);
    expect(r.awakeMinutesPerDay).toBe(120);
    expect(r.wakeEventsPerDay).toBe(24);
    expect(r.invocationsPerDay).toBe(24);
    expect(r.alwaysOn).toEqual([]);
  });

  it('crons sharing :30 share one wake window; different minutes do not', () => {
    const same = cronCost([
      { path: '/a', schedule: '30 * * * *' },
      { path: '/b', schedule: '30 */2 * * *' },
    ]);
    expect(same.awakeMinutesPerDay).toBe(120);
    const spread = cronCost([
      { path: '/a', schedule: '30 * * * *' },
      { path: '/b', schedule: '0 * * * *' },
    ]);
    expect(spread.awakeMinutesPerDay).toBe(240);
  });

  it('flags a cadence tighter than the suspend window as always-on', () => {
    const r = cronCost([{ path: '/poll', schedule: '* * * * *' }]);
    expect(r.awakeMinutesPerDay).toBe(1440);
    expect(r.alwaysOn).toEqual(['/poll']);
  });

  it('wraps the hold window past midnight', () => {
    expect(cronCost([{ path: '/late', schedule: '58 23 * * *' }]).awakeMinutesPerDay).toBe(5);
  });
});

describe('ruleViolations (all crons at :30, none more often than hourly)', () => {
  it('accepts hourly and slower schedules on :30', () => {
    expect(
      ruleViolations([
        { path: '/h', schedule: '30 * * * *' },
        { path: '/d', schedule: '30 3 * * *' },
        { path: '/w', schedule: '30 4 * * 1' },
      ]),
    ).toEqual([]);
  });

  it('rejects a schedule off minute 30', () => {
    const v = ruleViolations([{ path: '/x', schedule: '0 * * * *' }]);
    expect(v).toHaveLength(1);
    expect(v[0]!.reason).toMatch(/minute 30/);
  });

  it('rejects anything more frequent than hourly, even if it includes :30', () => {
    const v = ruleViolations([{ path: '/x', schedule: '0,30 * * * *' }]);
    expect(v.map((x) => x.reason).join(' ')).toMatch(/more often than hourly/);
    expect(ruleViolations([{ path: '/y', schedule: '*/5 * * * *' }]).length).toBeGreaterThan(0);
  });

  it('reports unparseable schedules instead of passing them', () => {
    const v = ruleViolations([{ path: '/x', schedule: '@hourly' }]);
    expect(v[0]!.reason).toMatch(/cannot parse/);
  });
});

describe('collectCrons', () => {
  it('merges crons from several vercel.json files and tags the source', () => {
    const crons = collectCrons([
      { path: 'apps/api/vercel.json', json: { crons: [{ path: '/a', schedule: '30 * * * *' }] } },
      { path: 'workers/python/vercel.json', json: { functions: {} } },
      { path: 'apps/web/vercel.json', json: { crons: [{ path: '/b', schedule: '30 1 * * *' }] } },
    ]);
    expect(crons).toEqual([
      { path: '/a', schedule: '30 * * * *', source: 'apps/api/vercel.json' },
      { path: '/b', schedule: '30 1 * * *', source: 'apps/web/vercel.json' },
    ]);
  });

  it('throws on malformed cron entries', () => {
    expect(() => collectCrons([{ path: 'v.json', json: { crons: {} } }])).toThrow();
    expect(() => collectCrons([{ path: 'v.json', json: { crons: [{ path: '/a' }] } }])).toThrow();
  });
});
