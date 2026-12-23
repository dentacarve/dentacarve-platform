import { cancel, dialog, nav, settle, adminFlow } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** Import is previewed only; options and shares are looked at, not changed. */
const CSV = [
  'date,category,item,vendor_or_detail,amount,currency,paid_by,payment_mode,reimbursable,notes,status,due_date',
  '2026-12-20,Travel,Demo: cab to the venue,Demo cab,850,INR,,,false,How-to video demo,PENDING,',
].join('\n');

const flow: WebFlow = adminFlow({
  article: 'admin-expense-options-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'Expenses', /\/admin\/expenses/);
    },
    async import(c) {
      await c.click(c.page.getByRole('button', { name: 'Import CSV' }));
      await dialog(c).waitFor();
      await c.hover(dialog(c).getByLabel('CSV file'));
      await sleep(400);
      const box = dialog(c).getByLabel('…or paste CSV');
      await c.hover(box);
      await box.fill(CSV);
      await sleep(500);
      await c.click(dialog(c).getByRole('button', { name: 'Preview' }));
      await settle(c, 900);
      await cancel(c);
    },
    async export(c) {
      c.page.context().on('page', (p) => void p.close().catch(() => undefined));
      await c.click(c.page.getByRole('button', { name: 'Export CSV' }));
      await sleep(600);
    },
    async options(c) {
      await c.click(c.page.getByRole('button', { name: 'Options' }));
      await dialog(c).waitFor();
      for (const t of ['Categories', 'Payment modes', 'Payers & partners']) {
        await c.click(dialog(c).getByRole('radio', { name: t }));
        await sleep(600);
      }
    },
    async shares(c) {
      const shares = dialog(c).getByRole('textbox', { name: / share percent$/ });
      const n = Math.min(3, await shares.count());
      for (let i = 0; i < n; i++) {
        await c.hover(shares.nth(i));
        await sleep(500);
      }
      await sleep(600);
      await c.click(dialog(c).getByRole('button', { name: 'Close' }).first());
    },
  },
});
export default flow;
