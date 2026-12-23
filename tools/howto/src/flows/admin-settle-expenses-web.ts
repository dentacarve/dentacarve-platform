import {
  afterRecording,
  api,
  cancel,
  DEMO_EXPENSE_NOTE,
  dialog,
  nav,
  pick,
  pointAt,
  purgeDemoExpenses,
  retype,
  scrollTo,
  settle,
  adminFlow,
} from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/**
 * Marks a throwaway pending demo expense as paid (deleted after recording).
 * The real ledger rows are never edited: "Mark all as reimbursed" is only
 * opened and cancelled.
 */
const ITEM = 'Demo: brochure printing';
const flow: WebFlow = adminFlow({
  article: 'admin-settle-expenses-web',
  account: 'admin',
  start: '/admin',
  async prepare() {
    await purgeDemoExpenses();
    await api('POST', '/admin/expenses', {
      body: {
        date: new Date().toISOString().slice(0, 10),
        category: 'Marketing & events',
        item: ITEM,
        vendor: 'Demo printer',
        amountMinor: 450000,
        currency: 'INR',
        status: 'PENDING',
        reimbursable: false,
        notes: DEMO_EXPENSE_NOTE,
      },
    });
    afterRecording(async () => console.log(`removed demo expenses: ${(await purgeDemoExpenses()).join(', ') || 'none'}`));
    return {};
  },
  steps: {
    async open(c) {
      await nav(c, 'Expenses', /\/admin\/expenses/);
    },
    async pending(c) {
      const item = c.page.getByRole('listitem').filter({ hasText: ITEM }).first();
      await scrollTo(c, c.page.getByRole('heading', { name: 'Pending payments' }), 120);
      await c.click(item.getByRole('button', { name: 'Mark as paid' }));
      await dialog(c).waitFor();
    },
    async paid(c) {
      const d = dialog(c);
      await pick(c, d.getByRole('combobox', { name: 'Paid by' }), 'Company account');
      await pick(c, d.getByRole('combobox', { name: 'Payment mode' }), { index: 1 });
      await c.hover(d.getByLabel('Paid on'));
      await sleep(300);
      await retype(c, d.getByLabel(/^Final amount/), '4200');
      await c.click(d.getByRole('button', { name: 'Mark as paid', exact: true }));
      await d.waitFor({ state: 'hidden', timeout: 15_000 });
      await settle(c);
    },
    async owes(c) {
      const h = c.page.getByRole('heading', { name: 'Who owes whom' });
      await scrollTo(c, h, 110);
      for (const col of ['Paid', 'Share', 'Net']) {
        await c.hover(c.page.getByRole('columnheader', { name: col, exact: true }).first());
        await sleep(450);
      }
    },
    async square(c) {
      await c.hover(c.page.getByText('To square up', { exact: true }));
      await sleep(500);
      await c.hover(c.page.getByText('To square up', { exact: true }).locator('xpath=following-sibling::*[1]'));
    },
    async settle(c) {
      await c.click(c.page.getByRole('button', { name: 'Mark all as reimbursed' }));
      await dialog(c).waitFor();
      await pointAt(c, dialog(c).getByRole('button', { name: 'Mark reimbursed' }));
      await sleep(1000);
      await cancel(c);
    },
  },
});
export default flow;
