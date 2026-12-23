import { forgetApiSession, HOWTO_CLINIC } from '../lib-admin';
import { afterRecording, api, dialog, nav, pick, reason, settle, throwawayClinic, adminFlow } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** Role change and suspension are done for real on the throwaway "Dr. Howto Demo" user, then undone. */
const flow: WebFlow = adminFlow({
  article: 'admin-users-web',
  account: 'admin',
  start: '/admin',
  async prepare() {
    const t = await throwawayClinic();
    await api('PATCH', `/admin/users/${t.userId}`, { body: { status: 'ACTIVE', reason: 'How-to video reset' } }).catch(() => undefined);
    afterRecording(async () => {
      await api('PATCH', `/admin/users/${t.userId}`, { body: { status: 'ACTIVE', reason: 'How-to video: undo demo suspension' } });
      await api('PUT', `/admin/users/${t.userId}/memberships`, {
        body: { organizationId: t.orgId, roleCode: 'ORG_OWNER', reason: 'How-to video: undo demo role change' },
      });
      forgetApiSession(HOWTO_CLINIC.email);
    });
    return {};
  },
  steps: {
    async open(c) {
      await nav(c, 'Users', /\/admin\/users/);
    },
    async find(c) {
      const search = c.page.getByRole('textbox', { name: 'Search' });
      await c.type(search, 'Demo');
      await settle(c, 400);
      await c.click(c.page.getByText('Staff only', { exact: true }));
      await settle(c, 900);
      await c.click(c.page.getByText('Staff only', { exact: true }));
      await search.fill('');
      await c.type(search, 'Howto');
      await settle(c, 500);
    },
    async badge(c) {
      const row = c.page.getByRole('row').filter({ hasText: 'Dr. Howto Demo' }).first();
      await c.click(row.getByRole('button', { name: /^Change role in/ }).first());
      await dialog(c).waitFor();
    },
    async role(c) {
      await pick(c, dialog(c).getByRole('combobox', { name: 'Role' }), /^Billing \(/);
      await reason(c, 'Moves to the billing desk');
      await c.click(dialog(c).getByRole('button', { name: 'Save role' }));
      await dialog(c).waitFor({ state: 'hidden', timeout: 15_000 });
      await settle(c);
    },
    async suspend(c) {
      const row = c.page.getByRole('row').filter({ hasText: 'Dr. Howto Demo' }).first();
      await c.click(row.getByRole('button', { name: 'Suspend' }));
      await dialog(c).waitFor();
      await reason(c, 'Left the clinic, access removed');
      await c.click(dialog(c).getByRole('button', { name: 'Suspend', exact: true }));
      await dialog(c).waitFor({ state: 'hidden', timeout: 15_000 });
      await settle(c);
      await sleep(300);
    },
  },
});
export default flow;
