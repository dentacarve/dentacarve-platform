/**
 * Payment state logic now lives in @dd/shared (`customer/payments`), shared with
 * the web portal. Re-exported here so screens keep importing from one place.
 * Unit tested in __tests__/paymentState.test.ts.
 */
import { t } from '../i18n/core';

export {
  paymentPhase,
  isTerminalPhase,
  nextPollDelay,
  providerPath,
  payOptions,
  filesUnlocked,
  resolveCheckoutExit,
  normalizeUtr,
  PROOF_TYPES,
  PROOF_MAX_BYTES,
  proofContentType,
  formatCredits,
  planChangeKind,
  stripeReturn,
} from '@dd/shared';
/** Display strings: locale-aware (English output identical to @dd/shared). */
export { coverageLabel, providerLabel } from '../i18n/localized';

/** Same rule as @dd/shared validateUtr (and the API schema), message in the active language. */
export function validateUtr(raw: string): string | null {
  const v = raw.trim();
  if (!v) return t('payments.utr.empty');
  if (v.length < 6) return t('payments.utr.tooShort');
  if (v.length > 64) return t('payments.utr.tooLong');
  if (!/^[A-Za-z0-9\-/ ]+$/.test(v)) return t('payments.utr.chars');
  return null;
}
export type {
  PaymentPhase,
  ProviderPath,
  PayMethodKey,
  PayOptionsInput,
  PayOptions,
  CheckoutOutcome,
  CheckoutResolution,
  ProofContentType,
  CoverageStatus,
  CoverageInput,
} from '@dd/shared';
