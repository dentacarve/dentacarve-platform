import { afterRecording, api, dialog, forgetApiSession, HOWTO_CLINIC, nav, reason, settle, throwawayClinic, adminFlow } from '../lib-admin';
import type { WebFlow } from '../web/driver';

/** Suspends and reactivates the throwaway "Howto Demo Clinic" (ends active, as it started). */
const flow: WebFlow = adminFlow({
  article: 'admin-customers-web',
  account: 'admin',
  start: '/admin',
  async prepare() {
    const t = await throwawayClinic();
    await api('PATCH', `/admin/orgs/${t.orgId}`, { body: { status: 'ACTIVE', reason: 'How-to video reset' } }).catch(() => undefined);
    // Suspending signs the clinic's members out: drop its cached API sign-in afterwards.
    afterRecording(async () => forgetApiSession(HOWTO_CLINIC.email));
    return {};
  },
  steps: {
    async open(c) {
      await nav(c, 'Customers', /\/admin\/orgs/);
    },
    async search(c) {
      await c.type(c.page.getByRole('textbox', { name: 'Search' }), 'Howto');
      await settle(c, 600);
    },
    async suspend(c) {
      const row = c.page.getByRole('row').filter({ hasText: 'Howto Demo Clinic' }).first();
      await c.click(row.getByRole('button', { name: 'Suspend' }));
      await dialog(c).waitFor();
    },
    async confirm(c) {
      await reason(c, 'Unpaid invoices, on hold until settled');
      await c.click(dialog(c).getByRole('button', { name: 'Suspend', exact: true }));
      await dialog(c).waitFor({ state: 'hidden', timeout: 15_000 });
      await settle(c);
    },
    async reactivate(c) {
      const row = c.page.getByRole('row').filter({ hasText: 'Howto Demo Clinic' }).first();
      await c.click(row.getByRole('button', { name: 'Reactivate' }));
      await dialog(c).waitFor();
      await reason(c, 'Invoices settled, access back');
      await c.click(dialog(c).getByRole('button', { name: 'Reactivate', exact: true }));
      await dialog(c).waitFor({ state: 'hidden', timeout: 15_000 });
      await settle(c);
    },
  },
});
export default flow;
