import { nav, pick, saveButNotReally, scrollTo, settle, adminFlow } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** Edits are shown and discarded: the live routing is not changed. */
const flow: WebFlow = adminFlow({
  article: 'admin-payment-routing-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'Payment routing', /\/admin\/payment-routing/);
    },
    async add(c) {
      await c.click(c.page.getByRole('button', { name: 'Add rule' }));
      await sleep(400);
    },
    async rule(c) {
      const rule = c.page.locator('main').getByRole('listitem').last();
      await c.type(rule.getByRole('textbox', { name: 'Currency' }), 'AED');
      await c.type(rule.getByRole('textbox', { name: 'Country' }), 'AE');
      await pick(c, rule.getByRole('combobox', { name: 'Provider' }), 'Stripe');
    },
    async order(c) {
      await c.click(c.page.getByRole('button', { name: 'Move rule 2 up' }));
      await sleep(500);
    },
    async default(c) {
      await pick(c, c.page.getByRole('combobox', { name: 'Default provider' }), 'Razorpay');
      await sleep(300);
      await pick(c, c.page.getByRole('combobox', { name: 'Default provider' }), 'Stripe');
    },
    async fallback(c) {
      await c.hover(c.page.getByRole('switch', { name: 'Fall back to bank transfer' }));
    },
    async preview(c) {
      const h = c.page.getByRole('heading', { name: 'Right now' });
      await c.hover(h);
      await pick(c, c.page.getByRole('combobox', { name: 'Customer country' }), 'UAE (AE)');
      await settle(c, 500);
      await c.hover(c.page.getByRole('row').filter({ hasText: /^AED/ }).first());
    },
    async save(c) {
      await scrollTo(c, c.page.getByRole('heading', { name: 'Rules' }), 140).catch(() => undefined);
      await saveButNotReally(c, 'Save routing', 'Stripe for UAE customers paying in AED');
    },
  },
});
export default flow;
