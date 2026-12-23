import { minorDigits, parseMajor } from '@dd/shared';

/**
 * Typed amount → integer minor units, without floating point. Phone keypads in
 * some regions only have a comma, so "12,50" is read as 12.50, while "1,250"
 * and "2,00,000" are thousands. Anything unclear is refused, never guessed.
 */
export function parseAmount(text: string, currency: string): number {
  let s = text.trim();
  if (!s) throw new Error('Enter an amount');
  if (s.includes(',')) {
    if (/^\d+,\d{1,2}$/.test(s) && minorDigits(currency) > 0) s = s.replace(',', '.');
    else if (!/^\d{1,3}(,\d{2,3})*,\d{3}(\.\d+)?$/.test(s))
      throw new Error('Enter the amount like 1250.50');
  }
  if (!/^\d+(\.\d+)?$/.test(s.replace(/,/g, ''))) throw new Error('Enter the amount like 1250.50');
  return parseMajor(s, currency).amountMinor;
}

/** Decimal with two places (credits, percent) → hundredths. */
export const parseHundredths = (text: string): number => parseAmount(text, 'USD');

export function tryAmount(text: string, currency: string): { minor?: number; error?: string } {
  try {
    return { minor: parseAmount(text, currency) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
