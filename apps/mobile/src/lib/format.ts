/**
 * Pure display helpers (no React Native imports — unit-tested in __tests__).
 * Case/SLA/price/status/file helpers are shared with the web portal and live in
 * @dd/shared (`customer/*`); they are re-exported here so screens keep one
 * import. Only mobile-specific helpers (alert times, day grouping, OTP boxes)
 * are defined in this file.
 */
export {
  formatFileSize,
  statusTone,
  caseMatchesFilter,
  currencyForCountry,
  fileExtension,
  SCAN_EXTENSIONS,
  isAcceptedScan,
} from '@dd/shared';
export type { SlaDisplay } from '@dd/shared';
/**
 * Locale-aware versions (src/i18n/localized.ts): English output is exactly the
 * shared helpers'; other languages come from the dictionaries.
 */
export {
  formatDurationShort,
  formatSla,
  formatTurnaround,
  teethLabel,
  teethShort,
  formatPrice,
  formatPriceShort,
  formatMoneyL,
  statusLabel as customerStatusLabel,
  formatAlertTime,
  formatDate,
  formatDateTime,
  groupByDay,
  providerLabel,
  paySheetCopy,
  memberDiscountLabel,
  coverageLabel,
} from '../i18n/localized';

/** Mobile case list tabs (web also has "all"). */
export type CaseFilter = 'active' | 'review' | 'done';

/** OTP input: keep digits only, cap at `length`, return per-box digits. */
export function otpDigits(raw: string, length = 6): string[] {
  const clean = raw.replace(/\D/g, '').slice(0, length);
  return Array.from({ length }, (_, i) => clean[i] ?? '');
}
