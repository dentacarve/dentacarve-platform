import { awaitingPaymentCase, freshCase, glide, go, lead, pause, settle, startsWith } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/**
 * Approve a design, then pay. The demo clinic's plan credits usually cover the
 * approval (steps 1–2). The payment steps then use a case that is waiting for
 * payment; payments go through the local test provider (no real money).
 * When no case is waiting (credits cover everything), the payment steps show
 * Payment methods, the released files and the invoice PDF instead.
 */
const flow: WebFlow = {
  article: 'dentist-approve-pay-web',
  account: 'dentist',
  start: '/app/cases/{id}/review',
  prepare: async () => {
    const a = await freshCase('PREVIEW_READY');
    const b = await awaitingPaymentCase().catch(() => null);
    return { id: a.id, ref: a.reference, payId: b?.id ?? '', payRef: b?.reference ?? '' };
  },
  steps: lead({
    async approve(c) {
      await c.page.locator('canvas').first().waitFor({ timeout: 20_000 });
      await pause(600);
      const btn = c.page.getByTestId('approve');
      await c.hover(btn);
      await pause(500);
      await c.click(btn);
      await settle(c, /\/pay/);
    },
    async credits(c) {
      const covered = c.page.getByRole('heading', { name: c.m('portal.pay.coveredTitle') });
      if (await covered.isVisible({ timeout: 8000 }).catch(() => false)) {
        await c.hover(covered);
        await pause(600);
        await c.hover(c.page.getByRole('link', { name: c.m('portal.pay.buttons.viewFiles') }));
        c.vars.covered = '1';
      } else {
        c.vars.payId = c.vars.id!; // Not covered: pay for this case.
      }
    },
    async method(c) {
      if (!c.vars.payId) {
        await go(c, '/app/billing');
        const methods = c.page.getByRole('heading', { name: c.m('account.billing.paymentMethods') });
        await glide(c, methods, 0.3);
        await c.hover(methods);
        return;
      }
      if (c.vars.covered) {
        await go(c, `/app/cases/${c.vars.payId}/pay`);
        await pause(500);
      }
      const bank = c.page.getByTestId('method-bank');
      const online = c.page.getByTestId('method-online');
      if (await bank.count()) {
        await c.click(bank);
        await pause(900);
      }
      if (await online.count()) await c.click(online);
    },
    async pay(c) {
      if (!c.vars.payId) return; // nothing left to pay: hold on Payment methods
      await c.click(c.page.getByTestId('pay'));
      await settle(c, /\/app\/payments\//);
    },
    async done(c) {
      if (!c.vars.payId) {
        await go(c, `/app/cases/${c.vars.id}`);
        const h = c.page.getByRole('heading', { name: c.m('portal.detail.finalFiles') });
        await h.waitFor({ timeout: 20_000 });
        await c.hover(h);
        await pause(600);
        await c.hover(c.page.getByRole('button', { name: c.m('portal.detail.downloadAll') }));
        return;
      }
      const ok = c.page.getByRole('heading', { name: c.m('portal.status.received') });
      await ok.waitFor({ timeout: 30_000 });
      await c.hover(ok);
      await pause(500);
      await c.hover(c.page.getByRole('link', { name: c.m('portal.status.downloadFiles') }).or(c.page.getByRole('button', { name: c.m('portal.status.downloadFiles') })).first());
    },
    async receipt(c) {
      if (!c.vars.payId) {
        await go(c, '/app/billing');
        const h = c.page.getByRole('heading', { name: c.m('account.billing.invoices'), exact: true });
        await glide(c, h, 0.2);
        await c.hover(c.page.getByRole('table').getByRole('row').nth(1));
        await pause(500);
        await c.click(c.page.getByRole('table').getByRole('button').first());
        await pause(1000);
        return;
      }
      await c.click(c.page.getByRole('link', { name: startsWith(c.m('portal.status.receipt')) }).or(c.page.getByRole('button', { name: startsWith(c.m('portal.status.receipt')) })).first());
      await pause(1200);
    },
  }),
};
export default flow;
