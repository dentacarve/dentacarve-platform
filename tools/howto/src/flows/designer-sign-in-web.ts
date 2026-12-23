import type { WebFlow } from '../web/driver';
import { ACCOUNTS } from '../config';
import { codeGap, resetLocale } from '../lib-designer';

const flow: WebFlow = {
  article: 'designer-sign-in-web',
  account: null,
  start: '/',
  async prepare() {
    await resetLocale();
    await codeGap(); // 30 s between two codes for the same account
    return {};
  },
  steps: {
    async open(c) {
      await c.click(c.page.getByRole('link', { name: c.m('common.cta.signIn') }).first());
      await c.page.waitForURL(/\/login/);
    },
    async method(c) {
      await c.hover(c.page.getByRole('radio', { name: c.m('auth.form.phone') }));
      await c.page.waitForTimeout(500);
      await c.click(c.page.getByRole('radio', { name: c.m('auth.form.email') }));
    },
    async identifier(c) {
      await c.type(c.page.getByRole('textbox').first(), ACCOUNTS.designer);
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
      await c.page.keyboard.type(code.slice(0, 5), { delay: 160 });
      c.vars.lastDigit = code.slice(5);
    },
    async verify(c) {
      await c.page.keyboard.type(c.vars.lastDigit ?? '', { delay: 160 });
      const btn = c.page.getByRole('button', { name: c.m('auth.form.verify') });
      if (await btn.isEnabled().catch(() => false)) await c.click(btn).catch(() => undefined);
      await c.page.waitForURL((u) => u.pathname.startsWith('/designer'), { timeout: 30_000 });
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
    },
  },
};
export default flow;
