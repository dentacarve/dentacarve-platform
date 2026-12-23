import { glide, lead, pause, settle, sideNav } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** Account → Team: invite by email with a role, then revoke the pending invite. */
const flow: WebFlow = {
  article: 'dentist-team-web',
  account: 'dentist',
  start: '/app',
  prepare: async () => ({ email: `asha.nurse.${Math.floor(Math.random() * 900 + 100)}@dentacarve.local` }),
  steps: lead({
    async open(c) {
      await c.click(sideNav(c, '/app/account'));
      await settle(c, /\/app\/account/);
      const h = c.page.getByRole('heading', { name: c.m('account.account.team'), exact: true });
      await glide(c, h, 0.2);
      await c.hover(h);
    },
    async invite(c) {
      await c.click(c.page.getByRole('button', { name: c.m('account.account.invite'), exact: true }));
      await c.page.getByRole('dialog').waitFor();
    },
    async contact(c) {
      const dlg = c.page.getByRole('dialog');
      await c.click(dlg.getByRole('radio', { name: c.m('account.common.email'), exact: true }));
      await c.type(dlg.locator('#invite-email'), c.vars.email!);
    },
    async role(c) {
      const role = c.page.getByRole('dialog').locator('#invite-role');
      await c.click(role);
      const values = await role.locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value));
      const pick = values.find((v) => /ASSIST|STAFF|MEMBER|NURSE/.test(v)) ?? values.find((v) => !/OWNER|ADMIN/.test(v)) ?? values[0]!;
      await role.selectOption(pick);
      await pause(400);
    },
    async send(c) {
      await c.click(c.page.getByRole('dialog').getByRole('button', { name: c.m('account.account.sendInvite') }));
      await c.page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 15_000 });
    },
    async 'change-role'(c) {
      // The demo clinic has no other member yet, so there is no role menu to open: show the list.
      const h = c.page.getByRole('heading', { name: c.m('account.account.team'), exact: true });
      await c.hover(c.page.locator('li').filter({ hasText: c.m('account.account.you') }).first());
      await pause(600);
      await c.hover(h);
    },
    async pending(c) {
      const h = c.page.getByRole('heading', { name: c.m('account.account.pendingInvites') });
      await c.hover(h);
      await pause(400);
      const row = c.page.locator('li').filter({ hasText: '@dentacarve.local' }).filter({ has: c.page.getByRole('button', { name: c.m('account.account.revoke') }) }).first();
      await c.click(row.getByRole('button', { name: c.m('account.account.revoke') }));
      await pause(900);
    },
  }),
};
export default flow;
