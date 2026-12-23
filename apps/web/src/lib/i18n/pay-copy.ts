import { type PaySheetCopy, paySheetCopy } from '@dd/shared';
import { fmt } from './format';
import type { Messages } from './messages/types';

type PayT = Messages['portal']['pay'];
type Input = Parameters<typeof paySheetCopy>[0];

const pick = (map: Record<string, string>, code: string) => map[code.toUpperCase()] ?? map.other!;

/** providerLabel in the viewer's language. */
export function providerLabelIn(t: PayT, provider: string | null | undefined): string {
  return pick(t.provider, provider ?? '');
}

/**
 * The shared pay-sheet copy (@dd/shared paySheetCopy: same branches as the
 * app) in the viewer's language. The shared function still decides test mode
 * and which options show; only the words are swapped here.
 */
export function paySheetCopyIn(t: PayT, i: Input): PaySheetCopy {
  const base = paySheetCopy(i);
  const r = i.route ?? null;
  const provider = (r?.provider ?? '').toUpperCase();
  const routed = (r ? (r.simulated ? r.routedProvider : r.provider) : '').toUpperCase();
  const isTest = !!r && (r.simulated || provider === 'TEST');
  const bare = pick(t.bare, routed);
  const amount = i.amount;

  if (i.coveredByCredits) return { ...base, title: t.titles.covered, button: t.buttons.viewFiles };
  if (i.paid || i.verifying)
    return {
      ...base,
      title: i.paid ? t.titles.paid : t.titles.verifying,
      button: t.buttons.backToCase,
    };

  let online: PaySheetCopy['online'] = null;
  if (base.online) {
    if (!r) online = { label: t.online.payOnline, detail: t.online.payOnlineDetail };
    else if (isTest)
      online =
        routed === 'TEST'
          ? { label: t.online.testLabel, detail: t.online.testDetail }
          : {
              label: fmt(t.online.simLabel, { provider: providerLabelIn(t, routed) }),
              detail: fmt(t.online.simDetail, { provider: bare }),
            };
    else if (routed === 'STRIPE')
      online = { label: providerLabelIn(t, 'STRIPE'), detail: t.online.stripeDetail };
    else if (routed === 'RAZORPAY')
      online = { label: providerLabelIn(t, 'RAZORPAY'), detail: t.online.razorpayDetail };
    else online = { label: providerLabelIn(t, routed), detail: t.online.otherDetail };
  }

  const method = online ? i.method : 'bank';
  if (method === 'bank')
    return {
      ...base,
      online,
      title: t.titles.bank,
      note: t.notes.bank,
      button: t.buttons.showBank,
      footnote: t.footnotes.bank,
    };
  if (isTest)
    return {
      ...base,
      online,
      title: routed === 'TEST' ? t.titles.test : fmt(t.titles.testSimulating, { provider: bare }),
      note: routed === 'TEST' ? t.notes.testPlain : fmt(t.notes.testSim, { provider: bare }),
      button: fmt(t.buttons.payTest, { amount }),
      footnote: t.footnotes.test,
    };
  if (routed === 'STRIPE')
    return {
      ...base,
      online,
      title: t.titles.card,
      note: t.notes.invoice,
      button: fmt(t.buttons.payCard, { amount }),
      footnote: t.footnotes.stripe,
    };
  if (routed === 'RAZORPAY')
    return {
      ...base,
      online,
      title: t.titles.razorpay,
      note: t.notes.invoice,
      button: fmt(t.buttons.pay, { amount }),
      footnote: t.footnotes.razorpay,
    };
  return {
    ...base,
    online,
    title: t.titles.generic,
    note: t.notes.invoice,
    button: fmt(t.buttons.pay, { amount }),
    footnote: t.footnotes.generic,
  };
}
