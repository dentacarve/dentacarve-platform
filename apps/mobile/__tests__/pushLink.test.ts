import { normalisePushLink, pushLinkAction } from '../src/lib/pushLink';

describe('push broadcast links', () => {
  it('maps app paths onto the app scheme', () => {
    expect(normalisePushLink('/app/billing')).toBe('dentacarve://app/billing');
    expect(normalisePushLink('dentacarve://app/new')).toBe('dentacarve://app/new');
    expect(normalisePushLink('https://dentacarve.com/pricing')).toBe(
      'https://dentacarve.com/pricing',
    );
  });

  it('rejects anything else', () => {
    expect(normalisePushLink('javascript:alert(1)')).toBeNull();
    expect(normalisePushLink('http://example.com')).toBeNull();
    expect(normalisePushLink('/app/has space')).toBeNull();
    expect(normalisePushLink(undefined)).toBeNull();
  });

  it('opens a screen for app links, the browser for other https pages', () => {
    expect(pushLinkAction('/app/cases/abc123')).toEqual({
      type: 'screen',
      target: { screen: 'CaseDetail', params: { caseId: 'abc123' } },
    });
    expect(pushLinkAction('https://example.com/blog')).toEqual({
      type: 'browser',
      url: 'https://example.com/blog',
    });
    expect(
      pushLinkAction('https://dentacarve.com/app/cases/abc123', ['dentacarve.com']),
    ).toMatchObject({ type: 'screen' });
    expect(pushLinkAction('')).toBeNull();
  });
});
