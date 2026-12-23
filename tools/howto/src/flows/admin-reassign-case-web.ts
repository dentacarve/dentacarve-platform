import { demoCase } from '../fixtures';
import { dialog, pick, reason, settle, adminFlow } from '../lib-admin';
import { openFromList } from '../lib-cases';
import type { WebFlow } from '../web/driver';

const flow: WebFlow = adminFlow({
  article: 'admin-reassign-case-web',
  account: 'admin',
  start: '/admin/cases',
  async prepare() {
    const k = await demoCase('ASSIGNED', { patient: 'DEMO-REASSIGN' });
    return { ref: k.reference };
  },
  steps: {
    async open(c) {
      await openFromList(c, c.vars.ref!);
    },
    async reassign(c) {
      await c.click(c.page.getByRole('button', { name: 'Reassign' }));
      await dialog(c).waitFor();
    },
    async designer(c) {
      await pick(c, dialog(c).getByRole('combobox', { name: 'Designer' }), /^Priya Designer/);
    },
    async reason(c) {
      await reason(c, 'Demo Designer is on leave today');
      await c.click(dialog(c).getByRole('button', { name: 'Reassign', exact: true }));
      await dialog(c).waitFor({ state: 'hidden', timeout: 15_000 });
      await settle(c);
    },
  },
});
export default flow;
