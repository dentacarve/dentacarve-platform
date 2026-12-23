/** Push broadcast audience targeting + OTA rollout selection (pure helpers). */
import { PushAudienceSchema, PushBroadcastRequestSchema } from '@dd/shared';
import { describe, expect, it } from 'vitest';
import {
  audienceDeviceWhere,
  audienceLabel,
  broadcastData,
  compareVersions,
  parseAppVersion,
  refineRecipients,
  validateSchedule,
  versionInRange,
} from '../src/modules/notifications/push-audience';
import {
  campaignStatus,
  summariseDispatches,
} from '../src/modules/notifications/push-broadcast.service';
import {
  deterministicBucket,
  isInRollout,
  parseRolloutBucket,
  pickActiveRelease,
} from '../src/modules/ota/ota-signing';

const NOW = new Date('2026-12-22T10:00:00Z');

describe('push audience → device filter', () => {
  it('everyone: only live devices of active, non-deleted users', () => {
    expect(audienceDeviceWhere({ kind: 'all' }, NOW)).toEqual({
      disabledAt: null,
      user: { status: 'ACTIVE', deletedAt: null },
    });
  });

  it('customers = members of non-internal orgs', () => {
    const w = audienceDeviceWhere({ kind: 'customers' }, NOW);
    expect(w.user).toMatchObject({
      memberships: { some: { status: 'ACTIVE', organization: { isInternal: false } } },
    });
  });

  it('designers vs staff split the internal org by role', () => {
    const d = audienceDeviceWhere({ kind: 'designers' }, NOW) as {
      user: { memberships: { some: { role: { code: { in?: string[]; notIn?: string[] } } } } };
    };
    const s = audienceDeviceWhere({ kind: 'staff' }, NOW) as typeof d;
    expect(d.user.memberships.some.role.code.in).toEqual(['DESIGNER', 'FREELANCER', 'QC_REVIEWER']);
    expect(s.user.memberships.some.role.code.notIn).toEqual(d.user.memberships.some.role.code.in);
  });

  it('org, user, platform, locale and recency refinements', () => {
    const w = audienceDeviceWhere(
      {
        kind: 'org',
        orgId: 'o1',
        platforms: ['ios'],
        locales: ['en', 'hi'],
        activeWithinDays: 7,
      },
      NOW,
    );
    expect(w).toMatchObject({
      platform: { in: ['ios'] },
      lastSeenAt: { gte: new Date('2026-12-15T10:00:00Z') },
      user: {
        locale: { in: ['en', 'hi'] },
        memberships: { some: { status: 'ACTIVE', organizationId: 'o1' } },
      },
    });
    expect(audienceDeviceWhere({ kind: 'user', userId: 'u9' }, NOW).userId).toBe('u9');
  });

  it('schema requires the org / user for those kinds', () => {
    expect(PushAudienceSchema.safeParse({ kind: 'org' }).success).toBe(false);
    expect(PushAudienceSchema.safeParse({ kind: 'user', userId: 'u' }).success).toBe(true);
    expect(PushAudienceSchema.safeParse({ kind: 'all', minAppVersion: '1.x' }).success).toBe(false);
  });

  it('broadcast links: app paths, our scheme or https only; https images', () => {
    const base = { title: 't', body: 'b', audience: { kind: 'all' } };
    expect(PushBroadcastRequestSchema.safeParse({ ...base, link: '/app/billing' }).success).toBe(
      true,
    );
    expect(
      PushBroadcastRequestSchema.safeParse({ ...base, link: 'dentacarve://app/new' }).success,
    ).toBe(true);
    expect(
      PushBroadcastRequestSchema.safeParse({ ...base, link: 'javascript:alert(1)' }).success,
    ).toBe(false);
    expect(
      PushBroadcastRequestSchema.safeParse({ ...base, imageUrl: 'http://x.io/a.png' }).success,
    ).toBe(false);
  });
});

describe('app version range', () => {
  it('parses the x-app-version header format', () => {
    expect(parseAppVersion('1.4.0(45)')).toEqual([1, 4, 0]);
    expect(parseAppVersion('2.1')).toEqual([2, 1, 0]);
    expect(parseAppVersion('web')).toBeNull();
    expect(compareVersions([1, 10, 0], [1, 9, 9])).toBe(1);
  });

  it('inclusive bounds; unknown versions drop out only when a bound is set', () => {
    expect(versionInRange('1.4.0(45)', '1.4', '1.4.0')).toBe(true);
    expect(versionInRange('1.3.9(40)', '1.4')).toBe(false);
    expect(versionInRange('1.5.0(50)', undefined, '1.4.9')).toBe(false);
    expect(versionInRange(null)).toBe(true);
    expect(versionInRange(null, '1.0')).toBe(false);
  });
});

describe('refineRecipients', () => {
  const dev = (
    token: string,
    userId: string,
    platform: string,
    appVersion: string,
    push?: boolean,
  ) => ({
    token,
    userId,
    platform,
    appVersion,
    user: { notificationPrefs: push === undefined ? null : { push } },
  });
  const list = [
    dev('t1', 'u1', 'ios', '1.4.0(45)'),
    dev('t2', 'u1', 'android', '1.2.0(30)'),
    dev('t3', 'u2', 'android', '1.5.0(50)', false),
    dev('t1', 'u1', 'ios', '1.4.0(45)'), // duplicate token
    dev('t4', 'u3', 'ios', '1.6.0(60)', true),
  ];

  it('honours push opt-out, de-duplicates tokens and counts platforms', () => {
    const r = refineRecipients(list, {});
    expect(r.devices.map((d) => d.token)).toEqual(['t1', 't2', 't4']);
    expect(r).toMatchObject({ users: 2, ios: 2, android: 1, optedOut: 1 });
  });

  it('test-sends ignore the opt-out', () => {
    expect(refineRecipients(list, {}, { ignorePrefs: true }).devices).toHaveLength(4);
  });

  it('applies the version range', () => {
    const r = refineRecipients(list, { minAppVersion: '1.4' });
    expect(r.devices.map((d) => d.token)).toEqual(['t1', 't4']);
  });
});

describe('broadcast helpers', () => {
  it('labels audiences for the history table', () => {
    expect(audienceLabel({ kind: 'customers', platforms: ['android'], minAppVersion: '1.4' })).toBe(
      'Customers · Android · ≥ v1.4',
    );
    expect(audienceLabel({ kind: 'org', orgId: 'o1' }, { org: 'Smile Clinic' })).toBe(
      'Org: Smile Clinic',
    );
  });

  it('FCM data carries the campaign id (open tracking) and string-only values', () => {
    const d = broadcastData('c1', 'BROADCAST', '/app/billing', null);
    expect(d).toEqual({
      kind: 'BROADCAST',
      eventCode: 'BROADCAST',
      campaignId: 'c1',
      url: '/app/billing',
    });
    expect(Object.values(d).every((v) => typeof v === 'string')).toBe(true);
  });

  it('schedule window: ≥ 1 minute and ≤ 30 days ahead', () => {
    expect(validateSchedule(undefined, NOW)).toEqual({ at: null });
    expect(validateSchedule('2026-12-22T10:00:30Z', NOW).error).toMatch(/minute/);
    expect(validateSchedule('2027-02-01T10:00:00Z', NOW).error).toMatch(/30 days/);
    expect(validateSchedule('2026-12-23T09:00:00Z', NOW).at?.toISOString()).toBe(
      '2026-12-23T09:00:00.000Z',
    );
  });

  it('maps dispatch status to campaign status', () => {
    const m = { scheduledFor: null } as never;
    expect(campaignStatus({ status: 'SENT' }, m)).toBe('SENT');
    expect(campaignStatus({ status: 'SKIPPED' }, m)).toBe('CANCELLED');
    expect(campaignStatus({ status: 'QUEUED' }, m)).toBe('SENDING');
    expect(
      campaignStatus({ status: 'QUEUED' }, { scheduledFor: '2026-12-23T00:00:00Z' } as never),
    ).toBe('SCHEDULED');
  });

  it('summarises dispatches per day (zero-filled) and per event', () => {
    const s = summariseDispatches(
      [
        { createdAt: new Date('2026-12-22T01:00:00Z'), status: 'SENT', eventCode: 'BROADCAST' },
        { createdAt: new Date('2026-12-21T01:00:00Z'), status: 'FAILED', eventCode: 'CASE_READY' },
        { createdAt: new Date('2026-12-21T02:00:00Z'), status: 'SENT', eventCode: 'CASE_READY' },
      ],
      3,
      NOW,
    );
    expect(s.byDay).toEqual([
      { day: '2026-12-20', sent: 0, failed: 0 },
      { day: '2026-12-21', sent: 1, failed: 1 },
      { day: '2026-12-22', sent: 1, failed: 0 },
    ]);
    expect(s.byEvent[0]).toEqual({ eventCode: 'CASE_READY', sent: 1, failed: 1 });
  });
});

describe('OTA rollout', () => {
  it('canary boundaries (buckets 0–99)', () => {
    expect(isInRollout(0, 0)).toBe(false);
    expect(isInRollout(19, 20)).toBe(true);
    expect(isInRollout(20, 20)).toBe(false);
    expect(isInRollout(99, 100)).toBe(true);
  });

  it('sticky bucket from Expo-Extra-Params, clamped; deterministic fallback', () => {
    expect(parseRolloutBucket('rollout-bucket="42"')).toBe(42);
    expect(parseRolloutBucket('rollout-bucket=250')).toBe(99);
    expect(parseRolloutBucket(null)).toBeNull();
    expect(deterministicBucket('install-a')).toBe(deterministicBucket('install-a'));
  });

  it('a 20% canary reaches about a fifth of installs', () => {
    let hit = 0;
    for (let i = 0; i < 5000; i++) if (isInRollout(deterministicBucket(`dev-${i}`), 20)) hit++;
    expect(hit / 5000).toBeGreaterThan(0.17);
    expect(hit / 5000).toBeLessThan(0.23);
  });

  it('picks the newest release whose canary includes the device, else the newest 100% one', () => {
    const r100 = { id: 'a', sequence: 3, rolloutPercent: 100 };
    const r20 = { id: 'b', sequence: 4, rolloutPercent: 20 };
    const paused = { id: 'c', sequence: 5, rolloutPercent: 0 };
    expect(pickActiveRelease([r100, r20, paused], 5)?.id).toBe('b');
    expect(pickActiveRelease([r100, r20, paused], 50)?.id).toBe('a');
    expect(pickActiveRelease([r20], 50)).toBeNull();
    expect(pickActiveRelease([paused], 0)).toBeNull();
  });
});
