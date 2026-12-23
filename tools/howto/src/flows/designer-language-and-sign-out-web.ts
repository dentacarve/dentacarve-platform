import { rmSync } from 'node:fs';
import path from 'node:path';
import type { WebFlow } from '../web/driver';
import { label } from '../web/driver';
import { WORK } from '../config';
import { resetLocale, settle } from '../lib-designer';

/** The video switches to another language: French, or English when recording in French/Arabic/Russian. */
const other = (l: string) => (l === 'en' ? 'fr' : 'en') as 'en' | 'fr';

const flow: WebFlow = {
  article: 'designer-language-and-sign-out-web',
  account: 'designer',
  start: '/designer',
  async prepare() {
    await resetLocale();
    await settle();
    return {};
  },
  steps: {
    async language(c) {
      await c.page.getByRole('heading', { name: c.m('designer.queue.title') }).waitFor();
      await c.hover(c.page.getByRole('combobox', { name: c.m('common.language.change') }));
    },
    async pick(c) {
      const select = c.page.getByRole('combobox', { name: c.m('common.language.change') });
      await c.click(select);
      await c.page.keyboard.press('Escape');
      const to = other(c.locale);
      await select.selectOption(to);
      await c.page
        .getByRole('heading', { name: label(to, 'designer.queue.title') })
        .waitFor({ timeout: 20_000 });
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
    },
    async avatar(c) {
      const to = other(c.locale);
      await c.click(c.page.getByRole('button', { name: label(to, 'common.shell.accountMenu', { name: 'Demo Designer' }) }));
    },
    async signout(c) {
      const to = other(c.locale);
      await c.click(c.page.getByRole('menuitem', { name: label(to, 'common.shell.signOut') }));
      await c.page.waitForURL(/\/login/, { timeout: 20_000 });
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
      // This web session is signed out now: the next video signs in again.
      rmSync(path.join(WORK, 'web-sessions', 'designer.json'), { force: true });
      await resetLocale();
    },
  },
};
export default flow;
