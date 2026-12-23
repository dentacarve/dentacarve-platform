import { adminFlow, nav, pick, retype, saveButNotReally, scrollTo } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** Both sections are edited and then discarded: nothing is saved, nothing is sent. */
const flow: WebFlow = adminFlow({
  article: 'admin-whatsapp-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'WhatsApp', /\/admin\/whatsapp/);
    },
    async event(c) {
      await scrollTo(c, c.page.getByRole('heading', { name: 'Template messages' }), 120);
      await pick(c, c.page.getByRole('combobox', { name: 'Event to add' }), { index: 1 });
      await c.click(c.page.getByRole('button', { name: 'Add', exact: true }));
      await sleep(400);
    },
    async template(c) {
      const names = c.page.getByRole('textbox', { name: / template name$/ });
      const langs = c.page.getByRole('textbox', { name: / language$/ });
      const last = (await names.count()) - 1;
      await c.type(names.nth(last), 'design_approved');
      await retype(c, langs.nth(last), 'en');
      const sw = c.page.getByRole('switch', { name: /^Send .* on WhatsApp$/ }).nth(last);
      if (!(await sw.isChecked())) await c.click(sw);
      else await c.hover(sw);
    },
    async 'save-templates'(c) {
      await saveButNotReally(c, 'Save templates', 'Tell dentists on WhatsApp when a design is approved');
    },
    async intake(c) {
      await scrollTo(c, c.page.getByRole('heading', { name: 'Scan intake' }), 120);
      await c.hover(c.page.getByRole('switch', { name: 'WhatsApp intake enabled' }));
    },
    async defaults(c) {
      await pick(c, c.page.getByRole('combobox', { name: 'Case type when the note names none' }), { index: 1 });
      await pick(c, c.page.getByRole('combobox', { name: 'Turnaround when the note names none' }), { index: 1 });
    },
    async 'save-intake'(c) {
      await saveButNotReally(c, 'Save intake', 'Default case type and turnaround for notes');
    },
  },
});
export default flow;
