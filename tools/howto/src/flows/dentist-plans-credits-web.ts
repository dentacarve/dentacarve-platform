import { cancelButton, glide, lead, pause, settle, sideNav } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/**
 * Billing & plan: current plan, choosing a plan, buying credits, the ledger.
 * Confirming a plan or a top-up would change the demo clinic's plan and
 * credits, so the video stops on the confirm button and on "Buy".
 */
const flow: WebFlow = {
  article: 'dentist-plans-credits-web',
  account: 'dentist',
  start: '/app',
  steps: lead({
    async open(c) {
      await c.click(sideNav(c, '/app/billing'));
      await settle(c, /\/app\/billing/);
    },
    async current(c) {
      const region = c.page.getByRole('region', { name: c.m('account.billing.currentPlan') });
      await c.hover(region.getByRole('heading').first());
      await pause(500);
      await c.hover(region.getByRole('meter'));
    },
    async plans(c) {
      const h = c.page.getByRole('heading', { name: c.m('account.billing.plans'), exact: true });
      await glide(c, h, 0.12);
      const up = c.page
        .getByRole('button', { name: c.m('account.billing.upgrade'), exact: true })
        .or(c.page.getByRole('button', { name: c.m('account.billing.choosePlan'), exact: true }))
        .first();
      await c.click(up);
      await c.page.getByRole('dialog').waitFor();
    },
    async confirm(c) {
      const dlg = c.page.getByRole('dialog');
      await c.hover(dlg.getByRole('heading').first());
      await pause(800);
      const ok = dlg
        .getByRole('button', { name: c.m('account.billing.upgrade'), exact: true })
        .or(dlg.getByRole('button', { name: c.m('account.billing.subscribe'), exact: true }))
        .or(dlg.getByRole('button', { name: c.m('account.billing.switchPlan'), exact: true }))
        .first();
      await c.hover(ok);
      await pause(1500);
      // Leave the demo clinic on its plan.
      await c.click(cancelButton(c, dlg));
    },
    async buy(c) {
      const h = c.page.getByRole('heading', { name: c.m('account.billing.buyCredits') });
      await glide(c, h, 0.2);
      await c.hover(c.page.getByRole('button', { name: c.m('account.billing.buy'), exact: true }).first());
    },
    async ledger(c) {
      const h = c.page.getByRole('heading', { name: c.m('account.billing.creditsLedger') });
      await glide(c, h, 0.2);
      await c.hover(h);
    },
  }),
};
export default flow;
