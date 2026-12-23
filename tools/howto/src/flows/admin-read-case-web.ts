import { demoCase } from '../fixtures';
import { scrollTo, settle, adminFlow } from '../lib-admin';
import { throwawayClinic } from '../lib-admin';
import { bankTransfer, openFromList, PAYGO_DENTIST } from '../lib-cases';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

const flow: WebFlow = adminFlow({
  article: 'admin-read-case-web',
  account: 'admin',
  start: '/admin/cases',
  async prepare() {
    await throwawayClinic();
    const k = await demoCase('AWAITING_PAYMENT', { patient: 'DEMO-READ-CASE', dentist: PAYGO_DENTIST });
    // An unfinished bank transfer, so the payment banner shows.
    await bankTransfer(k.id);
    return { ref: k.reference, id: k.id };
  },
  steps: {
    async open(c) {
      await openFromList(c, c.vars.ref!, true, c.vars.id);
    },
    async badges(c) {
      const main = c.page.locator('main');
      for (const t of ['Awaiting payment', 'Standard', /credits$/, /^SLA due/]) {
        const el = main.getByText(t, typeof t === 'string' ? { exact: true } : undefined).first();
        if (await el.count()) {
          await c.hover(el);
          await sleep(500);
        }
      }
    },
    async payment(c) {
      await c.hover(c.page.getByText(/^Unfinished payment/).first());
      await sleep(600);
      await c.click(c.page.getByRole('link', { name: 'Open payments' }));
      await c.page.waitForURL(/\/admin\/payments/);
      await settle(c);
    },
    async rx(c) {
      await c.page.goBack();
      await c.page.waitForURL(/\/admin\/cases\/[^/]+$/);
      await settle(c);
      await c.hover(c.page.getByRole('heading', { name: 'Rx', exact: true }));
      await sleep(900);
      await c.hover(c.page.getByRole('heading', { name: 'Teeth', exact: true }));
    },
    async versions(c) {
      for (const h of ['Design versions', 'Files', 'Activity']) {
        const el = c.page.getByRole('heading', { name: h, exact: true });
        await scrollTo(c, el, 140);
        await c.hover(el);
        await sleep(700);
      }
    },
  },
});
export default flow;
