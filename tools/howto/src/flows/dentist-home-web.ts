import { freshCase, inRecordingLocale, glide, lead, pause } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

/** Dashboard tour: KPI tiles, "Needs your attention", recent cases, recent activity. */
const flow: WebFlow = {
  article: 'dentist-home-web',
  account: 'dentist',
  start: '/app',
  // A fresh design to approve, so "Needs your attention" has a current case at the top.
  prepare: async () => {
    const c = await inRecordingLocale(() => freshCase('PREVIEW_READY'));
    return { id: c.id, ref: c.reference };
  },
  steps: lead({
    async tiles(c) {
      const tiles = [
        c.m('portal.dashboard.activeCases'),
        c.m('portal.dashboard.awaitingApproval'),
        c.m('portal.dashboard.avgTurnaround'),
        c.m('portal.dashboard.creditsLeft'),
      ];
      for (const t of tiles) {
        await c.hover(c.page.getByText(t, { exact: true }).first());
        await pause(650);
      }
    },
    async attention(c) {
      await glide(c, c.page.getByRole('heading', { name: c.m('portal.dashboard.needsAttention') }), 0.12);
      const row = c.page.getByRole('listitem').filter({ hasText: c.vars.ref! });
      await c.hover(row.getByText(c.vars.ref!, { exact: false }).first());
      await pause(500);
      await c.hover(row.getByRole('link', { name: c.m('portal.dashboard.actions.review.cta') }));
    },
    async recent(c) {
      await glide(c, c.page.getByRole('heading', { name: c.m('portal.dashboard.recentCases') }), 0.15);
      await c.hover(c.page.getByRole('table').getByRole('row').nth(1));
      await pause(600);
      await c.click(c.page.getByRole('link', { name: c.m('portal.dashboard.viewAll'), exact: true }));
      await c.page.waitForURL(/\/app\/cases(\?|$)/);
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
    },
    async activity(c) {
      await c.page.goBack();
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
      const h = c.page.getByRole('heading', { name: c.m('portal.dashboard.recentActivity') });
      await glide(c, h, 0.15);
      await c.hover(h);
      await pause(500);
      await c.hover(c.page.getByRole('link', { name: c.m('portal.dashboard.allAlerts'), exact: true }));
    },
  }),
};
export default flow;
