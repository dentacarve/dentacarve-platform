import { freshCase, lead, pause, settle, sideNav } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** Cases page: tabs, search by patient reference, filters, open a case. */
const flow: WebFlow = {
  article: 'dentist-case-list-web',
  account: 'dentist',
  start: '/app',
  prepare: async () => {
    const c = await freshCase('IN_DESIGN');
    return { id: c.id, ref: c.reference, patient: c.patient };
  },
  steps: lead({
    async open(c) {
      await c.click(sideNav(c, '/app/cases'));
      await settle(c, /\/app\/cases/);
    },
    async tabs(c) {
      const tab = (k: string) => c.page.getByRole('tab', { name: new RegExp(`^${c.m(`portal.cases.filters.${k}`)}`) });
      await c.click(tab('review'));
      await pause(900);
      await c.click(tab('done'));
      await pause(900);
      await c.click(tab('active'));
    },
    async search(c) {
      await c.type(c.page.getByRole('searchbox', { name: c.m('portal.cases.searchLabel') }), c.vars.patient!);
      await pause(900);
      await c.hover(c.page.getByRole('link', { name: c.vars.ref!, exact: true }));
    },
    async filter(c) {
      // Clear the search so the filters have something to narrow.
      const search = c.page.getByRole('searchbox', { name: c.m('portal.cases.searchLabel') });
      await search.fill('');
      const type = c.page.getByRole('combobox', { name: c.m('portal.cases.caseType') });
      await c.click(type);
      await type.selectOption({ label: c.m('caseKit.caseTypes.CROWN') });
      await pause(800);
      const tier = c.page.getByRole('combobox', { name: c.m('portal.cases.turnaround') });
      await c.click(tier);
      await tier.selectOption({ label: c.m('caseKit.tiers.STANDARD') });
      await pause(600);
    },
    async 'open-case'(c) {
      await c.click(c.page.getByRole('link', { name: c.vars.ref!, exact: true }));
      await settle(c, new RegExp(`/app/cases/${c.vars.id}`));
    },
  }),
};
export default flow;
