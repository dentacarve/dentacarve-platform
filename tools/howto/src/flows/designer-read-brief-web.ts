import type { WebFlow } from '../web/driver';
import { DOCTOR_COMMENT, designerCase, resetLocale, scrollTo, settle } from '../lib-designer';

const flow: WebFlow = {
  article: 'designer-read-brief-web',
  account: 'designer',
  start: '/designer/cases/{id}',
  async prepare() {
    await resetLocale();
    const c = await designerCase('IN_DESIGN');
    await settle();
    return { id: c.id };
  },
  steps: {
    async assignment(c) {
      await c.page.getByText(c.m('designer.brief.assignedToYou')).first().waitFor();
      await c.hover(c.page.getByText(c.m('designer.brief.assignedToYou')).first());
      await c.page.waitForTimeout(700);
      await c.hover(c.page.getByText(c.m('designer.brief.dueIn'), { exact: false }).first());
      await c.page.waitForTimeout(700);
      await c.hover(c.page.getByText(/\d+ (of|sur|из|من) \d+/).first()).catch(() => undefined);
    },
    async comment(c) {
      await c.hover(c.page.getByRole('heading', { name: c.m('designer.brief.fromDoctor') }));
      await c.page.waitForTimeout(600);
      await c.hover(c.page.getByText(DOCTOR_COMMENT));
    },
    async voice(c) {
      const play = c.page.getByRole('button', { name: new RegExp(c.m('designer.brief.play')) }).first();
      await scrollTo(c, play, 300);
      await c.click(play);
    },
    async scans(c) {
      const scans = c.page.getByRole('heading', { name: c.m('designer.brief.scans', { n: 3 }) });
      await scrollTo(c, scans, 200);
      await c.hover(scans);
      const dl = c.page.getByRole('button', { name: c.m('designer.common.download', { name: c.m('designer.workbench.kinds.SCAN_PREP') }) });
      const download = c.page.waitForEvent('download', { timeout: 10_000 }).catch(() => null);
      await c.click(dl);
      await download;
      await c.page.waitForTimeout(400);
      for (const k of ['SCAN_OPPOSING', 'SCAN_BITE'])
        await c.hover(c.page.getByRole('button', { name: c.m('designer.common.download', { name: c.m(`designer.workbench.kinds.${k}`) }) }));
    },
    async rx(c) {
      const rx = c.page.getByRole('heading', { name: c.m('designer.brief.rx'), exact: true });
      await scrollTo(c, rx, 200);
      await c.hover(rx);
    },
    async teeth(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.toothChart') });
      await scrollTo(c, h, 200);
      await c.hover(h);
      await c.page.waitForTimeout(600);
      await c.hover(c.page.getByText(c.m('designer.workbench.toothChartSelected', { teeth: '36' })));
    },
    async ai(c) {
      const h = c.page.getByText(c.m('designer.ai.title'), { exact: true });
      await scrollTo(c, h, 200);
      await c.hover(h);
      const btn = c.page.getByRole('button', { name: c.m('designer.ai.build') }).or(c.page.getByRole('button', { name: c.m('designer.ai.rebuild') }));
      if (await btn.first().isVisible().catch(() => false)) await c.click(btn.first());
      await c.page.waitForTimeout(1500);
    },
  },
};
export default flow;
