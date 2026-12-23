import { adminFlow, cancel, dialog, nav, pick, pointAt, reason, retype, scrollTo } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** Edits are typed into the Express tier and cancelled: the live tiers are not changed. */
const flow: WebFlow = adminFlow({
  article: 'admin-tiers-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'Turnaround tiers', /\/admin\/tiers/);
    },
    async edit(c) {
      await c.hover(c.page.getByRole('button', { name: 'New tier' }));
      await sleep(400);
      const row = c.page.getByRole('row').filter({ hasText: 'Express' }).first();
      await c.click(row.getByRole('button', { name: 'Edit' }));
      await dialog(c).waitFor();
    },
    async hours(c) {
      await retype(c, dialog(c).getByLabel('Turnaround (hours)'), '6');
      await c.hover(dialog(c).getByRole('combobox', { name: 'Calendar' }));
    },
    async capacity(c) {
      await retype(c, dialog(c).getByLabel('Daily capacity'), '40');
      await c.hover(dialog(c).getByRole('combobox', { name: 'When full' }));
    },
    async price(c) {
      await retype(c, dialog(c).getByLabel('Price multiplier'), '1.6');
    },
    async save(c) {
      await c.hover(dialog(c).getByLabel('Time zone'));
      await sleep(400);
      const tr = dialog(c).getByText(/^Translations/).first();
      if (await tr.count()) {
        await scrollTo(c, tr, 300).catch(() => undefined);
        await c.hover(tr);
      }
      await reason(c, 'Express is now 6 hours');
      await pointAt(c, dialog(c).getByRole('button', { name: 'Save tier' }));
      await sleep(1000);
      await cancel(c);
    },
  },
});
export default flow;
