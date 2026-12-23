import { cancel, dialog, nav, pointAt, reason, retype, adminFlow } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** Shows the whole edit form on a seeded designer; the final Save is only pointed at (Cancel closes it). */
const flow: WebFlow = adminFlow({
  article: 'admin-designer-settings-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'Designers', /\/admin\/designers/);
    },
    async edit(c) {
      const row = c.page.getByRole('row').filter({ hasText: 'Arjun Freelancer' });
      await c.click(row.getByRole('button', { name: 'Edit' }));
      await dialog(c).waitFor();
    },
    async skills(c) {
      const f = dialog(c).getByLabel('Skills');
      await c.hover(f);
      await f.click();
      await f.press('End');
      // App bug: a typed comma is dropped at once (designers.tsx:167-172 re-joins the
      // split list), so send ", I" as one input and type the rest.
      await c.page.keyboard.insertText(', I');
      await f.pressSequentially('MPLANT', { delay: 70 });
    },
    async shift(c) {
      for (const l of ['Shift start', 'Shift end', 'Time zone']) {
        await c.hover(dialog(c).getByLabel(l, { exact: true }));
        await sleep(600);
      }
    },
    async capacity(c) {
      await retype(c, dialog(c).getByLabel('Max active cases'), '3');
      await sleep(300);
      await retype(c, dialog(c).getByLabel('Cases per day'), '5');
    },
    async pay(c) {
      await retype(c, dialog(c).getByLabel('Rate per credit'), '320');
      await sleep(300);
      await c.hover(dialog(c).getByText('Freelancer', { exact: true }));
    },
    async active(c) {
      await c.hover(dialog(c).getByText('Active (receives cases)', { exact: true }));
    },
    async save(c) {
      await reason(c, 'Arjun can take implant cases now');
      await pointAt(c, dialog(c).getByRole('button', { name: 'Save', exact: true }));
      await sleep(1200);
      await cancel(c);
    },
  },
});
export default flow;
