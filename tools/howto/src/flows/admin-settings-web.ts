import { adminFlow, cancel, dialog, nav, pointAt, reason, retype, settle } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** Edits whatsapp.intake in the dialog; "Save setting" and "Reset" are only pointed at. */
const KEY = 'whatsapp.intake';
const flow: WebFlow = adminFlow({
  article: 'admin-settings-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'Config centre', /\/admin\/config/);
    },
    async search(c) {
      await c.type(c.page.getByRole('textbox', { name: 'Search settings' }), 'whatsapp');
      await settle(c, 500);
    },
    async edit(c) {
      const row = c.page.getByRole('row').filter({ hasText: KEY }).first();
      await c.click(row.getByRole('button', { name: 'Edit' }));
      await c.page.getByRole('dialog').waitFor();
    },
    async scope(c) {
      const d = c.page.getByRole('dialog').first();
      const s = d.getByRole('combobox', { name: 'Scope' });
      await c.hover(s);
      await sleep(500);
      await c.hover(d.getByLabel('Scope id'));
    },
    async value(c) {
      const d = c.page.getByRole('dialog').first();
      const num = d.getByRole('spinbutton').first();
      if (await num.count()) await retype(c, num, '20');
      else await c.hover(d.getByRole('textbox').nth(1));
    },
    async save(c) {
      const d = c.page.getByRole('dialog').first();
      await c.click(d.getByRole('button', { name: 'Save', exact: true }));
      await dialog(c).getByLabel(/Reason/).waitFor();
      await reason(c, 'Fewer messages per sender per hour');
      await pointAt(c, dialog(c).getByRole('button', { name: 'Save setting' }));
      await sleep(1000);
      await cancel(c);
    },
    async reset(c) {
      const d = c.page.getByRole('dialog').first();
      const discard = d.getByRole('button', { name: 'Discard' });
      if (await discard.isEnabled().catch(() => false)) await discard.click();
      await c.click(d.getByRole('button', { name: 'Reset to default' }));
      await dialog(c).getByLabel(/Reason/).waitFor();
      await reason(c, 'Back to the standard intake rules');
      await pointAt(c, dialog(c).getByRole('button', { name: 'Reset', exact: true }));
      await sleep(900);
      await cancel(c);
    },
  },
});
export default flow;
