import { nav, pick, settle, adminFlow } from '../lib-admin';
import type { WebFlow } from '../web/driver';

const flow: WebFlow = adminFlow({
  article: 'admin-invoices-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'Invoices', /\/admin\/invoices/);
    },
    async status(c) {
      await pick(c, c.page.getByRole('combobox', { name: 'Status' }), 'Issued');
      await settle(c, 700);
      await pick(c, c.page.getByRole('combobox', { name: 'Status' }), 'Paid');
      await settle(c, 400);
    },
    async download(c) {
      c.page.context().on('page', (p) => void p.close().catch(() => undefined));
      await c.click(c.page.getByRole('button', { name: /^Download .* PDF$/ }).first());
      await settle(c, 400);
    },
  },
});
export default flow;
