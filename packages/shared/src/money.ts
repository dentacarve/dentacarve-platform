/**
 * Money: integer minor units + ISO 4217 currency. Never floats.
 * Percentages are basis points (1 bp = 0.01%). Rounding is defined once here:
 * ROUND HALF UP (away from zero) on the minor unit.
 */
import { z } from 'zod';

/** Minor-unit exponent per currency. Unlisted currencies default to 2. */
const MINOR_DIGITS: Record<string, number> = {
  BHD: 3,
  CLP: 0,
  IQD: 3,
  ISK: 0,
  JOD: 3,
  JPY: 0,
  KRW: 0,
  KWD: 3,
  LYD: 3,
  OMR: 3,
  TND: 3,
  UGX: 0,
  VND: 0,
  XAF: 0,
  XOF: 0,
};

export const CurrencyCodeSchema = z
  .string()
  .regex(/^[A-Z]{3}$/, 'Currency must be a 3-letter ISO 4217 code (upper case)');
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>;

export const MinorAmountSchema = z
  .number()
  .int('Money must be an integer number of minor units')
  .safe();

export const MoneySchema = z.object({
  amountMinor: MinorAmountSchema,
  currency: CurrencyCodeSchema,
});
export type Money = z.infer<typeof MoneySchema>;

export function minorDigits(currency: string): number {
  return MINOR_DIGITS[currency.toUpperCase()] ?? 2;
}

function assertInt(n: number, what: string): void {
  if (!Number.isSafeInteger(n)) throw new RangeError(`${what} must be a safe integer, got ${n}`);
}

export function money(amountMinor: number, currency: string): Money {
  assertInt(amountMinor, 'amountMinor');
  return { amountMinor, currency: CurrencyCodeSchema.parse(currency) };
}

export function zero(currency: string): Money {
  return money(0, currency);
}

function assertSameCurrency(a: Money, b: Money): void {
  if (a.currency !== b.currency)
    throw new Error(`Currency mismatch: ${a.currency} vs ${b.currency}`);
}

export function add(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amountMinor + b.amountMinor, a.currency);
}

export function subtract(a: Money, b: Money): Money {
  assertSameCurrency(a, b);
  return money(a.amountMinor - b.amountMinor, a.currency);
}

export function sum(items: Money[], currency: string): Money {
  return items.reduce((acc, m) => add(acc, m), zero(currency));
}

/** Integer division rounding half away from zero. */
export function divRoundHalfUp(numerator: number, denominator: number): number {
  assertInt(numerator, 'numerator');
  assertInt(denominator, 'denominator');
  if (denominator === 0) throw new RangeError('Division by zero');
  const sign = Math.sign(numerator) * Math.sign(denominator);
  const n = Math.abs(numerator);
  const d = Math.abs(denominator);
  const q = Math.floor(n / d);
  const r = n - q * d;
  return sign * (r * 2 >= d ? q + 1 : q);
}

/** Multiply by an integer quantity. */
export function multiply(m: Money, quantity: number): Money {
  assertInt(quantity, 'quantity');
  return money(m.amountMinor * quantity, m.currency);
}

/** Apply basis points (e.g. 1500 = 15%). Returns the rounded portion, not the remainder. */
export function percentOf(m: Money, bps: number): Money {
  assertInt(bps, 'bps');
  return money(divRoundHalfUp(m.amountMinor * bps, 10_000), m.currency);
}

/** Multiply by a fraction numerator/denominator with half-up rounding (e.g. 250/100 credits). */
export function multiplyFraction(m: Money, numerator: number, denominator: number): Money {
  return money(divRoundHalfUp(m.amountMinor * numerator, denominator), m.currency);
}

/**
 * Split an amount into parts proportional to integer weights; leftover minor
 * units go to the largest remainders so the parts always sum to the total.
 */
export function allocate(m: Money, weights: number[]): Money[] {
  if (weights.length === 0) throw new RangeError('allocate needs at least one weight');
  weights.forEach((w) => assertInt(w, 'weight'));
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) throw new RangeError('weights must sum to > 0');
  const raw = weights.map((w) => Math.floor((m.amountMinor * w) / total));
  let rest = m.amountMinor - raw.reduce((a, b) => a + b, 0);
  const order = weights
    .map((w, i) => ({ i, rem: (m.amountMinor * w) % total }))
    .sort((a, b) => b.rem - a.rem);
  for (let k = 0; rest > 0; k = (k + 1) % order.length, rest--) raw[order[k]!.i]! += 1;
  return raw.map((a) => money(a, m.currency));
}

export function compare(a: Money, b: Money): -1 | 0 | 1 {
  assertSameCurrency(a, b);
  return a.amountMinor < b.amountMinor ? -1 : a.amountMinor > b.amountMinor ? 1 : 0;
}

export function isZero(m: Money): boolean {
  return m.amountMinor === 0;
}

/** Exact decimal string in major units, e.g. 1250 USD -> "12.50", 5 JPY -> "5". */
export function toDecimalString(m: Money): string {
  const digits = minorDigits(m.currency);
  const neg = m.amountMinor < 0;
  const abs = Math.abs(m.amountMinor)
    .toString()
    .padStart(digits + 1, '0');
  const whole = digits === 0 ? abs : abs.slice(0, -digits);
  const frac = digits === 0 ? '' : `.${abs.slice(-digits)}`;
  return `${neg ? '-' : ''}${whole}${frac}`;
}

/**
 * Parse a major-unit decimal string ("12.5", "1,234.50") into minor units
 * without floating point. Rejects more fraction digits than the currency allows.
 */
export function parseMajor(input: string, currency: string): Money {
  const digits = minorDigits(currency);
  const s = input.trim().replace(/,/g, '');
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(s);
  if (!m) throw new Error(`Not a decimal amount: "${input}"`);
  const [, sign, whole, frac = ''] = m;
  if (frac.length > digits) throw new Error(`${currency} allows at most ${digits} decimal places`);
  const minor = Number(`${whole}${frac.padEnd(digits, '0')}`);
  assertInt(minor, 'amount');
  return money(sign ? -minor : minor, currency);
}

/**
 * Locale-aware display string. The integer->decimal conversion is exact
 * (string based); Intl only does grouping and the currency symbol.
 */
export function formatMoney(m: Money, locale = 'en-US', opts: { compact?: boolean } = {}): string {
  const digits = minorDigits(m.currency);
  const decimal = toDecimalString(m);
  const showFraction = !opts.compact || m.amountMinor % 10 ** digits !== 0;
  // Rupees always use Indian lakh/crore grouping (₹2,00,000), whatever the English locale.
  const loc = m.currency === 'INR' && locale.startsWith('en') ? 'en-IN' : locale;
  const fmt = new Intl.NumberFormat(loc, {
    style: 'currency',
    currency: m.currency,
    minimumFractionDigits: showFraction ? digits : 0,
    maximumFractionDigits: digits,
  });
  // Number(decimal) is exact for any realistic money amount (< 2^53 minor units).
  return fmt.format(Number(decimal));
}
