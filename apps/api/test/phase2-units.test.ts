/** Pure Phase 2 helpers: Razorpay signatures, GST split + FY, workflow validation, OTA signing/rollout, SLA risk, proration. */
import { createHmac, createVerify, generateKeyPairSync } from 'node:crypto';
import { DEFAULT_WORKFLOW } from '@dd/shared';
import { describe, expect, it } from 'vitest';
import {
  razorpayCheckoutSignature,
  razorpaySubscriptionSignature,
  razorpayWebhookSignature,
  safeEqualHex,
} from '../src/infra/payments/razorpay.provider';
import { validateWorkflow } from '../src/modules/admin-ops/catalog-admin.service';
import { financialYear, splitTax } from '../src/modules/billing/invoice-math';
import {
  addPeriod,
  priceIn,
  prorateCredits,
  remainingFraction,
} from '../src/modules/billing/subscriptions.service';
import { onShift, slaRisk } from '../src/modules/designers/sla';
import {
  assetHash,
  buildMultipart,
  createSigner,
  deterministicBucket,
  isInRollout,
  parseRolloutBucket,
} from '../src/modules/ota/ota-signing';

describe('razorpay signatures', () => {
  const secret = 'shh';
  it('checkout = HMAC(order|payment), subscription = HMAC(payment|subscription), webhook = HMAC(raw body)', () => {
    expect(razorpayCheckoutSignature('order_1', 'pay_1', secret)).toBe(
      createHmac('sha256', secret).update('order_1|pay_1').digest('hex'),
    );
    expect(razorpaySubscriptionSignature('pay_1', 'sub_1', secret)).toBe(
      createHmac('sha256', secret).update('pay_1|sub_1').digest('hex'),
    );
    const raw = '{"event":"payment.captured"}';
    expect(razorpayWebhookSignature(raw, secret)).toBe(
      createHmac('sha256', secret).update(raw).digest('hex'),
    );
  });
  it('safeEqualHex is length- and content-safe', () => {
    const a = razorpayCheckoutSignature('o', 'p', secret);
    expect(safeEqualHex(a, a)).toBe(true);
    expect(safeEqualHex(a, a.toUpperCase())).toBe(a === a.toUpperCase());
    expect(safeEqualHex(a, a.slice(0, -2))).toBe(false);
    expect(safeEqualHex(a, `${a.slice(0, -1)}${a.endsWith('0') ? '1' : '0'}`)).toBe(false);
    expect(safeEqualHex(a, 'not-hex')).toBe(false);
    expect(safeEqualHex('', '')).toBe(false);
  });
});

describe('invoice math', () => {
  it('financial year runs April-March in IST', () => {
    expect(financialYear(new Date('2026-03-31T18:30:00Z'))).toBe('2026-27'); // 00:00 1 Apr 2026 IST
    expect(financialYear(new Date('2026-03-31T18:29:00Z'))).toBe('2025-26'); // 23:59 31 Mar IST
    expect(financialYear(new Date('2026-03-31T10:00:00Z'))).toBe('2025-26');
    expect(financialYear(new Date('2026-12-12T00:00:00Z'))).toBe('2026-27');
  });
  it('splits GST out of an inclusive total (CGST+SGST intra-state, IGST inter-state, none for exports)', () => {
    const seller = { stateCode: '29', gstRateBps: 1800 };
    const intra = splitTax(118_000, 'INR', { countryCode: 'IN', stateCode: '29' }, seller);
    expect(intra).toMatchObject({ subtotalMinor: 100_000, taxMinor: 18_000, isExport: false });
    expect(intra.breakdown.map((b) => b.name)).toEqual(['CGST', 'SGST']);
    expect(intra.breakdown.reduce((s, b) => s + b.amountMinor, 0)).toBe(18_000);
    const odd = splitTax(99_999, 'INR', { countryCode: 'IN', stateCode: '29' }, seller);
    expect(odd.subtotalMinor + odd.taxMinor).toBe(99_999);
    expect(odd.breakdown.reduce((s, b) => s + b.amountMinor, 0)).toBe(odd.taxMinor);
    const inter = splitTax(118_000, 'INR', { countryCode: 'IN', stateCode: '27' }, seller);
    expect(inter.breakdown).toEqual([{ name: 'IGST', rateBps: 1800, amountMinor: 18_000 }]);
    expect(splitTax(5_000, 'USD', { countryCode: 'US' }, seller)).toEqual({
      subtotalMinor: 5_000,
      taxMinor: 0,
      breakdown: [],
      isExport: true,
    });
  });
});

describe('workflow validation', () => {
  it('accepts the default workflow', () => {
    expect(validateWorkflow(DEFAULT_WORKFLOW)).toMatchObject({ valid: true, errors: [] });
  });
  it('rejects missing statuses, unguarded transitions and a bypassed payment gate', () => {
    const wf = structuredClone(DEFAULT_WORKFLOW);
    wf.transitions.push({
      from: 'APPROVED',
      to: 'FILES_RELEASED',
      permissions: [],
      system: false,
      requiresReason: false,
    });
    const v = validateWorkflow(wf);
    expect(v.valid).toBe(false);
    const msgs = v.errors.map((e) => e.message).join('\n');
    expect(msgs).toContain('no permissions');
    expect(msgs).toContain('FILES_RELEASED may only be entered from PAID');
  });
  it('requires the core statuses', () => {
    const wf = structuredClone(DEFAULT_WORKFLOW);
    wf.statuses = wf.statuses.filter((s) => s.code !== 'PAID');
    wf.transitions = wf.transitions.filter((t) => t.from !== 'PAID' && t.to !== 'PAID');
    const v = validateWorkflow(wf);
    expect(v.errors.some((e) => e.message === 'Missing required status PAID')).toBe(true);
  });
  it('warns when a draft drops a status that live cases are in', () => {
    const wf = structuredClone(DEFAULT_WORKFLOW);
    wf.statuses = wf.statuses.filter((s) => s.code !== 'REVISION_REQUESTED');
    wf.transitions = wf.transitions.filter(
      (t) => t.from !== 'REVISION_REQUESTED' && t.to !== 'REVISION_REQUESTED',
    );
    const v = validateWorkflow(wf, [{ status: 'REVISION_REQUESTED', count: 3 }]);
    expect(v.warnings.some((w) => w.message.includes('3 case(s)'))).toBe(true);
  });
  it('reports schema errors for garbage', () => {
    expect(validateWorkflow({ nope: true }).valid).toBe(false);
  });
});

describe('OTA signing + rollout', () => {
  it('signs with RSA-SHA256 in the expo-signature format and verifies with the public key', () => {
    const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const signer = createSigner(
      privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
      'k1',
    );
    expect(signer.configured).toBe(true);
    const body = '{"id":"x"}';
    const header = signer.header(body);
    const m = /^sig="([^"]+)", keyid="k1", alg="rsa-v1_5-sha256"$/.exec(header);
    expect(m).toBeTruthy();
    expect(createVerify('RSA-SHA256').update(body).verify(publicKey, m![1]!, 'base64')).toBe(true);
    const mp = buildMultipart([{ name: 'manifest', body, sign: true }], signer);
    expect(mp.contentType).toMatch(/^multipart\/mixed; boundary=expo-/);
    expect(mp.body).toContain(`expo-signature: ${header}`);
    expect(createSigner(null).configured).toBe(false);
  });
  it('hashes assets as base64url sha256', () => {
    expect(assetHash('abc')).toBe('ungWv48Bz-pBQUDeXa4iI7ADYaOWF3qctBD_YfIAFa0');
  });
  it('rollout buckets are sticky and bounded', () => {
    expect(parseRolloutBucket('rollout-bucket="42"')).toBe(42);
    expect(parseRolloutBucket('foo=1, rollout-bucket=7')).toBe(7);
    expect(parseRolloutBucket('rollout-bucket=250')).toBe(99);
    expect(parseRolloutBucket(undefined)).toBeNull();
    expect(deterministicBucket('install-a')).toBe(deterministicBucket('install-a'));
    expect(deterministicBucket('install-a')).toBeGreaterThanOrEqual(0);
    expect(deterministicBucket('install-a')).toBeLessThan(100);
    expect(isInRollout(10, 10)).toBe(false);
    expect(isInRollout(9, 10)).toBe(true);
    expect(isInRollout(99, 100)).toBe(true);
    expect(isInRollout(0, 0)).toBe(false);
  });
});

describe('SLA risk + shifts', () => {
  const now = new Date('2026-12-12T10:00:00Z');
  const base = { slaPausedAt: null, slaStoppedAt: null, slaBreached: false };
  const due = (min: number) => new Date(now.getTime() + min * 60_000);
  it('classifies on-track / at-risk / breached / paused', () => {
    // 48h tier, at risk in the last 20%
    expect(slaRisk({ ...base, slaDueAt: due(1000) }, 2880, 2000, now).risk).toBe('ON_TRACK');
    expect(slaRisk({ ...base, slaDueAt: due(500) }, 2880, 2000, now).risk).toBe('AT_RISK');
    expect(slaRisk({ ...base, slaDueAt: due(-1) }, 2880, 2000, now)).toEqual({
      risk: 'BREACHED',
      minutesRemaining: -1,
    });
    expect(slaRisk({ ...base, slaDueAt: due(500), slaPausedAt: now }, 2880, 2000, now).risk).toBe(
      'PAUSED',
    );
    expect(slaRisk({ ...base, slaDueAt: null }, 2880, 2000, now).risk).toBe('NONE');
    expect(
      slaRisk({ ...base, slaDueAt: due(-5), slaStoppedAt: now, slaBreached: true }, 2880, 2000, now)
        .risk,
    ).toBe('BREACHED');
  });
  it('handles overnight shifts in the designer time zone', () => {
    const night = { shiftStartMinute: 22 * 60, shiftEndMinute: 6 * 60, timeZone: 'Asia/Kolkata' };
    expect(onShift(night, new Date('2026-12-12T18:00:00Z'))).toBe(true); // 23:30 IST
    expect(onShift(night, new Date('2026-12-12T06:00:00Z'))).toBe(false); // 11:30 IST
    expect(onShift({ shiftStartMinute: null, shiftEndMinute: null, timeZone: 'UTC' })).toBe(true);
  });
});

describe('subscription helpers', () => {
  it('adds months/years and prices by currency', () => {
    expect(addPeriod(new Date('2026-01-31T00:00:00Z'), 'MONTH').toISOString().slice(0, 10)).toBe(
      '2026-03-03',
    );
    expect(addPeriod(new Date('2026-02-01T00:00:00Z'), 'YEAR').toISOString().slice(0, 10)).toBe(
      '2027-02-01',
    );
    const plan = { currency: 'USD', priceMinor: 4900, prices: { USD: 4900, INR: 420_000 } };
    expect(priceIn(plan, 'INR')).toBe(420_000);
    expect(priceIn({ ...plan, prices: {} }, 'USD')).toBe(4900);
    expect(priceIn({ ...plan, prices: {} }, 'EUR')).toBeNull();
  });
  it('remaining fraction is clamped to [0,1]', () => {
    const s = new Date('2026-12-01T00:00:00Z');
    const e = new Date('2026-12-31T00:00:00Z');
    expect(remainingFraction(s, e, new Date('2026-12-16T00:00:00Z'))).toBeCloseTo(0.5);
    expect(remainingFraction(s, e, new Date('2027-01-05T00:00:00Z'))).toBe(0);
    expect(remainingFraction(s, e, new Date('2026-11-01T00:00:00Z'))).toBe(1);
  });
  it('floors prorated credit grants to whole credits unless fractional grants are allowed', () => {
    // 20 extra credits, 52.7% of the period left -> 10.54 credits
    expect(prorateCredits(2000, 0.527, false)).toBe(1000);
    expect(prorateCredits(2000, 0.527, true)).toBe(1054);
    expect(prorateCredits(-500, 0.5, false)).toBe(0);
    expect(prorateCredits(2000, 1, false)).toBe(2000);
  });
});
