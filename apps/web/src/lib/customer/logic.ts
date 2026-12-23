/**
 * Customer-portal business rules. The pure, cross-client logic (status labels /
 * tones / filters / next action, SLA countdown, teeth + price formatting, order
 * validation, file kinds, payment phases + pay options, checkout exit, UTR /
 * proof checks, credits coverage) now lives in `@dd/shared` (src/customer/*),
 * so web and the mobile app run the very same code. This module re-exports it
 * for the existing `@/lib/customer/logic` imports and keeps only web-only bits.
 */
import type { StatusTone } from '@dd/shared';

export {
  caseAction,
  caseMatchesFilter,
  contentTypeFor,
  coverageLabel,
  currencyForCountry,
  customerStatusLabel,
  fileExtension,
  filesUnlocked,
  formatCredits,
  formatDurationShort,
  formatFileSize,
  formatPrice,
  formatPriceShort,
  formatSla,
  formatTurnaround,
  isAcceptedScan,
  isTerminalPhase,
  kindForFile,
  nextPollDelay,
  normalizeUtr,
  OUTPUT_KINDS,
  payOptions,
  paymentPhase,
  planChangeKind,
  PROOF_MAX_BYTES,
  PROOF_TYPES,
  proofContentType,
  providerLabel,
  providerPath,
  resolveCheckoutExit,
  SCAN_EXTENSIONS,
  shortName,
  statusTone,
  stripeReturn,
  teethLabel,
  teethShort,
  validateTeeth,
  validateUtr,
} from '@dd/shared';
export type {
  CaseAction,
  CaseFilter,
  CheckoutOutcome,
  CheckoutResolution,
  CoverageStatus,
  PaymentPhase,
  PayMethodKey,
  ProofContentType,
  ProviderPath,
  SlaDisplay,
} from '@dd/shared';

export type Tone = StatusTone;

// ── Countries (login + onboarding pickers; India first = default) ───────

export interface Country {
  code: string;
  name: string;
  dial: string;
  flag: string;
}
export const COUNTRIES: Country[] = [
  { code: 'IN', name: 'India', dial: '+91', flag: '🇮🇳' },
  { code: 'GB', name: 'United Kingdom', dial: '+44', flag: '🇬🇧' },
  { code: 'US', name: 'United States', dial: '+1', flag: '🇺🇸' },
  { code: 'AE', name: 'United Arab Emirates', dial: '+971', flag: '🇦🇪' },
  { code: 'SA', name: 'Saudi Arabia', dial: '+966', flag: '🇸🇦' },
  { code: 'AU', name: 'Australia', dial: '+61', flag: '🇦🇺' },
  { code: 'CA', name: 'Canada', dial: '+1', flag: '🇨🇦' },
  { code: 'SG', name: 'Singapore', dial: '+65', flag: '🇸🇬' },
  { code: 'DE', name: 'Germany', dial: '+49', flag: '🇩🇪' },
  { code: 'FR', name: 'France', dial: '+33', flag: '🇫🇷' },
  { code: 'IE', name: 'Ireland', dial: '+353', flag: '🇮🇪' },
  { code: 'NL', name: 'Netherlands', dial: '+31', flag: '🇳🇱' },
  { code: 'NZ', name: 'New Zealand', dial: '+64', flag: '🇳🇿' },
  { code: 'ZA', name: 'South Africa', dial: '+27', flag: '🇿🇦' },
];
export const DEFAULT_COUNTRY: Country = COUNTRIES[0]!;
export const countryByCode = (code: string | null | undefined) =>
  COUNTRIES.find((c) => c.code === code) ?? DEFAULT_COUNTRY;
