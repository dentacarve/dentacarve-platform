/**
 * Phase 4 polish (unit, no DB): WhatsApp "which clinic?" decisions and the
 * payment-routing explanation behind the admin preview.
 */
import { describe, expect, it } from 'vitest';
import {
  clinicQuestion,
  type ClinicChoiceState,
  decideClinic,
  MAX_HELD_MESSAGES,
  parseClinicPick,
  readClinicChoiceState,
} from '../src/modules/whatsapp/clinic-choice';
import type { WaInboundMessage } from '../src/modules/whatsapp/whatsapp-intake.service';
import { PaymentsService } from '../src/modules/payments/payments.service';

const NOW = new Date('2026-12-14T10:00:00Z');
const cfg = { clinicChoiceMinutes: 30, rememberClinicHours: 24 };
const A = 'org_a';
const B = 'org_b';
const C = 'org_c';
let n = 0;
const doc = (caption?: string): WaInboundMessage => ({
  id: `wamid.${++n}`,
  from: '919800000000',
  type: 'document',
  document: { id: `media_${n}`, filename: 'scan.stl', caption },
});
const txt = (body: string): WaInboundMessage => ({
  id: `wamid.${++n}`,
  from: '919800000000',
  type: 'text',
  text: { body },
});
const run = (state: ClinicChoiceState, m: WaInboundMessage, at = NOW, clinicIds = [A, B, C]) =>
  decideClinic({
    state,
    clinicIds,
    message: m,
    text: (m.text?.body ?? m.document?.caption ?? '').trim(),
    hasMedia: !!m.document,
    now: at,
    cfg,
  });
const later = (min: number) => new Date(NOW.getTime() + min * 60_000);

describe('parseClinicPick', () => {
  it('reads "clinic N …" anywhere and bare numbers only on their own', () => {
    expect(parseClinicPick('clinic 2 crown 36')).toEqual({
      index: 2,
      rest: 'crown 36',
      prefixed: true,
    });
    expect(parseClinicPick('Clinic #3')).toEqual({ index: 3, rest: '', prefixed: true });
    expect(parseClinicPick('clinic2: bridge 14-16')).toEqual({
      index: 2,
      rest: 'bridge 14-16',
      prefixed: true,
    });
    expect(parseClinicPick(' 2 ')).toEqual({ index: 2, rest: '', prefixed: false });
    expect(parseClinicPick('1.')).toEqual({ index: 1, rest: '', prefixed: false });
    expect(parseClinicPick('36 crown')).toBeNull(); // a tooth, not a pick
    expect(parseClinicPick('crown 36')).toBeNull();
    expect(parseClinicPick('0')).toBeNull();
    expect(parseClinicPick('')).toBeNull();
  });
});

describe('decideClinic', () => {
  it('one clinic: never asks, strips a "clinic 1" prefix', () => {
    const r = run({}, doc('clinic 1 crown 36'), NOW, [A]);
    expect(r.decision).toMatchObject({ kind: 'deliver', orgId: A, text: 'crown 36', held: [] });
    expect(r.state).toEqual({});
  });

  it('several clinics, nothing pinned: asks and holds; more files are held quietly', () => {
    const first = doc('crown 36');
    const r1 = run({}, first);
    expect(r1.decision).toEqual({ kind: 'ask', orgIds: [A, B, C], expiredDropped: 0 });
    expect(r1.state.pending).toMatchObject({
      orgIds: [A, B, C],
      messages: [first],
      reasks: 0,
      expiresAt: later(30).toISOString(),
    });
    const second = doc();
    const r2 = run(r1.state, second, later(1));
    expect(r2.decision).toEqual({ kind: 'held' });
    expect(r2.state.pending!.messages.map((m) => m.id)).toEqual([first.id, second.id]);
  });

  it('a number answers: held files go to that clinic and the pick is remembered for 24 h', () => {
    const first = doc('crown 36');
    const asked = run({}, first).state;
    const r = run(asked, txt('2'), later(5));
    expect(r.decision).toMatchObject({
      kind: 'deliver',
      orgId: B,
      held: [first],
      text: '',
      picked: true,
    });
    expect(r.state.pending).toBeUndefined();
    expect(r.state).toMatchObject({
      defaultOrgId: B,
      defaultUntil: new Date(later(5).getTime() + 24 * 3_600_000).toISOString(),
    });
    // Next message uses the default without asking …
    expect(run(r.state, doc(), later(60)).decision).toMatchObject({
      kind: 'deliver',
      orgId: B,
      picked: false,
    });
    // … until it lapses.
    expect(run(r.state, doc(), later(5 + 24 * 60 + 1)).decision.kind).toBe('ask');
  });

  it('"clinic 2 crown 36" in one go: no question, remembered', () => {
    const r = run({}, doc('clinic 3 crown 36'));
    expect(r.decision).toMatchObject({ kind: 'deliver', orgId: C, text: 'crown 36', picked: true });
    expect(r.state.defaultOrgId).toBe(C);
    // and it switches an existing default
    expect(run(r.state, txt('clinic 1 veneer 11')).decision).toMatchObject({
      orgId: A,
      text: 'veneer 11',
    });
  });

  it('invalid answer re-asks once, then gives up with an expiry', () => {
    const asked = run({}, doc()).state;
    const r1 = run(asked, txt('the second one'));
    expect(r1.decision).toEqual({ kind: 'reask', orgIds: [A, B, C] });
    expect(r1.state.pending!.reasks).toBe(1);
    const r2 = run(r1.state, txt('7'));
    expect(r2.decision).toEqual({ kind: 'expired', dropped: 1, reason: 'invalid' });
    expect(r2.state.pending).toBeUndefined();
  });

  it('answer after the time limit: expiry message, nothing delivered', () => {
    const asked = run({}, doc()).state;
    const r = run(asked, txt('1'), later(31));
    expect(r.decision).toEqual({ kind: 'expired', dropped: 1, reason: 'timeout' });
    expect(r.state).toEqual({});
    // a new file after the time limit asks again and says the old one was dropped
    expect(run(asked, doc(), later(31)).decision).toMatchObject({ kind: 'ask', expiredDropped: 1 });
  });

  it('a remembered clinic the sender left is ignored; rememberClinicHours 0 never remembers', () => {
    const st: ClinicChoiceState = {
      defaultOrgId: 'org_gone',
      defaultUntil: later(60).toISOString(),
    };
    expect(run(st, doc()).decision.kind).toBe('ask');
    const r = decideClinic({
      state: {},
      clinicIds: [A, B],
      message: txt('clinic 2'),
      text: 'clinic 2',
      hasMedia: false,
      now: NOW,
      cfg: { clinicChoiceMinutes: 30, rememberClinicHours: 0 },
    });
    expect(r.decision).toMatchObject({ kind: 'deliver', orgId: B, text: '' });
    expect(r.state.defaultOrgId).toBeUndefined();
  });

  it('caps held files and reads stored state defensively', () => {
    let st = run({}, doc()).state;
    for (let i = 0; i < MAX_HELD_MESSAGES + 5; i++) st = run(st, doc()).state;
    expect(st.pending!.messages).toHaveLength(MAX_HELD_MESSAGES);
    expect(readClinicChoiceState(null)).toEqual({});
    expect(readClinicChoiceState({ pending: { orgIds: 'x' }, defaultOrgId: 5 })).toEqual({});
    expect(readClinicChoiceState(JSON.parse(JSON.stringify(st))).pending!.messages).toHaveLength(
      MAX_HELD_MESSAGES,
    );
  });

  it('question text lists the clinics with numbers', () => {
    expect(clinicQuestion(['Alpha Dental', 'Beta Clinic', 'Gamma'], 30)).toMatch(
      /^Which clinic is this for\? Reply 1, 2 or 3:\n1\. Alpha Dental\n2\. Beta Clinic\n3\. Gamma\nWe'll hold what you sent for 30 min/,
    );
    expect(clinicQuestion(['A', 'B'], 30, true)).toMatch(
      /^Sorry, we didn't catch that\. .*Reply 1 or 2:/,
    );
  });
});

describe('payment routing explanation (admin preview)', () => {
  const svc = (opts: { production?: boolean; forced?: string; stripeKeys?: boolean } = {}) => {
    const s = Object.create(PaymentsService.prototype) as PaymentsService;
    Object.assign(s, {
      config: { PAYMENT_PROVIDER: opts.forced ?? '', isProduction: !!opts.production },
      providers: {
        RAZORPAY: { isConfigured: () => false },
        STRIPE: {
          isConfigured: () => !!opts.stripeKeys,
          supportsCurrency: (c: string) => c !== 'XXX',
        },
        BANK_TRANSFER: { isConfigured: () => true },
      },
    });
    return s;
  };
  const routing = {
    rules: [{ currency: 'INR', provider: 'RAZORPAY' as const }],
    defaultProvider: 'STRIPE' as const,
    fallbackToBankTransfer: true,
  };
  const methods = ['RAZORPAY', 'STRIPE', 'BANK_TRANSFER'];

  it('names the rule, the default and why TEST stands in locally', () => {
    const inr = svc().explainRoute('INR', 'IN', routing, methods);
    expect(inr).toMatchObject({
      provider: 'TEST',
      routedProvider: 'RAZORPAY',
      simulated: true,
      matchedRule: 0,
    });
    expect(inr.checks).toEqual({ configured: false, supportsCurrency: true, enabled: true });
    expect(inr.reason).toBe(
      'Rule 1 (INR) → Razorpay; Razorpay has no keys on the API, so the test provider stands in (local only).',
    );
    const usd = svc({ stripeKeys: true }).explainRoute('USD', null, routing, methods);
    expect(usd).toMatchObject({ provider: 'STRIPE', simulated: false, matchedRule: null });
    expect(usd.reason).toBe('No rule matches, so the default → Stripe.');
  });

  it('production falls back to bank transfer, or warns when the fallback is off', () => {
    const p = svc({ production: true }).explainRoute('INR', 'IN', routing, methods);
    expect(p).toMatchObject({ provider: 'BANK_TRANSFER', routedProvider: 'RAZORPAY' });
    const off = svc({ production: true }).explainRoute(
      'INR',
      'IN',
      { ...routing, fallbackToBankTransfer: false },
      methods,
    );
    expect(off.provider).toBe('RAZORPAY');
    expect(off.reason).toMatch(/payments will fail/);
  });

  it('disabled method, unsupported currency and PAYMENT_PROVIDER override', () => {
    expect(
      svc({ stripeKeys: true }).explainRoute('EUR', null, routing, ['BANK_TRANSFER']).reason,
    ).toMatch(/switched off in payments.methods/);
    expect(svc({ stripeKeys: true }).explainRoute('XXX', null, routing, methods).reason).toMatch(
      /can't charge XXX/,
    );
    const forced = svc({ forced: 'test' }).explainRoute('GBP', null, routing, methods);
    expect(forced).toMatchObject({ provider: 'TEST', matchedRule: null });
    expect(forced.reason).toMatch(/PAYMENT_PROVIDER=test/);
  });
});
