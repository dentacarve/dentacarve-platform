import { api, lead, me, pause, settle, sideNav } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** Edit the profile name and save. The demo name is put back afterwards. */
const flow: WebFlow = {
  article: 'dentist-account-web',
  account: 'dentist',
  start: '/app',
  prepare: async () => ({ name: (await me()).name }),
  steps: lead({
    async open(c) {
      await c.click(sideNav(c, '/app/account'));
      await settle(c, /\/app\/account/);
    },
    async name(c) {
      const box = c.page.getByRole('textbox', { name: c.m('account.account.yourName') });
      // Clicking the middle of the wide field puts the cursor after the name.
      await c.type(box, ', BDS');
    },
    async country(c) {
      await c.hover(c.page.getByRole('combobox', { name: c.m('account.account.country'), exact: true }));
    },
    async save(c) {
      await c.click(c.page.getByRole('button', { name: c.m('account.account.saveProfile') }));
      await c.page.getByText(c.m('account.account.profileSaved')).first().waitFor({ timeout: 10_000 }).catch(() => undefined);
      await pause(1200);
      await api('PATCH', '/me', { body: { name: c.vars.name } });
    },
  }),
};
export default flow;
