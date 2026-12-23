import {
  coverageLabel,
  filesUnlocked,
  formatCredits,
  isTerminalPhase,
  nextPollDelay,
  normalizeUtr,
  payOptions,
  paymentPhase,
  planChangeKind,
  proofContentType,
  providerPath,
  resolveCheckoutExit,
  validateUtr,
} from '../src/lib/paymentState';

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
    expect(providerPath('STRIPE')).toBe('stripe');
    expect(providerPath('PAYPAL')).toBe('unsupported');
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
