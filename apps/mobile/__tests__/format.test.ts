import {
  caseMatchesFilter,
  currencyForCountry,
  fileExtension,
  formatDurationShort,
  formatFileSize,
  formatSla,
  isAcceptedScan,
  otpDigits,
  teethLabel,
} from '../src/lib/format';

const NOW = new Date('2026-12-12T10:00:00Z');

describe('formatDurationShort', () => {
  it('formats minutes, hours and days', () => {
    expect(formatDurationShort(48)).toBe('0 h 48 m');
    expect(formatDurationShort(5 * 60 + 14)).toBe('5 h 14 m');
    expect(formatDurationShort(26 * 60)).toBe('1 d 2 h');
  });
});

describe('formatSla', () => {
  it('counts down while the clock runs', () => {
    const r = formatSla(new Date(NOW.getTime() + 48 * 60_000).toISOString(), 'IN_DESIGN', NOW);
    expect(r.minutesLeft).toBe(48);
    expect(r.label).toBe('Due in 0 h 48 m');
    expect(r.tone).toBe('warning');
  });
  it('flags overdue cases as danger', () => {
    const r = formatSla(new Date(NOW.getTime() - 10 * 60_000).toISOString(), 'IN_DESIGN', NOW);
    expect(r.tone).toBe('danger');
    expect(r.label).toMatch(/^Overdue/);
  });
  it('shows nothing without a due date and pauses on hold', () => {
    expect(formatSla(null, 'DRAFT', NOW).label).toBe('');
    expect(formatSla(new Date(NOW.getTime() + 3600_000).toISOString(), 'ON_HOLD', NOW).label).toBe(
      'Clock paused',
    );
  });
});

describe('teeth + files', () => {
  it('labels teeth in FDI order', () => {
    expect(teethLabel([21, 11])).toContain('11');
    expect(teethLabel([])).toBeTruthy();
  });
  it('accepts scanner exports only', () => {
    expect(fileExtension('Upper Prep.STL')).toBe('stl');
    expect(isAcceptedScan('bite.ply')).toBe(true);
    expect(isAcceptedScan('scan.zip')).toBe(true);
    expect(isAcceptedScan('photo.heic')).toBe(false);
    expect(isAcceptedScan('model.obj', ['stl'])).toBe(false);
  });
  it('formats sizes', () => {
    expect(formatFileSize(18_400_000)).toMatch(/MB$/);
    expect(formatFileSize(512)).toMatch(/B$/);
  });
});

describe('misc', () => {
  it('keeps only digits for OTP paste, max 6', () => {
    expect(otpDigits('Your code: 246-810 ').join('')).toBe('246810');
    expect(otpDigits('1234567890')).toHaveLength(6);
    expect(otpDigits('12')).toEqual(['1', '2', '', '', '', '']);
  });
  it('maps country to billing currency', () => {
    expect(currencyForCountry('IN')).toBe('INR');
    expect(currencyForCountry('GB')).toBe('GBP');
    expect(currencyForCountry('BR')).toBe('USD');
  });
  it('filters cases by bucket', () => {
    expect(caseMatchesFilter('AWAITING_PAYMENT', 'review')).toBe(true);
    expect(caseMatchesFilter('FILES_RELEASED', 'done')).toBe(true);
    expect(caseMatchesFilter('IN_DESIGN', 'done')).toBe(false);
    expect(caseMatchesFilter('IN_DESIGN', 'active')).toBe(true);
  });
});
