import type { WebFlow } from '../web/driver';
import { designerCase, qcClaim, resetLocale, scrollTo, settle } from '../lib-designer';

const flow: WebFlow = {
  article: 'designer-qc-queue-web',
  account: 'qc',
  start: '/designer/qc',
  async prepare() {
    await resetLocale('qc');
    const c = await designerCase('IN_QC');
    await qcClaim(c.id);
    await settle('qc');
    return { id: c.id, ref: c.reference };
  },
  steps: {
    async open(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.qc.title'), level: 1 });
      await h.waitFor();
      await c.hover(h);
    },
    async list(c) {
      await c.hover(c.page.getByRole('heading', { name: c.m('designer.qc.waiting') }));
      await c.page.waitForTimeout(600);
      const row = c.page.getByRole('row').filter({ hasText: c.vars.ref! });
      await scrollTo(c, row, 300);
      await c.hover(row.getByText(c.vars.ref!));
    },
    async review(c) {
      const row = c.page.getByRole('row').filter({ hasText: c.vars.ref! });
      await c.click(row.getByRole('link', { name: c.m('designer.qc.review') }));
      await c.page.waitForURL(/\/designer\/qc\/.+/);
      const h = c.page.getByRole('heading', { name: c.m('designer.qc.checklist') });
      await h.waitFor({ timeout: 30_000 });
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
      await c.hover(h);
      await c.page.waitForTimeout(1500);
    },
  },
};
export default flow;
