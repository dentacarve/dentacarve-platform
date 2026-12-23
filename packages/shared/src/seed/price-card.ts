/**
 * Sample USD price card from reports/Dental design business case.md
 * ("A price card at 1x, 1.45x and 2x"). Amounts in cents. `null` = tier not
 * offered by default for that case type.
 */
export const USD_PRICE_CARD: Record<
  string,
  { STANDARD: number; EXPRESS: number; RUSH: number | null }
> = {
  CROWN: { STANDARD: 1100, EXPRESS: 1600, RUSH: 2200 },
  INLAY_ONLAY: { STANDARD: 1100, EXPRESS: 1600, RUSH: 2200 },
  VENEER: { STANDARD: 1100, EXPRESS: 1600, RUSH: 2200 },
  BRIDGE_UNIT: { STANDARD: 1000, EXPRESS: 1400, RUSH: 2000 },
  IMPLANT_CROWN: { STANDARD: 2200, EXPRESS: 3200, RUSH: 4500 },
  CUSTOM_ABUTMENT: { STANDARD: 2800, EXPRESS: 4000, RUSH: 6000 },
  NIGHT_GUARD: { STANDARD: 2200, EXPRESS: 3000, RUSH: 4000 },
  SMILE_DESIGN: { STANDARD: 5000, EXPRESS: 7500, RUSH: 10000 },
  SURGICAL_GUIDE: { STANDARD: 11000, EXPRESS: 15000, RUSH: 22000 },
  DENTURE_ARCH: { STANDARD: 9500, EXPRESS: 14000, RUSH: null },
  ALIGNER_CASE: { STANDARD: 12000, EXPRESS: 18000, RUSH: null },
};

export const USD_PRICE_BOOK_CODE = 'USD-DEFAULT';

/**
 * PLACEHOLDER INR price book so Indian organisations (billing currency INR)
 * can be quoted locally. Derived from the USD card at ~85 INR/USD rounded to
 * the nearest 10 rupees (amounts in paise). Founder must confirm real INR
 * prices before launch (BRD §22) — explicit per-currency books, no live FX.
 */
export const INR_PRICE_BOOK_CODE = 'INR-DEFAULT';
export const INR_PER_USD_PLACEHOLDER = 85;
export const INR_PRICE_CARD: Record<
  string,
  { STANDARD: number; EXPRESS: number; RUSH: number | null }
> = Object.fromEntries(
  Object.entries(USD_PRICE_CARD).map(([code, card]) => {
    const conv = (cents: number | null) =>
      cents === null ? null : Math.round((cents * INR_PER_USD_PLACEHOLDER) / 1000) * 1000;
    return [
      code,
      { STANDARD: conv(card.STANDARD)!, EXPRESS: conv(card.EXPRESS)!, RUSH: conv(card.RUSH) },
    ];
  }),
);
