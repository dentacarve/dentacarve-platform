import { minorDigits } from './money';

/**
 * Rough units of each currency per US dollar. Used only to apply a role's refund limit
 * (kept in US cents) to payments in other currencies; never to price or charge anything.
 */
const APPROX_PER_USD: Record<string, number> = {
  USD: 1,
  INR: 85,
  AED: 3.67,
  SAR: 3.75,
  QAR: 3.64,
  KWD: 0.31,
  BHD: 0.38,
  OMR: 0.38,
  EUR: 0.9,
  GBP: 0.8,
  CAD: 1.4,
  AUD: 1.5,
  SGD: 1.3,
  RUB: 85,
};

/**
 * A role's refund limit in the payment's own minor units. A `refundMinor_INR` style entry
 * sets a currency exactly. A currency we cannot convert gives 0: a super admin decides.
 */
export function refundLimitFor(
  limits: Record<string, number> | null | undefined,
  currency: string,
): number | null {
  const cur = currency.toUpperCase();
  const exact = limits?.[`refundMinor_${cur}`];
  if (typeof exact === 'number') return exact;
  const usdMinor = limits?.refundMinor;
  if (typeof usdMinor !== 'number') return null;
  return Math.round((usdMinor / 100) * (APPROX_PER_USD[cur] ?? 0) * 10 ** minorDigits(cur));
}
