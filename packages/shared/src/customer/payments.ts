/**
 * Payment state, pay options, checkout exit resolution, bank-transfer (UTR /
 * proof) checks and credit-coverage labels — shared by web and mobile.
 *
 * Borrowed from the earlier app:
 *  - CheckoutScreen.handleRazorpayPayment "settledByWebhook": EVERY exit from
 *    the checkout sheet first asks the server whether the money already landed;
 *    if it did, it was a success regardless of what the checkout said.
 *  - DqrCheckout polling: short interval while actively paying, slower while a
 *    human verifies; FAILED-but-money-received is never "try again".
 *  - UTR verification with the same rule the API uses.
 */

/** PaymentDto.status: CREATED | PENDING | VERIFYING | CAPTURED | FAILED | REFUNDED | ORPHANED … */
export type PaymentPhase = 'awaiting' | 'verifying' | 'paid' | 'failed' | 'refunded' | 'unknown';

export function paymentPhase(status: string | null | undefined): PaymentPhase {
  switch ((status ?? '').toUpperCase()) {
    case 'CREATED':
    case 'PENDING':
      return 'awaiting';
    // ORPHANED = captured at the provider but not matched yet; orphan recovery
    // settles it. Keep polling, never ask to pay again.
    case 'VERIFYING':
    case 'ORPHANED':
      return 'verifying';
    case 'CAPTURED':
    case 'PARTIALLY_REFUNDED':
      return 'paid';
    case 'FAILED':
    case 'CANCELLED':
    case 'EXPIRED':
      return 'failed';
    case 'REFUNDED':
      return 'refunded';
    default:
      return 'unknown';
  }
}

export function isTerminalPhase(p: PaymentPhase): boolean {
  return p === 'paid' || p === 'failed' || p === 'refunded';
}

/** Poll delay: online payments settle in seconds; bank transfers wait for finance. */
export function nextPollDelay(attempt: number, phase: PaymentPhase): number {
  if (phase === 'verifying') return Math.min(30_000, 10_000 + attempt * 5_000);
  const steps = [2_000, 3_000, 3_000, 5_000, 8_000];
  return steps[Math.min(attempt, steps.length - 1)] ?? 15_000;
}

/** Which client path a payment intent takes, by provider. */
export type ProviderPath = 'test' | 'razorpay' | 'stripe' | 'bank' | 'unsupported';

export function providerPath(provider: string | null | undefined): ProviderPath {
  switch ((provider ?? '').toUpperCase()) {
    case 'TEST':
      return 'test';
    case 'RAZORPAY':
      return 'razorpay';
    case 'STRIPE':
      return 'stripe';
    case 'BANK_TRANSFER':
      return 'bank';
    default:
      return 'unsupported';
  }
}

/** What the customer can pick on the payment sheet. */
export type PayMethodKey = 'online' | 'bank' | 'credits';

export interface PayOptionsInput {
  status: string;
  coveredByCredits: boolean | null | undefined;
  amountMinor: number | null | undefined;
}

export interface PayOptions {
  /** Approval already debited plan credits for the whole case: nothing to pay. */
  coveredByCredits: boolean;
  methods: PayMethodKey[];
  /** Case is waiting for finance to match a transfer. */
  verifying: boolean;
  /** Files are (or are about to be) unlocked. */
  paid: boolean;
}

const PAID_STATUSES = new Set(['PAID', 'FILES_RELEASED', 'COMPLETED', 'CLOSED']);

export function payOptions(c: PayOptionsInput): PayOptions {
  const paid = PAID_STATUSES.has(c.status);
  const covered = !!c.coveredByCredits || (c.amountMinor === 0 && c.status !== 'AWAITING_PAYMENT');
  const verifying = c.status === 'PAYMENT_VERIFICATION';
  const methods: PayMethodKey[] = [];
  if (covered) methods.push('credits');
  else if (c.status === 'AWAITING_PAYMENT' && (c.amountMinor ?? 0) > 0)
    methods.push('online', 'bank');
  return { coveredByCredits: covered, methods, verifying, paid };
}

/** Case statuses at which final files can be downloaded. */
export function filesUnlocked(caseStatus: string | null | undefined): boolean {
  return caseStatus === 'FILES_RELEASED' || caseStatus === 'COMPLETED' || caseStatus === 'CLOSED';
}

// ── Checkout exit resolution (the earlier app settledByWebhook) ────────────────────

export type CheckoutOutcome =
  | { kind: 'success'; payload: Record<string, string | undefined> }
  | { kind: 'dismissed' }
  | { kind: 'error'; description?: string; code?: number | string };

export type CheckoutResolution =
  /** Server already has the money: success, whatever the sheet said. */
  | { action: 'paid' }
  /** Send the handler fields to POST /payments/:id/confirm. */
  | { action: 'confirm'; providerPayload: Record<string, string> }
  /** The customer closed the sheet; no error to show. */
  | { action: 'cancelled' }
  /** Real failure; message is safe to show. */
  | { action: 'failed'; message: string }
  /** Money may have moved but we can't confirm yet: show status, never "pay again". */
  | { action: 'pending' };

const RZP_FIELDS = ['razorpay_payment_id', 'razorpay_order_id', 'razorpay_signature'] as const;

export function resolveCheckoutExit(
  outcome: CheckoutOutcome,
  serverStatus: string | null,
): CheckoutResolution {
  const phase = paymentPhase(serverStatus);
  if (phase === 'paid') return { action: 'paid' };
  if (phase === 'verifying') return { action: 'pending' };
  if (outcome.kind === 'success') {
    const p = outcome.payload;
    const complete = RZP_FIELDS.every((k) => typeof p[k] === 'string' && p[k]!.length > 0);
    if (!complete) return { action: 'pending' };
    const providerPayload: Record<string, string> = {};
    for (const [k, v] of Object.entries(p))
      if (typeof v === 'string' && k.startsWith('razorpay_')) providerPayload[k] = v;
    return { action: 'confirm', providerPayload };
  }
  if (outcome.kind === 'dismissed') return { action: 'cancelled' };
  const d = (outcome.description ?? '').trim();
  if (/cancel/i.test(d) || outcome.code === 2) return { action: 'cancelled' };
  return {
    action: 'failed',
    message: d
      ? `Payment failed: ${d}`
      : `Payment failed${outcome.code != null ? ` (code ${outcome.code})` : ''}. Try another method.`,
  };
}

// ── Stripe Checkout (Phase 4) ─────────────────────────────────────────

export function providerLabel(provider: string | null | undefined): string {
  switch ((provider ?? '').toUpperCase()) {
    case 'RAZORPAY':
      return 'Razorpay (UPI, cards, net banking)';
    case 'STRIPE':
      return 'Card (Stripe)';
    case 'BANK_TRANSFER':
      return 'Bank transfer';
    case 'TEST':
      return 'Test payment';
    default:
      return 'Online payment';
  }
}

/**
 * Stripe Checkout returns to successUrl / cancelUrl. Our URLs carry
 * `stripe=success|cancel` and `session_id={CHECKOUT_SESSION_ID}` (Stripe fills it in).
 * Returns what to do next — the server re-reads the session, the URL is never trusted.
 */
export function stripeReturn(
  url: string,
): { kind: 'success'; sessionId: string } | { kind: 'cancel' } | null {
  const q = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0]! : '';
  const params = new Map<string, string>();
  for (const part of q.split('&')) {
    const i = part.indexOf('=');
    if (i <= 0) continue;
    try {
      params.set(part.slice(0, i), decodeURIComponent(part.slice(i + 1)));
    } catch {
      /* ignore malformed */
    }
  }
  const s = params.get('stripe');
  if (s === 'cancel') return { kind: 'cancel' };
  const id = params.get('session_id');
  if (s === 'success' && id && /^cs_[A-Za-z0-9_]+$/.test(id))
    return { kind: 'success', sessionId: id };
  return null;
}

// ── Pay sheet copy (web pay page + mobile PaymentScreen) ───────────────

/** GET /v1/payments/route answer (structural, so this file stays schema-free). */
export interface PayRouteInput {
  provider: string;
  routedProvider: string;
  simulated: boolean;
  bankTransfer: boolean;
}

export interface PaySheetCopyInput {
  /** Router answer; null/undefined while loading or when it failed. */
  route: PayRouteInput | null | undefined;
  /** Selected method on the sheet. */
  method: 'online' | 'bank';
  /** Formatted amount, e.g. "₹12,500.00". */
  amount: string;
  coveredByCredits?: boolean;
  paid?: boolean;
  verifying?: boolean;
}

export interface PaySheetCopy {
  title: string;
  /** Show the TEST MODE chip (no money moves). */
  testMode: boolean;
  /** Line under the amount on the dark card. */
  note: string;
  /** The online option on the sheet; null = no separate online option (router sends everything to bank transfer). */
  online: { label: string; detail: string } | null;
  /** Offer the bank-transfer option. */
  bankTransfer: boolean;
  button: string;
  footnote: string;
}

const bareProvider = (code: string): string => {
  switch (code.toUpperCase()) {
    case 'STRIPE':
      return 'Stripe';
    case 'RAZORPAY':
      return 'Razorpay';
    case 'BANK_TRANSFER':
      return 'bank transfer';
    default:
      return 'the test provider';
  }
};

/**
 * Every string on the pay sheet for the provider + mode the router picked:
 * real Stripe (hosted card checkout), real Razorpay (UPI / cards / net banking),
 * TEST simulating Stripe or Razorpay (local, no keys), plain TEST
 * (PAYMENT_PROVIDER=test), bank transfer (chosen, or the router's production
 * fallback) and credit-covered cases. Web and mobile render the same words.
 */
export function paySheetCopy(i: PaySheetCopyInput): PaySheetCopy {
  const r = i.route ?? null;
  const provider = (r?.provider ?? '').toUpperCase();
  const routed = (r ? (r.simulated ? r.routedProvider : r.provider) : '').toUpperCase();
  const isTest = !!r && (r.simulated || provider === 'TEST');
  const onlyBank = !!r && !r.simulated && provider === 'BANK_TRANSFER';
  const bankTransfer = onlyBank || r?.bankTransfer !== false;

  if (i.coveredByCredits)
    return {
      title: 'Covered by credits',
      testMode: false,
      note: '',
      online: null,
      bankTransfer: false,
      button: 'View files',
      footnote: '',
    };
  if (i.paid || i.verifying)
    return {
      title: i.paid ? 'Paid' : 'Verifying your transfer',
      testMode: false,
      note: '',
      online: null,
      bankTransfer: false,
      button: 'Back to case',
      footnote: '',
    };

  let online: PaySheetCopy['online'];
  if (!r)
    online = { label: 'Pay online', detail: 'Card or UPI — files unlock as soon as it clears' };
  else if (onlyBank) online = null;
  else if (isTest)
    online =
      routed === 'TEST'
        ? {
            label: 'Test payment',
            detail: 'Local test provider: no money moves, files unlock straight away',
          }
        : {
            label: `${providerLabel(routed)} — test mode`,
            detail: `${bareProvider(routed)} is simulated locally: no money moves, files unlock straight away`,
          };
  else if (routed === 'STRIPE')
    online = {
      label: providerLabel('STRIPE'),
      detail: 'Visa, Mastercard, Amex and more on Stripe’s secure page — files unlock instantly',
    };
  else if (routed === 'RAZORPAY')
    online = {
      label: providerLabel('RAZORPAY'),
      detail: 'UPI apps, cards, net banking — files unlock instantly',
    };
  else online = { label: providerLabel(routed), detail: 'Files unlock as soon as it clears' };

  const method = online ? i.method : 'bank';
  if (method === 'bank')
    return {
      title: 'Pay by bank transfer',
      testMode: isTest,
      note: 'Taxes included. Files unlock after finance matches your transfer.',
      online,
      bankTransfer,
      button: 'Show bank details',
      footnote: 'You’ll enter the UTR after transferring.',
    };
  if (isTest) {
    const what = routed === 'TEST' ? 'Payments' : bareProvider(routed);
    return {
      title:
        routed === 'TEST' ? 'Test payment' : `Test payment (simulating ${bareProvider(routed)})`,
      testMode: true,
      note: `Test mode: ${what} ${routed === 'TEST' ? 'are' : 'is'} simulated — no money moves.`,
      online,
      bankTransfer,
      button: `Pay ${i.amount} (test)`,
      footnote: 'Confirmed straight away — no card or UPI needed.',
    };
  }
  if (routed === 'STRIPE')
    return {
      title: 'Pay by card',
      testMode: false,
      note: 'Taxes included. Invoice emailed after payment.',
      online,
      bankTransfer,
      button: `Pay ${i.amount} by card`,
      footnote: 'You’ll finish on Stripe’s secure checkout page, then come back here.',
    };
  if (routed === 'RAZORPAY')
    return {
      title: 'Pay with UPI, card or net banking',
      testMode: false,
      note: 'Taxes included. Invoice emailed after payment.',
      online,
      bankTransfer,
      button: `Pay ${i.amount}`,
      footnote: 'Razorpay’s checkout opens here. Files unlock the moment payment clears.',
    };
  return {
    title: 'Pay to unlock files',
    testMode: false,
    note: 'Taxes included. Invoice emailed after payment.',
    online,
    bankTransfer,
    button: `Pay ${i.amount}`,
    footnote: 'Files unlock the moment payment clears.',
  };
}

// ── Bank transfer ─────────────────────────────────────────────────────

/** Same rule as SubmitBankTransferRequestSchema.reference. */
export function validateUtr(raw: string): string | null {
  const v = raw.trim();
  if (!v) return 'Enter the bank reference (UTR) from your transfer';
  if (v.length < 6)
    return 'That reference looks too short — UTRs are usually 12 or more characters';
  if (v.length > 64) return 'That reference is too long';
  if (!/^[A-Za-z0-9\-/ ]+$/.test(v)) return 'Use letters, digits, - and / only';
  return null;
}

export function normalizeUtr(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toUpperCase();
}

export const PROOF_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const;
export type ProofContentType = (typeof PROOF_TYPES)[number];
export const PROOF_MAX_BYTES = 10 * 1024 * 1024;

/** Proof file check before asking the API for an upload URL. */
export function proofContentType(name: string, mime?: string | null): ProofContentType | null {
  const m = (mime ?? '').toLowerCase();
  if ((PROOF_TYPES as readonly string[]).includes(m)) return m as ProofContentType;
  if (m === 'image/jpg') return 'image/jpeg';
  const ext = name.toLowerCase().split('.').pop();
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'pdf') return 'application/pdf';
  return null;
}

// ── Credits ───────────────────────────────────────────────────────────

/** Centi-credits → "12", "2.5", "-1". */
export function formatCredits(centi: number | null | undefined): string {
  if (centi == null) return '—';
  return String(Math.round((centi / 100) * 100) / 100);
}

export type CoverageStatus = 'COVERED' | 'PARTIAL' | 'PAY' | 'NO_PLAN';

export interface CoverageInput {
  status: CoverageStatus;
  coveredByCredits: boolean;
  debitCenti: number;
  payMinor: number;
  /** Membership % off every case, already taken off payMinor. */
  memberDiscount?: { planName: string; bps: number; amountMinor: number } | null;
}

/** "Member discount (Monthly Pro) −10%", or null when there is none. */
export function memberDiscountLabel(
  d: { planName: string; bps: number } | null | undefined,
): string | null {
  if (!d || d.bps <= 0) return null;
  return `Member discount (${d.planName}) −${d.bps / 100}%`;
}

/** Price line for a quote: "Covered by credits" vs the amount to pay. */
export function coverageLabel(
  coverage: CoverageInput | undefined,
  formatAmount: (minor: number) => string,
  totalMinor: number,
): { primary: string; secondary: string | null; covered: boolean } {
  if (!coverage || coverage.status === 'NO_PLAN')
    return { primary: formatAmount(totalMinor), secondary: null, covered: false };
  if (coverage.coveredByCredits || coverage.status === 'COVERED')
    return {
      primary: 'Covered by credits',
      secondary: `Uses ${formatCredits(coverage.debitCenti)} credit${coverage.debitCenti === 100 ? '' : 's'} · list ${formatAmount(totalMinor)}`,
      covered: true,
    };
  const member = memberDiscountLabel(coverage.memberDiscount);
  if (coverage.status === 'PARTIAL')
    return {
      primary: formatAmount(coverage.payMinor),
      secondary: `After ${formatCredits(coverage.debitCenti)} credits${member ? ` · ${member}` : ''} · list ${formatAmount(totalMinor)}`,
      covered: false,
    };
  if (member)
    return {
      primary: formatAmount(coverage.payMinor),
      secondary: `${member} · list ${formatAmount(totalMinor)}`,
      covered: false,
    };
  return {
    primary: formatAmount(coverage.payMinor || totalMinor),
    secondary: null,
    covered: false,
  };
}

/** Plan change direction from list prices, for button copy before the API answers. */
export function planChangeKind(
  currentPriceMinor: number | null,
  targetPriceMinor: number,
): 'UPGRADE' | 'DOWNGRADE' | 'SAME' | 'NEW' {
  if (currentPriceMinor == null) return 'NEW';
  if (targetPriceMinor > currentPriceMinor) return 'UPGRADE';
  if (targetPriceMinor < currentPriceMinor) return 'DOWNGRADE';
  return 'SAME';
}
