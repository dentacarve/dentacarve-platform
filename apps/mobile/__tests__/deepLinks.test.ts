import { parseDeepLink } from '../src/lib/deepLinks';

const HOSTS = ['dentacarve.example'];

describe('parseDeepLink', () => {
  it('maps app-scheme case links (short and web-style)', () => {
    expect(parseDeepLink('dentacarve://case/ck123')).toEqual({
      screen: 'CaseDetail',
      params: { caseId: 'ck123' },
    });
    expect(parseDeepLink('dentacarve://app/cases/ck123')).toEqual({
      screen: 'CaseDetail',
      params: { caseId: 'ck123' },
    });
    expect(parseDeepLink('dentacarve:///cases/ck123')).toEqual({
      screen: 'CaseDetail',
      params: { caseId: 'ck123' },
    });
    expect(parseDeepLink('dentacarve://app/cases/ck123/review')).toEqual({
      screen: 'Preview',
      params: { caseId: 'ck123' },
    });
    expect(parseDeepLink('dentacarve://app/cases/ck123/pay')).toEqual({
      screen: 'Payment',
      params: { caseId: 'ck123' },
    });
  });

  it('maps list and account screens', () => {
    expect(parseDeepLink('dentacarve://app')).toEqual({
      screen: 'Main',
      params: { screen: 'Cases' },
    });
    expect(parseDeepLink('dentacarve://cases')).toEqual({
      screen: 'Main',
      params: { screen: 'Cases' },
    });
    expect(parseDeepLink('dentacarve://app/alerts')).toEqual({
      screen: 'Main',
      params: { screen: 'Alerts' },
    });
    expect(parseDeepLink('dentacarve://app/account')).toEqual({
      screen: 'Main',
      params: { screen: 'Account' },
    });
    expect(parseDeepLink('dentacarve://app/billing')).toEqual({ screen: 'Plan' });
    expect(parseDeepLink('dentacarve://app/billing/statements')).toEqual({ screen: 'Statements' });
    expect(parseDeepLink('dentacarve://app/new')).toEqual({ screen: 'NewOrder' });
    expect(parseDeepLink('dentacarve://app/payments/pay_1')).toEqual({
      screen: 'PaymentStatus',
      params: { paymentId: 'pay_1' },
    });
  });

  it('handles the scanner OAuth return with a query string', () => {
    expect(parseDeepLink('dentacarve://scanners?scanner=connected')).toEqual({
      screen: 'ConnectedScanners',
    });
    expect(parseDeepLink('dentacarve://app/scanners')).toEqual({ screen: 'ConnectedScanners' });
  });

  it('accepts https links only for allowed web hosts', () => {
    expect(parseDeepLink('https://dentacarve.example/app/cases/abc', HOSTS)).toEqual({
      screen: 'CaseDetail',
      params: { caseId: 'abc' },
    });
    expect(parseDeepLink('https://DentaCarve.example/app/alerts', HOSTS)).toEqual({
      screen: 'Main',
      params: { screen: 'Alerts' },
    });
    expect(parseDeepLink('https://evil.example/app/cases/abc', HOSTS)).toBeNull();
    expect(parseDeepLink('http://dentacarve.example/app/cases/abc', HOSTS)).toBeNull();
    expect(parseDeepLink('https://dentacarve.example/app/cases/abc')).toBeNull();
  });

  it('rejects unknown, malformed and unsafe links', () => {
    expect(parseDeepLink('not a url')).toBeNull();
    expect(parseDeepLink('otherapp://case/1')).toBeNull();
    expect(parseDeepLink('dentacarve://unknown/1')).toBeNull();
    expect(parseDeepLink('dentacarve://case/..%2F..%2Fetc')).toBeNull();
    expect(parseDeepLink('dentacarve://payments')).toBeNull();
  });
});
