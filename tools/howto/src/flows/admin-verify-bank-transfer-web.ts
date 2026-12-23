import { demoCase } from '../fixtures';
import { api, cancel, dialog, nav, pointAt, reason, settle, adminFlow } from '../lib-admin';
import { throwawayClinic } from '../lib-admin';
import { bankTransfer, PAYGO_DENTIST } from '../lib-cases';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/**
 * Verifies a transfer on a fresh demo case. The reject step is shown on a
 * seeded transfer and only pointed at (Cancel), so nothing else changes.
 */
const flow: WebFlow = adminFlow({
  article: 'admin-verify-bank-transfer-web',
  account: 'admin',
  start: '/admin',
  async prepare() {
    await throwawayClinic();
    const k = await demoCase('AWAITING_PAYMENT', { patient: 'DEMO-BANK', dentist: PAYGO_DENTIST });
    const utr = `HOWTO${String(Date.now()).slice(-9)}`;
    const { paymentId } = await bankTransfer(k.id, utr);
    const p = await api<{ amountMinor: number }>('GET', `/payments/${paymentId}`, { email: PAYGO_DENTIST });
    return { ref: k.reference, utr, amount: String(p.amountMinor / 100) };
  },
  steps: {
    async open(c) {
      await nav(c, 'Payments', /\/admin\/payments/);
      await c.click(c.page.getByRole('radio', { name: 'Bank transfers to verify' }));
      await settle(c, 400);
    },
    async review(c) {
      const row = c.page.getByRole('row').filter({ hasText: c.vars.utr! });
      await c.click(row.getByRole('button', { name: 'Review' }));
      await settle(c, 500);
    },
    async compare(c) {
      const main = c.page.locator('main');
      await c.hover(main.getByText('Expected', { exact: true }).first());
      await sleep(700);
      await c.hover(main.getByRole('definition').filter({ hasText: c.vars.utr! }).first());
    },
    async amount(c) {
      await c.type(c.page.getByLabel(/^Amount received/), c.vars.amount!);
    },
    async verify(c) {
      await c.click(c.page.getByRole('button', { name: 'Verify', exact: true }));
      await dialog(c).waitFor();
      await reason(c, 'UTR and amount match the bank statement');
      await c.click(dialog(c).getByRole('button', { name: 'Verify payment' }));
      await dialog(c).waitFor({ state: 'hidden', timeout: 15_000 });
      await settle(c);
    },
    async reject(c) {
      const row = c.page.getByRole('row').filter({ hasText: 'DEMO-PAYMENT-VERIFICATION' });
      await c.click(row.getByRole('button', { name: 'Review' }));
      await settle(c, 400);
      await c.click(c.page.getByRole('button', { name: 'Reject', exact: true }));
      await dialog(c).waitFor();
      await reason(c, 'No credit on our statement for this UTR yet');
      await pointAt(c, dialog(c).getByRole('button', { name: 'Reject', exact: true }));
      await sleep(900);
      await cancel(c);
    },
  },
});
export default flow;
