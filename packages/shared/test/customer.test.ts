import { describe, expect, it } from 'vitest';
import {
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
  formatSla,
  formatTurnaround,
  isAcceptedScan,
  isTerminalPhase,
  kindForFile,
  nextPollDelay,
  normalizeUtr,
  payOptions,
  paymentPhase,
  planChangeKind,
  proofContentType,
  paySheetCopy,
  providerLabel,
  providerPath,
  stripeReturn,
  resolveCheckoutExit,
  shortName,
  statusTone,
  teethLabel,
  teethShort,
  validateTeeth,
  validateUtr,
} from '../src';

// Ported from apps/mobile/__tests__/{format,paymentState,orderLogic,uploadPlan}.test.ts so the
// shared module provably keeps the mobile behaviour.
const NOW = new Date('2026-12-12T10:00:00Z');

describe('formatDurationShort', () => {
  it('formats minutes, hours and days', () => {
    expect(formatDurationShort(48)).toBe('0 h 48 m');
    expect(formatDurationShort(5 * 60 + 14)).toBe('5 h 14 m');
    expect(formatDurationShort(26 * 60)).toBe('1 d 2 h');
  });
});

describe('formatSla', () => {
  it('counts down while the clock runs', () => {
    const r = formatSla(new Date(NOW.getTime() + 48 * 60_000).toISOString(), 'IN_DESIGN', NOW);
    expect(r.minutesLeft).toBe(48);
    expect(r.label).toBe('Due in 0 h 48 m');
    expect(r.tone).toBe('warning');
  });
  it('flags overdue cases as danger', () => {
    const r = formatSla(new Date(NOW.getTime() - 10 * 60_000).toISOString(), 'IN_DESIGN', NOW);
    expect(r.tone).toBe('danger');
    expect(r.label).toMatch(/^Overdue/);
  });
  it('shows nothing without a due date and pauses on hold', () => {
    expect(formatSla(null, 'DRAFT', NOW).label).toBe('');
    expect(formatSla(new Date(NOW.getTime() + 3600_000).toISOString(), 'ON_HOLD', NOW).label).toBe(
      'Clock paused',
    );
  });
});

describe('teeth + files', () => {
  it('labels teeth in FDI order', () => {
    expect(teethLabel([21, 11])).toContain('11');
    expect(teethLabel([])).toBeTruthy();
  });
  it('accepts scanner exports only', () => {
    expect(fileExtension('Upper Prep.STL')).toBe('stl');
    expect(isAcceptedScan('bite.ply')).toBe(true);
    expect(isAcceptedScan('scan.zip')).toBe(true);
    expect(isAcceptedScan('photo.heic')).toBe(false);
    expect(isAcceptedScan('model.obj', ['stl'])).toBe(false);
  });
  it('formats sizes', () => {
    expect(formatFileSize(18_400_000)).toMatch(/MB$/);
    expect(formatFileSize(512)).toMatch(/B$/);
  });
});

describe('misc', () => {
  it('maps country to billing currency', () => {
    expect(currencyForCountry('IN')).toBe('INR');
    expect(currencyForCountry('GB')).toBe('GBP');
    expect(currencyForCountry('BR')).toBe('USD');
  });
  it('filters cases by bucket', () => {
    expect(caseMatchesFilter('AWAITING_PAYMENT', 'review')).toBe(true);
    expect(caseMatchesFilter('FILES_RELEASED', 'done')).toBe(true);
    expect(caseMatchesFilter('IN_DESIGN', 'done')).toBe(false);
    expect(caseMatchesFilter('IN_DESIGN', 'active')).toBe(true);
  });
});
describe('paymentPhase', () => {
  it('maps API statuses to UI phases', () => {
    expect(paymentPhase('CREATED')).toBe('awaiting');
    expect(paymentPhase('PENDING')).toBe('awaiting');
    expect(paymentPhase('VERIFYING')).toBe('verifying');
    expect(paymentPhase('CAPTURED')).toBe('paid');
    expect(paymentPhase('FAILED')).toBe('failed');
    expect(paymentPhase('REFUNDED')).toBe('refunded');
    expect(paymentPhase(undefined)).toBe('unknown');
  });
  it('treats ORPHANED as verifying — money may have moved, never "pay again"', () => {
    expect(paymentPhase('ORPHANED')).toBe('verifying');
    expect(isTerminalPhase(paymentPhase('ORPHANED'))).toBe(false);
  });
  it('knows terminal phases', () => {
    expect(isTerminalPhase('paid')).toBe(true);
    expect(isTerminalPhase('failed')).toBe(true);
    expect(isTerminalPhase('awaiting')).toBe(false);
  });
});

describe('nextPollDelay', () => {
  it('starts fast and backs off for online payments', () => {
    expect(nextPollDelay(0, 'awaiting')).toBe(2_000);
    expect(nextPollDelay(1, 'awaiting')).toBe(3_000);
    expect(nextPollDelay(50, 'awaiting')).toBe(8_000);
  });
  it('polls slowly while finance verifies a transfer, capped at 30 s', () => {
    expect(nextPollDelay(0, 'verifying')).toBe(10_000);
    expect(nextPollDelay(100, 'verifying')).toBe(30_000);
  });
});

describe('providerPath', () => {
  it('routes the payment intent by provider', () => {
    expect(providerPath('TEST')).toBe('test');
    expect(providerPath('RAZORPAY')).toBe('razorpay');
    expect(providerPath('BANK_TRANSFER')).toBe('bank');
    // Phase 4: Stripe is a real provider path now.
    expect(providerPath('STRIPE')).toBe('stripe');
    expect(providerPath('PAYPAL')).toBe('unsupported');
  });
});

describe('stripeReturn / providerLabel (Phase 4)', () => {
  it('reads only our return parameters', () => {
    expect(stripeReturn('https://w/app/payments/p?stripe=success&session_id=cs_live_X1')).toEqual({
      kind: 'success',
      sessionId: 'cs_live_X1',
    });
    expect(stripeReturn('https://w/app/payments/p?stripe=cancel#x')).toEqual({ kind: 'cancel' });
    expect(stripeReturn('https://w/app/payments/p?stripe=success&session_id=evil')).toBeNull();
    expect(providerLabel('STRIPE')).toBe('Card (Stripe)');
  });
});

describe('payOptions', () => {
  it('offers card/UPI and bank transfer for an approved, unpaid case', () => {
    const o = payOptions({
      status: 'AWAITING_PAYMENT',
      coveredByCredits: false,
      amountMinor: 94000,
    });
    expect(o.methods).toEqual(['online', 'bank']);
    expect(o.coveredByCredits).toBe(false);
  });
  it('skips payment when plan credits covered the case', () => {
    const o = payOptions({ status: 'FILES_RELEASED', coveredByCredits: true, amountMinor: 0 });
    expect(o.coveredByCredits).toBe(true);
    expect(o.methods).toEqual(['credits']);
    expect(o.paid).toBe(true);
  });
  it('reports a transfer under verification and offers no second payment', () => {
    const o = payOptions({
      status: 'PAYMENT_VERIFICATION',
      coveredByCredits: false,
      amountMinor: 94000,
    });
    expect(o.verifying).toBe(true);
    expect(o.methods).toEqual([]);
  });
});

describe('filesUnlocked', () => {
  it('is true only once files are released', () => {
    expect(filesUnlocked('PAID')).toBe(false);
    expect(filesUnlocked('FILES_RELEASED')).toBe(true);
    expect(filesUnlocked('COMPLETED')).toBe(true);
  });
});

describe('resolveCheckoutExit (the earlier app settledByWebhook)', () => {
  const ok = {
    kind: 'success' as const,
    payload: {
      razorpay_payment_id: 'pay_1',
      razorpay_order_id: 'order_1',
      razorpay_signature: 'sig',
    },
  };

  it('trusts the server over the sheet: captured = paid even after a dismiss or error', () => {
    expect(resolveCheckoutExit({ kind: 'dismissed' }, 'CAPTURED')).toEqual({ action: 'paid' });
    expect(
      resolveCheckoutExit({ kind: 'error', description: 'bank page timeout' }, 'CAPTURED'),
    ).toEqual({ action: 'paid' });
  });
  it('confirms a complete handler payload with only the razorpay_* fields', () => {
    const r = resolveCheckoutExit(
      { kind: 'success', payload: { ...ok.payload, extra: 'x' } },
      'PENDING',
    );
    expect(r).toEqual({ action: 'confirm', providerPayload: ok.payload });
  });
  it('never asks to pay again when the payload is incomplete', () => {
    expect(
      resolveCheckoutExit(
        { kind: 'success', payload: { razorpay_payment_id: 'pay_1' } },
        'PENDING',
      ),
    ).toEqual({ action: 'pending' });
  });
  it('treats a close as a quiet cancel and a cancel-described error the same', () => {
    expect(resolveCheckoutExit({ kind: 'dismissed' }, 'PENDING')).toEqual({ action: 'cancelled' });
    expect(
      resolveCheckoutExit({ kind: 'error', description: 'Payment cancelled by user' }, 'PENDING'),
    ).toEqual({ action: 'cancelled' });
    expect(resolveCheckoutExit({ kind: 'error', code: 2 }, null)).toEqual({ action: 'cancelled' });
  });
  it('surfaces a real failure with the provider reason', () => {
    expect(resolveCheckoutExit({ kind: 'error', description: 'Card declined' }, 'PENDING')).toEqual(
      { action: 'failed', message: 'Payment failed: Card declined' },
    );
    expect(resolveCheckoutExit({ kind: 'error' }, null)).toMatchObject({ action: 'failed' });
  });
  it('keeps waiting when the server is verifying', () => {
    expect(resolveCheckoutExit({ kind: 'dismissed' }, 'VERIFYING')).toEqual({ action: 'pending' });
  });
});

describe('bank transfer reference (UTR)', () => {
  it('accepts IMPS/UPI and NEFT style references', () => {
    expect(validateUtr('412345678901')).toBeNull();
    expect(validateUtr('SBIN0R12345678901')).toBeNull();
    expect(validateUtr('  N123-456/789 ')).toBeNull();
  });
  it('rejects empty, short, long and odd characters like the API does', () => {
    expect(validateUtr('')).toMatch(/Enter/);
    expect(validateUtr('12345')).toMatch(/too short/);
    expect(validateUtr('9'.repeat(65))).toMatch(/too long/);
    expect(validateUtr('UTR#123456')).toMatch(/letters, digits/);
  });
  it('normalises before submit', () => {
    expect(normalizeUtr(' sbin  0r12 ')).toBe('SBIN 0R12');
  });
});

describe('proofContentType', () => {
  it('accepts JPG/PNG/PDF by mime or extension', () => {
    expect(proofContentType('a.pdf', null)).toBe('application/pdf');
    expect(proofContentType('a.JPG', '')).toBe('image/jpeg');
    expect(proofContentType('x', 'image/png')).toBe('image/png');
    expect(proofContentType('x.heic', 'image/heic')).toBeNull();
  });
});

describe('credits + coverage', () => {
  it('formats centi-credits', () => {
    expect(formatCredits(1200)).toBe('12');
    expect(formatCredits(250)).toBe('2.5');
    expect(formatCredits(-100)).toBe('-1');
    expect(formatCredits(null)).toBe('—');
  });
  const fmt = (m: number) => `₹${m / 100}`;
  it('shows "Covered by credits" instead of a price', () => {
    const r = coverageLabel(
      { status: 'COVERED', coveredByCredits: true, debitCenti: 100, payMinor: 0 },
      fmt,
      94000,
    );
    expect(r).toEqual({
      primary: 'Covered by credits',
      secondary: 'Uses 1 credit · list ₹940',
      covered: true,
    });
  });
  it('shows what is left to pay when credits fall short', () => {
    expect(
      coverageLabel(
        { status: 'PARTIAL', coveredByCredits: false, debitCenti: 50, payMinor: 47000 },
        fmt,
        94000,
      ).primary,
    ).toBe('₹470');
    expect(
      coverageLabel(
        { status: 'NO_PLAN', coveredByCredits: false, debitCenti: 0, payMinor: 94000 },
        fmt,
        94000,
      ).primary,
    ).toBe('₹940');
    expect(coverageLabel(undefined, fmt, 94000)).toEqual({
      primary: '₹940',
      secondary: null,
      covered: false,
    });
  });
  it('classifies plan changes', () => {
    expect(planChangeKind(9900, 24900)).toBe('UPGRADE');
    expect(planChangeKind(24900, 9900)).toBe('DOWNGRADE');
    expect(planChangeKind(null, 9900)).toBe('NEW');
  });
});
const crown = { minUnits: 1, maxUnits: 16, requiresConsecutiveTeeth: false };
const bridge = { minUnits: 3, maxUnits: 14, requiresConsecutiveTeeth: true };
const guard = { minUnits: null, maxUnits: null, requiresConsecutiveTeeth: false };

describe('validateTeeth', () => {
  it('requires a tooth for per-unit cases', () => {
    expect(validateTeeth(crown, [])).toMatch(/at least one/);
    expect(validateTeeth(crown, [16])).toBeNull();
  });
  it('requires adjacent teeth for bridges', () => {
    expect(validateTeeth(bridge, [24, 25, 26])).toBeNull();
    expect(validateTeeth(bridge, [24, 26, 27])).toMatch(/next to each other/);
    expect(validateTeeth(bridge, [24, 25])).toMatch(/at least 3/);
  });
  it('skips teeth for per-arch cases', () => {
    expect(validateTeeth(guard, [])).toBeNull();
  });
});

describe('file kinds', () => {
  it('maps extensions to file kinds and MIME types', () => {
    expect(kindForFile('scan.dcm', ['SCAN_ARCH'])).toBe('CBCT_DICOM');
    expect(kindForFile('export.zip', ['SCAN_ARCH', 'SCANNER_EXPORT_ZIP'])).toBe(
      'SCANNER_EXPORT_ZIP',
    );
    expect(kindForFile('export.zip', undefined)).toBe('SCANNER_EXPORT_ZIP');
    expect(kindForFile('prep.stl', ['SCAN_PREP'])).toBe('SCAN_PREP');
    expect(contentTypeFor('a.stl')).toBe('model/stl');
  });
});

describe('web additions', () => {
  it('accepts epoch ms for now (web) and Date (mobile) alike', () => {
    const now = new Date('2026-12-12T10:00:00Z');
    const due = new Date(now.getTime() + 90 * 60_000).toISOString();
    expect(formatSla(due, 'IN_DESIGN', now.getTime())).toEqual(formatSla(due, 'IN_DESIGN', now));
    expect(formatSla(due, 'IN_DESIGN', now).tone).toBe('neutral');
  });
  it('labels statuses for customers and picks chip tones', () => {
    expect(customerStatusLabel('NOPE', 'Fallback')).toBe('Fallback');
    expect(customerStatusLabel('NOPE')).toBe('NOPE');
    expect(customerStatusLabel('PREVIEW_READY')).toBeTruthy();
    expect(statusTone('PREVIEW_READY')).toBe('review');
    expect(statusTone('ON_HOLD')).toBe('danger');
    expect(statusTone('FILES_RELEASED')).toBe('success');
    expect(statusTone('AWAITING_PAYMENT')).toBe('warning');
    expect(statusTone('UNKNOWN')).toBe('neutral');
  });
  it('knows the next customer action', () => {
    expect(caseAction('PREVIEW_READY')).toBe('review');
    expect(caseAction('ON_HOLD')).toBe('info');
    expect(caseAction('AWAITING_PAYMENT')).toBe('pay');
    expect(caseAction('PAYMENT_VERIFICATION')).toBe('verifying');
    expect(caseAction('IN_DESIGN')).toBeNull();
  });
  it("has an 'all' filter", () => {
    expect(caseMatchesFilter('DRAFT', 'all')).toBe(true);
  });
  it('formats teeth, turnaround, prices and names', () => {
    expect(teethLabel([26, 24, 25])).toBe('teeth 24–26');
    expect(teethLabel([16])).toBe('tooth 16');
    expect(teethShort([16])).toBe('16');
    expect(teethShort([])).toBe('Full arch');
    expect(formatTurnaround(180)).toBe('3 h');
    expect(formatTurnaround(180, 120)).toBe('2–3 h');
    expect(formatTurnaround(90)).toBe('1.5 h');
    expect(formatPrice(null, 'USD')).toBe('—');
    expect(formatPrice(2200, 'USD')).toBe('$22');
    expect(shortName('Crown (single unit)')).toBe('Crown');
  });
});

describe('paySheetCopy (pay page heading + copy per provider/mode)', () => {
  const route = (provider: string, routedProvider = provider, simulated = false) => ({
    provider,
    routedProvider,
    simulated,
    bankTransfer: true,
  });
  const base = { method: 'online' as const, amount: '$150' };

  it('TEST simulating Stripe is a test payment, never "Pay to unlock files"', () => {
    const c = paySheetCopy({ ...base, route: route('TEST', 'STRIPE', true) });
    expect(c.title).toBe('Test payment (simulating Stripe)');
    expect(c.testMode).toBe(true);
    expect(c.online?.label).toBe('Card (Stripe) — test mode');
    expect(c.note).toMatch(/Stripe is simulated/);
    expect(c.button).toBe('Pay $150 (test)');
  });

  it('TEST simulating Razorpay and plain TEST', () => {
    expect(paySheetCopy({ ...base, route: route('TEST', 'RAZORPAY', true) }).title).toBe(
      'Test payment (simulating Razorpay)',
    );
    const t = paySheetCopy({ ...base, route: route('TEST') });
    expect(t.title).toBe('Test payment');
    expect(t.note).toBe('Test mode: Payments are simulated — no money moves.');
  });

  it('real Stripe and Razorpay', () => {
    const s = paySheetCopy({ ...base, route: route('STRIPE') });
    expect(s).toMatchObject({ title: 'Pay by card', testMode: false, button: 'Pay $150 by card' });
    expect(s.footnote).toMatch(/Stripe’s secure checkout/);
    const r = paySheetCopy({ ...base, route: route('RAZORPAY') });
    expect(r).toMatchObject({
      title: 'Pay with UPI, card or net banking',
      testMode: false,
      button: 'Pay $150',
    });
    expect(r.online?.label).toBe('Razorpay (UPI, cards, net banking)');
  });

  it('bank transfer: picked, or the only route (production fallback)', () => {
    expect(paySheetCopy({ ...base, method: 'bank', route: route('STRIPE') })).toMatchObject({
      title: 'Pay by bank transfer',
      button: 'Show bank details',
    });
    const only = paySheetCopy({ ...base, route: route('BANK_TRANSFER') });
    expect(only.online).toBeNull();
    expect(only).toMatchObject({ title: 'Pay by bank transfer', bankTransfer: true });
  });

  it('credits, paid, verifying and loading', () => {
    expect(paySheetCopy({ ...base, route: null, coveredByCredits: true }).title).toBe(
      'Covered by credits',
    );
    expect(paySheetCopy({ ...base, route: null, paid: true }).title).toBe('Paid');
    expect(paySheetCopy({ ...base, route: null, verifying: true }).title).toBe(
      'Verifying your transfer',
    );
    const loading = paySheetCopy({ ...base, route: undefined });
    expect(loading).toMatchObject({ title: 'Pay to unlock files', testMode: false });
  });
});
