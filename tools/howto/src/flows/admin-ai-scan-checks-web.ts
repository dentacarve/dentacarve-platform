import { adminFlow, nav, pointAt, retype, scrollTo } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/**
 * Switches here save as soon as they flip, so they are only pointed at.
 * "Save thresholds" saves straight away (no reason dialog), so it is only pointed at too.
 */
const flow: WebFlow = adminFlow({
  article: 'admin-ai-scan-checks-web',
  account: 'admin',
  start: '/admin',
  steps: {
    async open(c) {
      await nav(c, 'AI & scan checks', /\/admin\/ai/);
    },
    async ai(c) {
      const h = c.page.getByRole('heading', { name: 'AI first draft' });
      await scrollTo(c, h, 120);
      await c.hover(c.page.getByRole('switch', { name: 'AI drafts enabled' }));
      await sleep(500);
      await c.hover(c.page.getByRole('switch', { name: 'AI for Crown' }));
    },
    async check(c) {
      const h = c.page.getByRole('heading', { name: 'Scan quality check' });
      await scrollTo(c, h, 120);
      await c.hover(c.page.getByRole('switch', { name: 'Check after upload' }));
    },
    async scores(c) {
      await retype(c, c.page.getByRole('spinbutton', { name: 'Warn below score' }), '70');
      await sleep(300);
      await retype(c, c.page.getByRole('spinbutton', { name: 'Too low below score' }), '45');
    },
    async block(c) {
      await c.hover(c.page.getByRole('switch', { name: 'Block submit' }));
      await sleep(500);
      await c.hover(c.page.getByRole('switch', { name: 'Block on serious issues' }));
    },
    async save(c) {
      await pointAt(c, c.page.getByRole('button', { name: 'Save thresholds' }));
      await sleep(800);
      await c.page.reload();
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
    },
  },
});
export default flow;
