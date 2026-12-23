import type { WebFlow } from '../web/driver';
import { designerCase, resetLocale, scrollTo, settle } from '../lib-designer';

const flow: WebFlow = {
  article: 'designer-scan-viewer-web',
  account: 'designer',
  start: '/designer/cases/{id}',
  async prepare() {
    await resetLocale();
    // A revision with two pins from the doctor, so the viewer has numbered notes.
    const c = await designerCase('REVISION_REQUESTED', { pins: true });
    await settle();
    return { id: c.id };
  },
  steps: {
    async layers(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.viewer') });
      await h.waitFor();
      await scrollTo(c, h, 110);
      // Hide the uploaded draft first so the scans themselves are in view.
      const design = c.page.getByRole('switch', { name: c.m('designer.workbench.showDesign') });
      if (await design.isVisible().catch(() => false)) await c.click(design);
      for (const k of ['SCAN_PREP', 'SCAN_OPPOSING', 'SCAN_BITE']) {
        const sw = c.page.locator('label').filter({ hasText: c.m(`designer.workbench.kinds.${k}`) }).getByRole('switch');
        await c.click(sw.first());
        await c.page.waitForTimeout(900);
      }
    },
    async views(c) {
      for (const k of ['buccal', 'lingual', 'occlusal']) {
        await c.click(c.page.getByRole('radio', { name: c.m(`designer.workbench.${k}`) }));
        await c.page.waitForTimeout(1100);
      }
    },
    async move(c) {
      const canvas = c.page.locator('canvas').first();
      await c.hover(canvas);
      const b = (await canvas.boundingBox())!;
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      await c.page.mouse.down();
      await c.page.mouse.move(cx + 140, cy + 30, { steps: 30 });
      await c.page.mouse.move(cx + 60, cy - 40, { steps: 20 });
      await c.page.mouse.up();
      await c.page.waitForTimeout(400);
      for (let i = 0; i < 6; i++) {
        await c.page.mouse.wheel(0, -120);
        await c.page.waitForTimeout(120);
      }
      await c.page.waitForTimeout(500);
      for (let i = 0; i < 3; i++) {
        await c.page.mouse.wheel(0, 120);
        await c.page.waitForTimeout(120);
      }
    },
    async pins(c) {
      const design = c.page.getByRole('switch', { name: c.m('designer.workbench.showDesign') });
      if (await design.isVisible().catch(() => false)) await c.click(design);
      const list = c.page.locator('ol li').filter({ hasText: 'Lower this cusp slightly.' }).first();
      await c.hover(list);
      await c.page.waitForTimeout(800);
      await c.hover(c.page.locator('ol li').filter({ hasText: 'Open the contact with 37' }).first());
    },
    async 'ai-switch'(c) {
      await c.click(c.page.getByRole('switch', { name: c.m('designer.workbench.aiUsed') }));
    },
  },
};
export default flow;
