import { describe, expect, it } from 'vitest';
import { e164ToMsg91, maskEmail, maskPhone, normalizeEmail, normalizePhone, toE164 } from '../src';

describe('phone normalisation (FR-003)', () => {
  it('resolves Indian variants to the same E.164 (the earlier app lib/phone.ts cases)', () => {
    const variants = [
      '+91 98765 43210',
      '09876543210',
      '9876543210',
      '+919876543210',
      '919876543210',
      '0091 98765-43210',
    ];
    for (const v of variants) {
      const r = normalizePhone(v, 'IN');
      expect(r.ok, v).toBe(true);
      if (r.ok) expect(r.e164).toBe('+919876543210');
    }
  });

  it('handles other countries', () => {
    expect(toE164('(415) 555-2671', 'US')).toBe('+14155552671');
    expect(toE164('07911 123456', 'GB')).toBe('+447911123456');
    expect(toE164('+61 412 345 678')).toBe('+61412345678');
  });

  it('rejects junk', () => {
    expect(normalizePhone('', 'IN')).toEqual({ ok: false, reason: 'EMPTY' });
    expect(normalizePhone('12345', 'IN').ok).toBe(false);
    expect(normalizePhone('hello', 'IN').ok).toBe(false);
    expect(() => toE164('123', 'US')).toThrow();
  });

  it('formats for MSG91 as digits with country code (never bare 10 digits)', () => {
    expect(e164ToMsg91('+919876543210')).toBe('919876543210');
    expect(() => e164ToMsg91('9876543210')).toThrow();
  });

  it('masks for logs', () => {
    expect(maskPhone('+919876543210')).toBe('+91•••••43210');
    expect(maskEmail('dr.shah@clinic.com')).toBe('d••••••@clinic.com');
  });
});

describe('email normalisation', () => {
  it('trims and lower-cases', () => {
    expect(normalizeEmail('  A@X.com ')).toBe('a@x.com');
    expect(normalizeEmail('Dr.Shah@Clinic.COM')).toBe('dr.shah@clinic.com');
  });
  it('rejects invalid', () => {
    expect(() => normalizeEmail('not-an-email')).toThrow();
  });
});
