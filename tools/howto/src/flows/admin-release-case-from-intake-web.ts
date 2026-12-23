import { demoCase } from '../fixtures';
import { dialog, nav, pick, reason, scrollTo, settle, sql, adminFlow } from '../lib-admin';
import { openFromList } from '../lib-cases';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/**
 * "Human intake review" is switched off in the live workflow, so no case can
 * reach Intake review on its own. Prepare parks a fresh demo case there.
 */
const flow: WebFlow = adminFlow({
  article: 'admin-release-case-from-intake-web',
  account: 'admin',
  start: '/admin',
  async prepare() {
    // Reuse a demo case left in Intake review by an earlier (failed) take.
    const left = sql(`select id||'|'||reference from "Case" where status='INTAKE_REVIEW' and reference like 'DF-%' order by "createdAt" desc limit 1`);
    if (left) {
      const [id, ref] = left.split('|');
      return { ref: ref!, id: id! };
    }
    const k = await demoCase('READY_FOR_ASSIGNMENT', { patient: 'DEMO-INTAKE' });
    sql(`update "Case" set status='INTAKE_REVIEW', "assignedDesignerId"=null where id='${k.id}'`);
    return { ref: k.reference, id: k.id };
  },
  steps: {
    async filter(c) {
      await nav(c, 'Cases', /\/admin\/cases$/);
      await pick(c, c.page.getByRole('combobox', { name: 'Status' }), 'Intake review');
      await settle(c);
    },
    async open(c) {
      // App bug: the admin case list only holds designer-queue statuses, so an
      // Intake review case never appears there. Open the case page directly.
      const row = c.page.getByRole('row').filter({ hasText: c.vars.ref! });
      if (await row.count()) await openFromList(c, c.vars.ref!, false);
      else {
        await c.hover(c.page.locator('main').getByText(/No cases|Nothing|No .* match/i).first()).catch(() => undefined);
        await c.page.goto(new URL(`/admin/cases/${c.vars.id}`, c.page.url()).toString());
        await settle(c);
      }
    },
    async check(c) {
      await c.hover(c.page.getByRole('heading', { name: 'Rx', exact: true }));
      await sleep(700);
      await c.hover(c.page.getByRole('heading', { name: 'Teeth', exact: true }));
      await sleep(700);
      const files = c.page.getByRole('heading', { name: 'Files', exact: true });
      await scrollTo(c, files, 140);
      await c.hover(files);
    },
    async force(c) {
      await c.page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
      await sleep(600);
      await c.click(c.page.getByRole('button', { name: 'Force transition' }));
      await dialog(c).waitFor();
    },
    async 'move-to'(c) {
      await pick(c, dialog(c).getByRole('combobox', { name: 'Move to' }), 'Ready for assignment');
    },
    async confirm(c) {
      await reason(c, 'Rx and scans checked, all complete');
      await c.click(dialog(c).getByRole('button', { name: 'Force transition', exact: true }));
      await dialog(c).waitFor({ state: 'hidden', timeout: 15_000 });
      await settle(c);
    },
  },
});
export default flow;
