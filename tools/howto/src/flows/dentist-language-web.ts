import { api, lead, me, pause, settle, sideNav } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/**
 * Change the website language from Account → Profile. The recording switches
 * to French (English when recording another language), then puts the demo
 * account's saved language back so nothing else changes.
 */
const flow: WebFlow = {
  article: 'dentist-language-web',
  account: 'dentist',
  start: '/app',
  prepare: async () => ({ saved: (await me()).locale ?? 'en' }),
  steps: lead({
    async account(c) {
      await c.click(sideNav(c, '/app/account'));
      await settle(c, /\/app\/account/);
    },
    async language(c) {
      await c.hover(c.page.getByRole('heading', { name: c.m('account.account.profile') }));
      await pause(400);
      await c.hover(c.page.getByText(c.m('account.account.language'), { exact: true }).first());
      await pause(300);
      await c.hover(c.page.getByRole('main').getByRole('combobox', { name: c.m('common.language.change') }));
    },
    async pick(c) {
      const select = c.page.getByRole('main').getByRole('combobox', { name: c.m('common.language.change') });
      await c.click(select);
      const to = c.locale === 'en' ? 'fr' : 'en';
      await select.selectOption(to);
      // The toast and the page come back in the new language.
      await c.page.getByRole('status').or(c.page.locator('[data-sonner-toast]')).first().waitFor({ timeout: 10_000 }).catch(() => undefined);
      await pause(1500);
      await api('PATCH', '/me', { body: { locale: c.vars.saved } });
    },
  }),
};
export default flow;
