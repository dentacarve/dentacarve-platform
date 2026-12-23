/**
 * Design credits (crown-equivalent units). Weights are stored as integer
 * CENTI-credits so fractional weights (custom abutment = 2.5) stay exact:
 * 1 credit = 100 centi-credits.
 */
export const CENTI = 100;

export function creditsToCenti(credits: number): number {
  const c = Math.round(credits * CENTI);
  if (Math.abs(c / CENTI - credits) > 1e-9)
    throw new RangeError(`At most 2 decimal places: ${credits}`);
  return c;
}

export function centiToCredits(centi: number): number {
  return centi / CENTI;
}

/** Credits required for a case = weight x units (both integers -> exact). */
export function creditsRequiredCenti(weightCenti: number, units: number): number {
  if (!Number.isSafeInteger(weightCenti) || !Number.isSafeInteger(units))
    throw new RangeError('integers only');
  return weightCenti * units;
}

/** How much of a requirement a balance covers; remainder is charged as overage/per-case. */
export function coverFromBalance(
  balanceCenti: number,
  requiredCenti: number,
): { debitCenti: number; shortfallCenti: number } {
  const debitCenti = Math.max(0, Math.min(balanceCenti, requiredCenti));
  return { debitCenti, shortfallCenti: requiredCenti - debitCenti };
}
