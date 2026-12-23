import { describe, expect, it } from 'vitest';
import { refundLimitFor } from '../src/refund-limit';

describe('refundLimitFor', () => {
  it('converts the US-cent limit to the payment currency', () => {
    expect(refundLimitFor({ refundMinor: 10_000 }, 'USD')).toBe(10_000);
    expect(refundLimitFor({ refundMinor: 10_000 }, 'INR')).toBe(850_000); // Rs 8,500, not Rs 100
    expect(refundLimitFor({ refundMinor: 10_000 }, 'KWD')).toBe(31_000); // three decimals
  });
  it('prefers an exact limit, has none when unset, and blocks unknown currencies', () => {
    expect(refundLimitFor({ refundMinor: 10_000, refundMinor_INR: 500_000 }, 'INR')).toBe(500_000);
    expect(refundLimitFor(null, 'INR')).toBeNull();
    expect(refundLimitFor({ refundMinor: 10_000 }, 'XYZ')).toBe(0);
  });
});
