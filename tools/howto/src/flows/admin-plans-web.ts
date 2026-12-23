import { adminFlow, cancel, dialog, nav, pick, pointAt, reason, retype, scrollTo } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** A new plan is filled in; "Save plan" is only pointed at, then cancelled. */
const flow: WebFlow = adminFlow({
  article: 'admin-plans-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'Plans & credits', /\/admin\/plans/);
    },
    async new(c) {
      await c.hover(c.page.getByRole('button', { name: 'Edit plan' }).first());
      await sleep(400);
      await c.click(c.page.getByRole('button', { name: 'New plan' }));
      await dialog(c).waitFor();
    },
    async basics(c) {
      const d = dialog(c);
      await c.type(d.locator('#p-name'), 'Clinic Plus');
      await c.type(d.locator('#p-code'), 'CLINIC_PLUS');
      await pick(c, d.getByRole('combobox', { name: 'Duration' }), { index: 0 });
      await retype(c, d.getByLabel('Discount on every case (%)'), '10');
    },
    async price(c) {
      const d = dialog(c);
      await pick(c, d.getByRole('combobox', { name: 'Primary currency' }), 'INR');
      await retype(c, d.getByLabel(/^Price \(INR\)/), '15000');
      const usd = d.getByRole('button', { name: 'USD', exact: true });
      if (await usd.count()) {
        await c.click(usd);
        await retype(c, d.getByLabel(/^Price \(USD\)/), '180');
      }
    },
    async credits(c) {
      const d = dialog(c);
      await retype(c, d.getByLabel('Credits included'), '20');
      await retype(c, d.getByLabel('Overage per credit'), '900');
      await retype(c, d.getByLabel('Rollover periods'), '1');
    },
    async perks(c) {
      const d = dialog(c);
      const perks = d.locator('#p-perks');
      await c.type(perks, 'Priority support');
      // App bug: a typed Enter is dropped at once (plans.tsx:374 filters the empty
      // last line), so send the line break with the next letter.
      await c.page.keyboard.insertText('\nF');
      await perks.pressSequentially('ree remakes within 30 days', { delay: 50 });
      const tr = d.getByText(/^Translations/).first();
      if (await tr.count()) await c.hover(tr);
    },
    async flags(c) {
      const d = dialog(c);
      await scrollTo(c, d.getByText('Private (offered to one customer)'), 400).catch(() => undefined);
      await c.hover(d.getByText('Private (offered to one customer)'));
      await sleep(500);
      await c.hover(d.getByText('Active', { exact: true }));
    },
    async save(c) {
      await reason(c, 'New mid-size plan for busy clinics');
      await pointAt(c, dialog(c).getByRole('button', { name: 'Save plan' }));
      await sleep(1000);
      await cancel(c);
    },
  },
});
export default flow;
