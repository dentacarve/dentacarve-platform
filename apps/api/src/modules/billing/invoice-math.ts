/** Pure invoice helpers (no Nest imports: also used by the seed and unit tests). */

/** Indian FY (April-March) in IST, e.g. 2026-27. */
export function financialYear(d: Date): string {
  const ist = new Date(d.getTime() + 330 * 60_000);
  const y = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

export interface TaxSplit {
  subtotalMinor: number;
  taxMinor: number;
  breakdown: { name: string; rateBps: number; amountMinor: number }[];
  isExport: boolean;
}

/** GST split of a tax-inclusive total. Pure: exported for tests. */
export function splitTax(
  totalMinor: number,
  currency: string,
  buyer: { countryCode: string; stateCode?: string | null },
  seller: { stateCode?: string; gstRateBps: number },
): TaxSplit {
  if (buyer.countryCode !== 'IN' || currency !== 'INR' || seller.gstRateBps === 0)
    return {
      subtotalMinor: totalMinor,
      taxMinor: 0,
      breakdown: [],
      isExport: buyer.countryCode !== 'IN',
    };
  const subtotal = Math.round((totalMinor * 10_000) / (10_000 + seller.gstRateBps));
  const tax = totalMinor - subtotal;
  if (seller.stateCode && buyer.stateCode && seller.stateCode === buyer.stateCode) {
    const half = Math.floor(tax / 2);
    return {
      subtotalMinor: subtotal,
      taxMinor: tax,
      isExport: false,
      breakdown: [
        { name: 'CGST', rateBps: seller.gstRateBps / 2, amountMinor: tax - half },
        { name: 'SGST', rateBps: seller.gstRateBps / 2, amountMinor: half },
      ],
    };
  }
  return {
    subtotalMinor: subtotal,
    taxMinor: tax,
    isExport: false,
    breakdown: [{ name: 'IGST', rateBps: seller.gstRateBps, amountMinor: tax }],
  };
}
