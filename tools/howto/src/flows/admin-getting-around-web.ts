import { ACCOUNTS } from '../config';
import { cancel, dialog, nav, pointAt, reason, scrollTo, settle, sideLink, adminFlow } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

const flow: WebFlow = adminFlow({
  article: 'admin-getting-around-web',
  account: null,
  start: '/',
  steps: {
    async 'sign-in'(c) {
      await c.click(c.page.getByRole('link', { name: c.m('common.cta.signIn') }).first());
      await c.page.waitForURL(/\/login/);
      await c.click(c.page.getByRole('radio', { name: c.m('auth.form.email') }));
      await c.type(c.page.getByRole('textbox').first(), ACCOUNTS.admin);
      await c.click(c.page.getByRole('button', { name: c.m('auth.form.sendCode') }));
      const box = c.page.locator('[data-dev-code]');
      await box.waitFor({ state: 'attached', timeout: 20_000 });
      const code = (await box.getAttribute('data-dev-code')) ?? '';
      const first = c.page.getByRole('textbox').first();
      await c.hover(first);
      await first.click();
      await c.page.keyboard.type(code, { delay: 140 });
      const btn = c.page.getByRole('button', { name: c.m('auth.form.verify') });
      if (await btn.isEnabled().catch(() => false)) await c.click(btn).catch(() => undefined);
      await c.page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30_000 });
      await settle(c);
    },
    async open(c) {
      if (new URL(c.page.url()).pathname !== '/admin') {
        await c.page.goto(new URL('/admin', c.page.url()).toString());
      }
      await settle(c);
      await c.hover(c.page.getByRole('heading', { name: 'Overview', level: 1 }));
    },
    async sidebar(c) {
      const aside = c.page.locator('aside').filter({ visible: true }).first();
      for (const g of ['Operations', 'Finance', 'Configuration', 'People', 'Governance']) {
        const h = aside.getByText(g, { exact: true }).first();
        await c.show(h);
        await sleep(450);
      }
    },
    async roles(c) {
      await c.show(sideLink(c, 'Overview'));
      await sleep(300);
      for (const n of ['Cases', 'Payments', 'Config centre']) {
        await c.hover(sideLink(c, n));
        await sleep(400);
      }
      await c.hover(c.page.getByRole('button', { name: /Account menu for/ }));
    },
    async reason(c) {
      await nav(c, 'Designers', /\/admin\/designers/);
      const row = c.page.getByRole('row').filter({ hasText: 'Arjun Freelancer' });
      await c.click(row.getByRole('button', { name: 'Edit' }));
      await dialog(c).waitFor();
      await scrollTo(c, dialog(c).getByLabel(/Reason/), 400).catch(() => undefined);
      await reason(c, 'Customer asked by phone to change shift');
      await pointAt(c, dialog(c).getByRole('button', { name: 'Save', exact: true }));
      await sleep(900);
      await cancel(c);
    },
  },
});
export default flow;
