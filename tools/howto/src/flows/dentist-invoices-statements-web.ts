import { glide, lead, pause, settle, sideNav } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** Billing & plan → invoice PDF, then Monthly statements → pick a month → Download PDF. */
const flow: WebFlow = {
  article: 'dentist-invoices-statements-web',
  account: 'dentist',
  start: '/app',
  steps: lead({
    async billing(c) {
      await c.click(sideNav(c, '/app/billing'));
      await settle(c, /\/app\/billing/);
    },
    async invoices(c) {
      const h = c.page.getByRole('heading', { name: c.m('account.billing.invoices'), exact: true });
      await glide(c, h, 0.2);
      const pdf = c.page.getByRole('table').getByRole('button').first();
      await c.hover(c.page.getByRole('table').getByRole('row').nth(1));
      await pause(500);
      await c.click(pdf);
      await pause(800);
    },
    async statements(c) {
      await c.click(c.page.getByRole('link', { name: c.m('account.billing.monthlyStatements') }));
      await settle(c, /\/app\/billing\/statements/);
    },
    async month(c) {
      const month = c.page.locator('#st-month');
      await c.click(month);
      const values = await month.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
      await month.selectOption(values[1] ?? values[0]!);
      await settle(c);
      await pause(900);
      await month.selectOption(values[0]!);
      await settle(c);
      await c.click(c.page.getByRole('button', { name: c.m('account.statements.downloadPdf') }));
      await pause(1000);
    },
  }),
};
export default flow;
