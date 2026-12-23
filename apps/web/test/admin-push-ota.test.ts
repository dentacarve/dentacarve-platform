import type { OtaReleaseDto } from '@dd/shared';
import { describe, expect, it } from 'vitest';
import { fromRequest, toAudience, toRequest } from '@/app/(admin)/admin/push/draft';
import { slotRows } from '@/app/(admin)/admin/releases/releases-api';
import { ADMIN_NAV, permissionsFor } from '@/lib/nav';

describe('push composer draft → request', () => {
  it('everyone on both platforms sends no refinements', () => {
    expect(toAudience(fromRequest())).toEqual({ kind: 'all' });
  });

  it('maps target, single platform, version range, locales and activity', () => {
    const d = {
      ...fromRequest(),
      kind: 'org' as const,
      target: { id: 'o1', label: 'Smile', hint: null, devices: 3 },
      ios: false,
      minAppVersion: ' 1.4 ',
      locales: 'EN, hi,',
      activeWithinDays: '30',
    };
    expect(toAudience(d)).toEqual({
      kind: 'org',
      orgId: 'o1',
      platforms: ['android'],
      minAppVersion: '1.4',
      locales: ['en', 'hi'],
      activeWithinDays: 30,
    });
  });

  it('custom link, image and schedule round-trip; "reuse" restores the draft', () => {
    const d = {
      ...fromRequest(),
      title: ' Hi ',
      body: 'There',
      destination: 'custom',
      customLink: '/app/cases/123',
      imageUrl: 'https://x.io/a.png',
      when: 'later' as const,
      scheduledFor: '2026-12-24T09:30',
    };
    const r = toRequest(d);
    expect(r).toMatchObject({
      title: 'Hi',
      link: '/app/cases/123',
      imageUrl: 'https://x.io/a.png',
    });
    expect(r.scheduledFor).toMatch(/^2026-12-24T/);
    const back = fromRequest({ ...r, audience: { kind: 'designers', platforms: ['ios'] } });
    expect(back).toMatchObject({
      destination: 'custom',
      customLink: '/app/cases/123',
      kind: 'designers',
      ios: true,
      android: false,
    });
    expect(fromRequest({ link: '/app/billing' }).destination).toBe('/app/billing');
  });
});

const rel = (
  p: Partial<OtaReleaseDto> & Pick<OtaReleaseDto, 'id' | 'sequence' | 'status'>,
): OtaReleaseDto => ({
  channel: 'production',
  runtimeVersion: '1.4.0',
  platform: 'ios',
  kind: 'UPDATE',
  rolloutPercent: 100,
  message: null,
  gitCommit: null,
  assetCount: 1,
  publishedAt: p.status === 'DRAFT' ? null : '2026-12-01T00:00:00.000Z',
  createdAt: `2026-12-${String(p.sequence).padStart(2, '0')}T00:00:00.000Z`,
  ...p,
});

describe('OTA slot rows', () => {
  const list = [
    rel({ id: 'a', sequence: 3, status: 'ARCHIVED' }),
    rel({ id: 'b', sequence: 5, status: 'PUBLISHED', rolloutPercent: 40 }),
    rel({ id: 'c', sequence: 4, status: 'DRAFT' }),
    rel({ id: 'd', sequence: 6, status: 'DRAFT' }),
    rel({ id: 'e', sequence: 1, status: 'PUBLISHED', runtimeVersion: '1.3.0' }),
    rel({ id: 'x', sequence: 9, status: 'PUBLISHED', platform: 'android' }),
  ];
  const rows = slotRows(list, 'production', 'ios');

  it('newest first, one slot only, live per runtime', () => {
    expect(rows.map((r) => r.r.id)).toEqual(['d', 'b', 'c', 'a', 'e']);
    expect(rows.filter((r) => r.live).map((r) => r.r.id)).toEqual(['b', 'e']);
  });

  it('blocks drafts older than the live release and archived ones; newer drafts can go out', () => {
    const by = Object.fromEntries(rows.map((r) => [r.r.id, r]));
    expect(by.d!.blocked).toBeNull();
    expect(by.c!.blocked).toMatch(/Older than live #5/);
    expect(by.a!.blocked).toMatch(/Archived/);
    expect(by.b!.prevSequence).toBe(3);
    expect(by.e!.prevSequence).toBeNull();
  });
});

describe('admin nav', () => {
  it('push dashboard and releases are permission-gated', () => {
    expect(ADMIN_NAV.some((i) => i.href === '/admin/push')).toBe(true);
    expect(permissionsFor('/admin/push')).toContain('notification.broadcast');
    expect(permissionsFor('/admin/releases')).toContain('app.release.manage');
  });
});
