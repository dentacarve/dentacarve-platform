import { cancel, dialog, nav, pick, pointAt, reason, settle, adminFlow } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/**
 * Walks through on the seeded freelancer (already a designer): the role and
 * designer dialogs are filled in, the final buttons only pointed at.
 */
const flow: WebFlow = adminFlow({
  article: 'admin-add-designer-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async users(c) {
      await nav(c, 'Users', /\/admin\/users/);
    },
    async search(c) {
      await c.type(c.page.getByRole('textbox', { name: 'Search' }), 'Arjun');
      await settle(c, 600);
    },
    async badge(c) {
      const row = c.page.getByRole('row').filter({ hasText: 'Arjun Freelancer' }).first();
      await c.click(row.getByRole('button', { name: /^Change role in/ }).first());
      await dialog(c).waitFor();
    },
    async role(c) {
      await pick(c, dialog(c).getByRole('combobox', { name: 'Role' }), /^Designer \(/);
      await sleep(500);
      await pick(c, dialog(c).getByRole('combobox', { name: 'Role' }), /^Freelance designer/);
    },
    async 'save-role'(c) {
      await reason(c, 'New freelance designer joining');
      await pointAt(c, dialog(c).getByRole('button', { name: 'Save role' }));
      await sleep(900);
      await cancel(c);
    },
    async designers(c) {
      await nav(c, 'Designers', /\/admin\/designers/);
      await c.hover(c.page.getByRole('row').filter({ hasText: 'Arjun Freelancer' }).first());
    },
    async edit(c) {
      const row = c.page.getByRole('row').filter({ hasText: 'Arjun Freelancer' });
      await c.click(row.getByRole('button', { name: 'Edit' }));
      await dialog(c).waitFor();
      for (const l of ['Skills', 'Shift start', 'Max active cases']) {
        await c.hover(dialog(c).getByLabel(l, { exact: true }));
        await sleep(500);
      }
      await reason(c, 'New freelance designer joining');
      await pointAt(c, dialog(c).getByRole('button', { name: 'Save', exact: true }));
      await sleep(800);
      await cancel(c);
    },
  },
});
export default flow;
