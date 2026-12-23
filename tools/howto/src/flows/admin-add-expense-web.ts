import { afterRecording, DEMO_EXPENSE_NOTE, dialog, nav, pick, purgeDemoExpenses, scrollTo, settle, adminFlow } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** Adds a clearly-marked demo expense; it is deleted again as soon as the recording ends. */
const flow: WebFlow = adminFlow({
  article: 'admin-add-expense-web',
  account: 'admin',
  start: '/admin',
  async prepare() {
    await purgeDemoExpenses();
    afterRecording(async () => console.log(`removed demo expenses: ${(await purgeDemoExpenses()).join(', ') || 'none'}`));
    return {};
  },
  steps: {
    async open(c) {
      await nav(c, 'Expenses', /\/admin\/expenses/);
    },
    async add(c) {
      await c.click(c.page.getByRole('button', { name: 'Add expense' }).first());
      await dialog(c).waitFor();
    },
    async status(c) {
      await c.click(dialog(c).getByRole('radio', { name: 'Pending (not paid yet)' }));
      await sleep(500);
      await c.click(dialog(c).getByRole('radio', { name: 'Paid', exact: true }));
    },
    async details(c) {
      const d = dialog(c);
      const date = d.getByLabel('Date', { exact: true });
      await c.hover(date);
      await date.fill(new Date().toISOString().slice(0, 10));
      await pick(c, d.getByRole('combobox', { name: 'Category' }), 'Software & subscriptions');
      await c.type(d.getByLabel('Item', { exact: true }), 'Demo: CAD software trial');
      await c.type(d.getByLabel('Vendor / detail'), 'Demo vendor');
      await c.type(d.getByLabel('Amount', { exact: true }), '500');
    },
    async payer(c) {
      const d = dialog(c);
      await pick(c, d.getByRole('combobox', { name: 'Paid by' }), 'Company account');
      await pick(c, d.getByRole('combobox', { name: 'Payment mode' }), { index: 1 });
    },
    async receipt(c) {
      const d = dialog(c);
      await c.hover(d.getByText('Attach receipt…'));
      await sleep(500);
      await c.type(d.getByLabel('Notes'), DEMO_EXPENSE_NOTE);
    },
    async reimburse(c) {
      const box = dialog(c).getByText(/^Reimbursable: paid personally/);
      await c.hover(box);
      await sleep(400);
      // Paid from the company account: nothing to pay back, so it stays unticked.
      if (await dialog(c).getByRole('checkbox').first().isChecked()) await c.click(box);
    },
    async save(c) {
      await c.click(dialog(c).getByRole('button', { name: 'Add expense', exact: true }));
      await dialog(c).waitFor({ state: 'hidden', timeout: 15_000 });
      await settle(c);
      const row = c.page.getByRole('row').filter({ hasText: 'Demo: CAD software trial' }).first();
      await scrollTo(c, c.page.getByRole('heading', { name: 'All expenses' }), 120);
      await c.hover(row);
    },
  },
});
export default flow;
