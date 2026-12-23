import type { WebFlow } from '../web/driver';
import { ACCOUNTS } from '../config';

const flow: WebFlow = {
  article: 'dentist-sign-in-web',
  account: null,
  start: '/',
  steps: {
    async open(c) {
      const link = c.page.getByRole('link', { name: c.m('common.cta.signIn') }).first();
      await c.click(link);
      await c.page.waitForURL(/\/login/);
    },
    async method(c) {
      await c.click(c.page.getByRole('radio', { name: c.m('auth.form.email') }));
    },
    async identifier(c) {
      await c.type(c.page.getByRole('textbox').first(), ACCOUNTS.dentist);
      await c.click(c.page.getByRole('button', { name: c.m('auth.form.sendCode') }));
    },
    async code(c) {
      // The dev server puts the code on the page (hidden on camera); type it like a user would.
      const box = c.page.locator('[data-dev-code]');
      await box.waitFor({ state: 'attached', timeout: 20_000 });
      const code = (await box.getAttribute('data-dev-code')) ?? '';
      const first = c.page.getByRole('textbox').first();
      await c.hover(first);
      await first.click();
      // The last digit submits the form: type it in the next step.
      await c.page.keyboard.type(code.slice(0, 5), { delay: 160 });
      c.vars.lastDigit = code.slice(5);
    },
    async verify(c) {
      await c.page.keyboard.type(c.vars.lastDigit ?? '', { delay: 160 });
      const btn = c.page.getByRole('button', { name: c.m('auth.form.verify') });
      if (await btn.isEnabled().catch(() => false)) await c.click(btn).catch(() => undefined);
      await c.page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30_000 });
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
    },
  },
};
export default flow;
