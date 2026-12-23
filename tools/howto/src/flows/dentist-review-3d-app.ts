import type { AppFlow } from '../app/driver';
import { appFlow, ensureStart, drag, escape, starts, tapUntil, type Ctx } from '../lib-app';
import { freshCase } from '../lib-dentist';

/** "Open designer’s 3D view (HTML)", or "Open 3D view (HTML)" when the designer sent no HTML. */
const htmlButton = (c: Ctx) =>
  new RegExp(`^(${escape(c.m('cases.preview.openDesignerHtml'))}|${escape(c.m('cases.preview.openHtml'))})`);

const flow: AppFlow = appFlow({
  article: 'dentist-review-3d-app',
  start: 'app/cases/{id}',
  prepare: async () => {
    const c = await freshCase('PREVIEW_READY');
    return { id: c.id, ref: c.reference };
  },
  steps: {
    async open(c) {
      await ensureStart(c, c.m('cases.detail.viewDesign'), 'app/cases/{id}');
      await c.waitFor(c.m('cases.detail.viewDesign'));
      await c.sleep(600);
      await tapUntil(c, c.m('cases.detail.viewDesign'), c.m('cases.preview.modeMargin'), { wait: 8000 });
      await c.sleep(1500);
    },
    async rotate(c) {
      // Swipe on the model (one finger turns it; pinching needs two fingers).
      // Never a long swipe to the right: on iOS 26 that is the "go back" gesture
      // and it closes the preview.
      await drag(320, 280, 120, 320, 1.2);
      await c.sleep(500);
      await drag(200, 200, 230, 400, 1.2);
      await c.sleep(500);
    },
    async mode(c) {
      await c.tap(c.m('cases.preview.modeMargin'));
      await c.sleep(1600);
      await c.tap(c.m('cases.preview.modeMesh'));
      await c.sleep(1600);
      await c.tap(c.m('cases.preview.modeSolid'));
      await c.sleep(800);
    },
    async html(c) {
      await tapUntil(c, htmlButton(c), c.m('cases.html.share'), { wait: 8000 });
      await c.sleep(2500);
      await drag(310, 420, 130, 440, 1.0);
      await c.sleep(1200);
      await c.tap(c.m('common.actions.close'));
      await c.sleep(800);
    },
    async decide(c) {
      // The two buttons at the bottom; open "Request changes" (nothing is sent).
      await c.sleep(800);
      await c.tap(starts(c, 'cases.preview.requestChanges'));
      await c.sleep(2200);
    },
  },
});
export default flow;
