import { describe, expect, it } from 'vitest';
import {
  add,
  allocate,
  divRoundHalfUp,
  formatMoney,
  money,
  MoneySchema,
  multiplyFraction,
  parseMajor,
  percentOf,
  subtract,
  sum,
  toDecimalString,
} from '../src';

describe('money', () => {
  it('rejects floats', () => {
    expect(() => money(10.5, 'USD')).toThrow();
    expect(MoneySchema.safeParse({ amountMinor: 1.2, currency: 'USD' }).success).toBe(false);
    expect(MoneySchema.safeParse({ amountMinor: 120, currency: 'usd' }).success).toBe(false);
  });

  it('adds / subtracts same currency only', () => {
    expect(add(money(1100, 'USD'), money(450, 'USD'))).toEqual(money(1550, 'USD'));
    expect(subtract(money(1100, 'USD'), money(1500, 'USD')).amountMinor).toBe(-400);
    expect(() => add(money(1, 'USD'), money(1, 'INR'))).toThrow(/Currency mismatch/);
    expect(sum([money(1, 'USD'), money(2, 'USD')], 'USD').amountMinor).toBe(3);
  });

  it('rounds half away from zero', () => {
    expect(divRoundHalfUp(5, 2)).toBe(3);
    expect(divRoundHalfUp(-5, 2)).toBe(-3);
    expect(divRoundHalfUp(4, 3)).toBe(1);
    expect(percentOf(money(1999, 'USD'), 1500).amountMinor).toBe(300); // 299.85 -> 300
    expect(percentOf(money(1000, 'USD'), -1250).amountMinor).toBe(-125);
    expect(multiplyFraction(money(1000, 'USD'), 250, 100).amountMinor).toBe(2500);
  });

  it('allocates without losing a cent', () => {
    const parts = allocate(money(1000, 'USD'), [1, 1, 1]);
    expect(parts.map((p) => p.amountMinor)).toEqual([334, 333, 333]);
    expect(parts.reduce((a, p) => a + p.amountMinor, 0)).toBe(1000);
  });

  it('converts to / from decimal strings exactly', () => {
    expect(toDecimalString(money(1250, 'USD'))).toBe('12.50');
    expect(toDecimalString(money(-5, 'USD'))).toBe('-0.05');
    expect(toDecimalString(money(500, 'JPY'))).toBe('500');
    expect(toDecimalString(money(1234, 'KWD'))).toBe('1.234');
    expect(parseMajor('12.5', 'USD').amountMinor).toBe(1250);
    expect(parseMajor('1,234.05', 'INR').amountMinor).toBe(123405);
    expect(parseMajor('0.1', 'USD').amountMinor + parseMajor('0.2', 'USD').amountMinor).toBe(30);
    expect(() => parseMajor('1.234', 'USD')).toThrow();
    expect(() => parseMajor('abc', 'USD')).toThrow();
  });

  it('formats for display', () => {
    expect(formatMoney(money(1100, 'USD'), 'en-US')).toBe('$11.00');
    expect(formatMoney(money(1100, 'USD'), 'en-US', { compact: true })).toBe('$11');
    expect(formatMoney(money(195000, 'USD'), 'en-US')).toBe('$1,950.00');
    expect(formatMoney(money(12345600, 'INR'), 'en-IN')).toBe('₹1,23,456.00');
  });
});
