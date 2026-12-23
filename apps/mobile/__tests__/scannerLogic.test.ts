import {
  canCreateOrder,
  connectionStatusView,
  connectorAction,
  fileScoreLabel,
  importStatusView,
  parseTeethInput,
  scanQualityRefetchInterval,
  verdictView,
} from '../src/lib/scannerLogic';
import { setLocale } from '../src/i18n/core';

describe('scan pre-check view', () => {
  it('maps verdicts to badge tone + label', () => {
    expect(verdictView('OK')).toEqual({ label: 'Looks good', tone: 'success' });
    expect(verdictView('WARN').tone).toBe('warning');
    expect(verdictView('BLOCK').tone).toBe('danger');
    expect(verdictView(null)).toEqual({ label: 'Not checked', tone: 'neutral' });
    expect(verdictView(null, true).label).toBe('Checking');
    // a finished verdict wins over "pending" for other files
    expect(verdictView('WARN', true).tone).toBe('warning');
  });

  it('labels file scores', () => {
    expect(fileScoreLabel({ status: 'DONE', score: 87 })).toBe('87/100');
    expect(fileScoreLabel({ status: 'RUNNING', score: null })).toBe('Checking…');
    expect(fileScoreLabel({ status: 'FAILED', score: null })).toBe('Check failed');
    expect(fileScoreLabel({ status: 'SKIPPED', score: null })).toBe('Skipped');
  });

  it('polls every 3 s only while pending', () => {
    expect(scanQualityRefetchInterval({ pending: true })).toBe(3000);
    expect(scanQualityRefetchInterval({ pending: false })).toBe(false);
    expect(scanQualityRefetchInterval(undefined)).toBe(false);
  });
});

describe('parseTeethInput', () => {
  it('parses comma/space separated FDI numbers, sorted and unique', () => {
    expect(parseTeethInput('21, 11 11;16')).toEqual({ teeth: [11, 16, 21], error: null });
  });
  it('rejects invalid numbers and empty input', () => {
    expect(parseTeethInput('').error).toMatch(/at least one/);
    expect(parseTeethInput('19').error).toMatch(/FDI/);
    expect(parseTeethInput('51').error).toMatch(/FDI/);
    expect(parseTeethInput('1a').error).toMatch(/FDI/);
  });
});

describe('connectors and imports', () => {
  const base = { code: 'MEDIT' as const, availability: 'AVAILABLE' as const, enabled: true };
  it('decides the connector row action', () => {
    expect(connectorAction(base, [])).toBe('connect');
    expect(connectorAction(base, [{ connector: 'MEDIT', status: 'ACTIVE' }])).toBe('connected');
    expect(connectorAction(base, [{ connector: 'MEDIT', status: 'DISCONNECTED' }])).toBe('connect');
    expect(connectorAction({ ...base, availability: 'PARTNER_REQUIRED' }, [])).toBe('coming-soon');
    expect(connectorAction({ ...base, enabled: false }, [])).toBe('coming-soon');
  });
  it('maps statuses', () => {
    expect(connectionStatusView('ACTIVE').tone).toBe('success');
    expect(connectionStatusView('NEEDS_REAUTH').tone).toBe('warning');
    expect(importStatusView('IMPORTED').tone).toBe('success');
    expect(importStatusView('FAILED').tone).toBe('danger');
    expect(canCreateOrder('NEW')).toBe(true);
    expect(canCreateOrder('FAILED')).toBe(true);
    expect(canCreateOrder('IMPORTED')).toBe(false);
    expect(canCreateOrder('IGNORED')).toBe(false);
  });
});

describe('localised labels', () => {
  it('follows the active language and falls back to English', () => {
    try {
      setLocale('fr');
      expect(verdictView('OK').label).toBe('Conforme');
      expect(parseTeethInput('99').error).toContain('99');
      setLocale('ru');
      expect(connectionStatusView('ACTIVE').label).toBe('Подключено');
    } finally {
      setLocale('en');
    }
    expect(verdictView('OK').label).toBe('Looks good');
  });
});
