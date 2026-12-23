import type { DataExportDto } from '@dd/shared';
import {
  blockerText,
  consentPayload,
  daysUntil,
  DEFAULT_GRACE_DAYS,
  deletionReasonText,
  exportView,
  marketingOptIn,
  normalizeDeletion,
} from '../src/lib/privacyLogic';
import { CONSENT_VERSIONS, legal, siteUrl } from '../src/config/legal';

const req = (status: 'REQUESTED' | 'CANCELLED' | 'COMPLETED' | 'BLOCKED') => ({
  id: 'd1',
  status,
  reason: 'COST',
  requestedAt: '2026-12-01T00:00:00Z',
  scheduledFor: '2026-12-31T00:00:00Z',
  cancelledAt: null,
  completedAt: null,
  error: null,
});

describe('normalizeDeletion', () => {
  it('treats no request as NONE and keeps the server grace period', () => {
    expect(normalizeDeletion({ request: null, graceDays: 14, blockers: [] })).toEqual({
      state: 'NONE',
      requestedAt: null,
      scheduledFor: null,
      graceDays: 14,
      reason: null,
      blockers: [],
    });
    expect(normalizeDeletion(null).graceDays).toBe(DEFAULT_GRACE_DAYS);
  });

  it('maps API statuses', () => {
    expect(
      normalizeDeletion({ request: req('REQUESTED'), graceDays: 30, blockers: [] }),
    ).toMatchObject({
      state: 'PENDING',
      scheduledFor: '2026-12-31T00:00:00Z',
      reason: 'COST',
    });
    expect(
      normalizeDeletion({ request: req('CANCELLED'), graceDays: 30, blockers: [] }).state,
    ).toBe('CANCELLED');
    expect(
      normalizeDeletion({ request: req('COMPLETED'), graceDays: 30, blockers: [] }).state,
    ).toBe('COMPLETED');
    expect(normalizeDeletion({ request: req('BLOCKED'), graceDays: 30, blockers: [] }).state).toBe(
      'BLOCKED',
    );
  });

  it('carries last-owner blockers', () => {
    const blockers = [
      { organizationId: 'o1', organizationName: 'Smile Studio', activeCases: 3, otherMembers: 1 },
    ];
    expect(normalizeDeletion({ request: null, graceDays: 30, blockers }).blockers).toEqual(
      blockers,
    );
    expect(blockerText(blockers)).toBe('Smile Studio (3 open cases)');
    expect(blockerText([{ ...blockers[0]!, activeCases: 0 }])).toBe('Smile Studio');
  });
});

describe('daysUntil', () => {
  const now = Date.parse('2026-12-12T00:00:00Z');
  it('rounds up partial days and floors at zero', () => {
    expect(daysUntil('2026-12-13T01:00:00Z', now)).toBe(2);
    expect(daysUntil('2026-12-01T00:00:00Z', now)).toBe(0);
    expect(daysUntil(null, now)).toBeNull();
    expect(daysUntil('not a date', now)).toBeNull();
  });
});

describe('deletionReasonText', () => {
  it('combines code and note, trims, and omits when empty', () => {
    expect(deletionReasonText(null, '  ')).toBeUndefined();
    expect(deletionReasonText('COST', '')).toBe('COST');
    expect(deletionReasonText('OTHER', ' moving abroad ')).toBe('OTHER: moving abroad');
    expect(deletionReasonText(null, 'just because')).toBe('just because');
    expect(deletionReasonText('OTHER', 'x'.repeat(900))!.length).toBe('OTHER: '.length + 500);
  });
});

describe('exportView', () => {
  const base: DataExportDto = {
    id: 'e1',
    status: 'QUEUED',
    createdAt: 'x',
    completedAt: null,
    expiresAt: null,
    sizeBytes: null,
    downloadUrl: null,
    error: null,
  };
  const now = Date.parse('2026-12-12T00:00:00Z');
  it('maps the async export lifecycle', () => {
    expect(exportView(null)).toEqual({ kind: 'none' });
    expect(exportView(base)).toEqual({ kind: 'pending' });
    expect(
      exportView(
        {
          ...base,
          status: 'READY',
          downloadUrl: 'https://x/e.zip',
          expiresAt: '2026-12-13T00:00:00Z',
        },
        now,
      ),
    ).toEqual({
      kind: 'ready',
      url: 'https://x/e.zip',
      expiresAt: '2026-12-13T00:00:00Z',
    });
    expect(
      exportView(
        {
          ...base,
          status: 'READY',
          downloadUrl: 'https://x/e.zip',
          expiresAt: '2026-12-11T00:00:00Z',
        },
        now,
      ),
    ).toEqual({ kind: 'none' });
    expect(exportView({ ...base, status: 'FAILED', error: 'boom' })).toEqual({
      kind: 'failed',
      message: 'boom',
    });
    expect(exportView({ ...base, status: 'EXPIRED' })).toEqual({ kind: 'none' });
  });
});

describe('consent', () => {
  it('records terms + privacy with the required versions; marketing is opt-in', () => {
    expect(consentPayload(false)).toEqual({
      consents: [
        { kind: 'TERMS', version: CONSENT_VERSIONS.terms, granted: true },
        { kind: 'PRIVACY', version: CONSENT_VERSIONS.privacy, granted: true },
        { kind: 'MARKETING', granted: false },
      ],
      source: 'signup',
    });
    expect(
      consentPayload(true, { terms: 't2', privacy: 'p2' }, 'settings').consents,
    ).toContainEqual({ kind: 'TERMS', version: 't2', granted: true });
  });
  it('reads the marketing opt-in', () => {
    const base = { required: { terms: 't', privacy: 'p' }, needsAcceptance: false };
    expect(marketingOptIn({ ...base, current: [] })).toBe(false);
    expect(
      marketingOptIn({
        ...base,
        current: [{ kind: 'MARKETING', version: null, granted: true, at: 'x' }],
      }),
    ).toBe(true);
  });
});

describe('legal urls', () => {
  it('builds https links from the configured domain', () => {
    expect(siteUrl('/privacy', 'example.com')).toBe('https://example.com/privacy');
    expect(siteUrl('terms', 'https://example.com/')).toBe('https://example.com/terms');
    expect(siteUrl('/', 'example.com')).toBe('https://example.com');
    expect(legal.privacyUrl).toMatch(/^https:\/\/[^/]+\/privacy$/);
    expect(legal.termsUrl).toMatch(/^https:\/\/[^/]+\/terms$/);
  });
});
