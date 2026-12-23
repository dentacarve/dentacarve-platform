import { adminFlow, cancel, dialog, nav, pick, pointAt, reason, retype } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** A new case type is filled in tab by tab; the final save is only pointed at, then cancelled. */
const flow: WebFlow = adminFlow({
  article: 'admin-case-types-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'Case types', /\/admin\/case-types/);
    },
    async new(c) {
      await c.hover(c.page.getByRole('button', { name: 'Edit' }).first());
      await sleep(400);
      await c.click(c.page.getByRole('button', { name: 'New case type' }));
      await dialog(c).waitFor();
    },
    async basics(c) {
      const d = dialog(c);
      await c.type(d.getByLabel('Name', { exact: true }), 'Temporary crown');
      const code = d.getByLabel('Code', { exact: true });
      if (!(await code.inputValue())) await c.type(code, 'TEMP_CROWN');
      await pick(c, d.getByRole('combobox', { name: 'Category' }), { index: 1 });
      await retype(c, d.getByLabel('Credit weight'), '0.5');
      await c.hover(d.getByLabel('Designer skill'));
    },
    async files(c) {
      const d = dialog(c);
      await c.click(d.getByRole('tab', { name: 'Required files' }));
      await c.click(d.getByRole('button', { name: 'Add file slot' }));
      await sleep(300);
      const labels = d.getByLabel('Label', { exact: true });
      await retype(c, labels.last(), 'Prep scan');
    },
    async rx(c) {
      const d = dialog(c);
      await c.click(d.getByRole('tab', { name: /^Rx form/ }));
      await c.click(d.getByRole('button', { name: 'Add field' }));
      await sleep(300);
      await retype(c, d.getByRole('textbox', { name: 'Field label' }).last(), 'Shade');
      await c.hover(d.getByText('Preview (what the customer sees)'));
    },
    async qc(c) {
      const d = dialog(c);
      await c.click(d.getByRole('tab', { name: 'QC checklist' }));
      await c.click(d.getByRole('button', { name: 'Add check' }));
      await sleep(300);
      await retype(c, d.getByRole('textbox', { name: 'Label' }).last(), 'Margins closed');
    },
    async translations(c) {
      const d = dialog(c);
      await c.click(d.getByRole('tab', { name: 'Translations' }));
      await sleep(300);
      for (const l of ['Français', 'Русский', 'العربية']) {
        const r = d.getByRole('radio', { name: l }).first();
        if (await r.count()) {
          await c.click(r);
          await sleep(300);
        }
      }
    },
    async save(c) {
      await c.click(dialog(c).getByRole('button', { name: 'Review & save' }));
      await sleep(600);
      const confirm = c.page.getByRole('dialog').filter({ hasText: 'Save case type' });
      if (await confirm.count()) {
        await reason(c, 'New case type for temporary crowns');
        await pointAt(c, confirm.getByRole('button', { name: 'Save case type' }));
        await sleep(1000);
        await cancel(c);
      }
      await sleep(300);
      const ed = c.page.getByRole('dialog');
      if (await ed.count()) await cancel(c);
    },
  },
});
export default flow;
