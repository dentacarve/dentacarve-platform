import { afterRecording, api, dialog, nav, pick, reason, settle, throwawayClinic, adminFlow } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/** Gives 5 bonus credits to the throwaway "Howto Demo Clinic" (taken back after recording). */
const flow: WebFlow = adminFlow({
  article: 'admin-adjust-credits-web',
  account: 'admin',
  start: '/admin',
  async prepare() {
    const t = await throwawayClinic();
    // Take the demo credits back afterwards, so payment demos on this clinic still need paying.
    afterRecording(() =>
      api('POST', `/admin/orgs/${t.orgId}/credits/adjust`, {
        idem: true,
        body: { amountCenti: -500, reason: 'How-to video: remove demo credits', isBonus: true, idempotencyKey: `howto-${Date.now()}` },
      }),
    );
    return {};
  },
  steps: {
    async open(c) {
      await nav(c, 'Plans & credits', /\/admin\/plans/);
    },
    async adjust(c) {
      await c.click(c.page.getByRole('button', { name: 'Adjust credits' }));
      await dialog(c).waitFor();
    },
    async customer(c) {
      await pick(c, dialog(c).getByRole('combobox', { name: 'Customer' }), 'Howto Demo Clinic');
    },
    async credits(c) {
      await c.type(dialog(c).getByLabel('Credits (+/−)'), '5');
    },
    async options(c) {
      const exp = dialog(c).getByLabel('Expires');
      await c.hover(exp);
      await exp.fill('2027-06-30');
      await sleep(400);
      await c.click(dialog(c).getByText('Bonus credits (not paid for)', { exact: true }));
    },
    async apply(c) {
      await reason(c, 'Goodwill credits after a late delivery');
      await c.click(dialog(c).getByRole('button', { name: 'Apply', exact: true }));
      await dialog(c).waitFor({ state: 'hidden', timeout: 15_000 });
      await settle(c);
    },
  },
});
export default flow;
