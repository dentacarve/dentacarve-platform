import { demoCase } from '../fixtures';
import { dialog, pick, reason, settle, adminFlow } from '../lib-admin';
import { openFromList } from '../lib-cases';
import type { WebFlow } from '../web/driver';

const flow: WebFlow = adminFlow({
  article: 'admin-force-transition-web',
  account: 'admin',
  start: '/admin/cases',
  async prepare() {
    const k = await demoCase('ASSIGNED', { patient: 'DEMO-FORCE' });
    return { ref: k.reference };
  },
  steps: {
    async open(c) {
      await openFromList(c, c.vars.ref!);
    },
    async force(c) {
      await c.click(c.page.getByRole('button', { name: 'Force transition' }));
      await dialog(c).waitFor();
    },
    async 'move-to'(c) {
      await pick(c, dialog(c).getByRole('combobox', { name: 'Move to' }), 'Cancelled');
    },
    async confirm(c) {
      await reason(c, 'Customer asked by phone to cancel');
      await c.click(dialog(c).getByRole('button', { name: 'Force transition', exact: true }));
      await dialog(c).waitFor({ state: 'hidden', timeout: 15_000 });
      await settle(c);
    },
  },
});
export default flow;
