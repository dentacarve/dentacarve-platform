import type { AppFlow } from '../app/driver';
import { appFlow, ci, ensureStart, scrollTo, starts, tapUntil } from '../lib-app';
import { freshCase } from '../lib-dentist';

/**
 * The demo clinic has plan credits, so approving is covered by credits on camera.
 * The pay-online path is shown on a second demo case's payment screen; nothing is
 * paid (no provider pages in these videos).
 */
const flow: AppFlow = appFlow({
  article: 'dentist-approve-pay-app',
  start: 'app/cases/{id}/preview',
  prepare: async () => {
    const a = await freshCase('PREVIEW_READY');
    const b = await freshCase('PREVIEW_READY');
    return { id: a.id, ref: a.reference, id2: b.id };
  },
  steps: {
    async approve(c) {
      await ensureStart(c, starts(c, 'cases.preview.approve'), 'app/cases/{id}/preview');
      await c.sleep(1500);
      await c.tap(starts(c, 'cases.preview.approve'));
      // "Approve this design?" — confirm.
      await c.waitFor(c.m('cases.preview.confirmTitle'), 6000);
      await c.sleep(900);
      // Tap once: a second tap after the dialog closed would hit nothing.
      await c.tap(new RegExp(`^${c.m('cases.preview.confirmOk')}$`));
      // Covered by credits, or the payment screen (its title differs in test mode).
      await c.find(new RegExp(`^(${c.m('payments.pay.coveredHeading')}|${c.m('payments.pay.payWith')})`, 'i'), 20_000);
      await c.sleep(800);
    },
    async credits(c) {
      await c.sleep(1200);
      await tapUntil(c, c.m('common.pay.viewFiles'), c.m('cases.detail.factTurnaround'), { wait: 8000 });
      await c.sleep(600);
      await scrollTo(c, c.m('cases.files.finalFiles'), { at: 300 });
    },
    async method(c) {
      // A case that is not covered: its payment screen.
      await c.open('app/cases/{id2}/pay');
      await c.waitFor(ci(c, 'payments.pay.payWith'), 10_000);
      await c.sleep(1200);
    },
    async pay(c) {
      // The pay button opens the provider's secure page (not shown in this video).
      await c.sleep(600);
    },
    async done(c) {
      await c.tap(c.m('common.actions.close'));
      await c.sleep(800);
      await c.open('app/cases/{id}');
      await c.sleep(1200);
      await scrollTo(c, c.m('cases.files.finalFiles'), { at: 300 });
    },
  },
});
export default flow;
