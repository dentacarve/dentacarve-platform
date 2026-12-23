import type { WebFlow } from '../web/driver';
import { designerCase, resetLocale, scrollTo, uploadCard, settle } from '../lib-designer';

/** Overview: one case from the designer's side, shown on the real screens. */
const flow: WebFlow = {
  article: 'designer-how-it-works-web',
  account: 'designer',
  start: '/designer',
  async prepare() {
    await resetLocale();
    const c = await designerCase('ASSIGNED');
    await settle();
    return { id: c.id, ref: c.reference };
  },
  steps: {
    async arrive(c) {
      const row = c.page.getByRole('row').filter({ hasText: c.vars.ref! });
      await row.waitFor();
      await scrollTo(c, row, 360);
      await c.hover(row.getByText(c.vars.ref!));
      await c.page.waitForTimeout(600);
      await c.hover(row.getByText(c.m('designer.queue.statusAssigned')));
    },
    async open(c) {
      const row = c.page.getByRole('row').filter({ hasText: c.vars.ref! });
      await c.click(row.getByRole('link', { name: c.m('designer.common.open') }));
      await c.page.waitForURL(/\/designer\/cases\//);
      await c.page.getByText(c.m('designer.workbench.identityHidden')).waitFor();
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
      await c.hover(c.page.locator('main .bg-warning-bg').first());
    },
    async brief(c) {
      await c.hover(c.page.getByRole('heading', { name: c.m('designer.brief.fromDoctor') }));
      await c.page.waitForTimeout(700);
      const rx = c.page.getByRole('heading', { name: c.m('designer.brief.rx'), exact: true });
      await scrollTo(c, rx, 260);
      await c.hover(rx);
      await c.page.waitForTimeout(700);
      await c.hover(c.page.getByRole('heading', { name: c.m('designer.workbench.toothChart') }));
    },
    async design(c) {
      const scans = c.page.getByRole('heading', { name: c.m('designer.brief.scans', { n: 3 }) });
      await scrollTo(c, scans, 260);
      await c.hover(c.page.getByRole('button', { name: c.m('designer.common.download', { name: c.m('designer.workbench.kinds.SCAN_PREP') }) }));
    },
    async upload(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.uploadDraft'), exact: true });
      await scrollTo(c, h, 120);
      await c.hover(uploadCard(c).getByText(c.m('designer.bundle.dropTitle')));
      await c.page.waitForTimeout(700);
      await c.hover(c.page.getByRole('heading', { name: c.m('designer.workbench.selfCheck'), exact: true }));
      await c.page.waitForTimeout(700);
      await c.hover(c.page.getByRole('button', { name: c.m('designer.workbench.sendToQc') }));
    },
    async qc(c) {
      await c.hover(c.page.getByText(c.m('designer.workbench.toUnlock', { blockers: '' }).replace(/\.$/, '').trim(), { exact: false }));
    },
    async doctor(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.brief.doctorApproval') });
      await scrollTo(c, h, 160);
      await c.hover(h);
      await c.page.waitForTimeout(700);
      await c.hover(c.page.getByRole('heading', { name: c.m('designer.brief.changeRequests') }));
    },
    async paid(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.brief.finalFiles') });
      await scrollTo(c, h, 200);
      await c.hover(h);
      await c.page.waitForTimeout(900);
      await c.click(c.page.getByRole('link', { name: c.m('common.navItems./designer/earnings'), exact: true }));
      await c.page.getByRole('heading', { name: c.m('designer.earnings.title'), level: 1 }).waitFor();
    },
  },
};
export default flow;
