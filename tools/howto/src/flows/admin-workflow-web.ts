import { adminFlow, afterRecording, cancel, dialog, nav, pointAt, reason, scrollTo, settle, sql } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/**
 * Makes a throwaway draft (never published) and removes it after recording.
 * Publishing is only pointed at, then cancelled.
 */
const flow: WebFlow = adminFlow({
  article: 'admin-workflow-web',
  account: 'admin',
  start: '/admin',
  async prepare() {
    const drafts = sql(`select count(*) from "WorkflowDefinition" where "publishedAt" is null`);
    if (drafts !== '0') throw new Error('A workflow draft already exists: not touching it');
    const since = sql(`select to_char(now() at time zone 'UTC','YYYY-MM-DD HH24:MI:SS.MS')`);
    afterRecording(async () => {
      const sel =
        `select w.id from "WorkflowDefinition" w where w."publishedAt" is null and w."createdAt" >= '${since}' ` +
        `and not exists (select 1 from "Case" c where c."workflowDefinitionId"=w.id)`;
      const ids = sql(sel);
      sql(`delete from "WorkflowDefinition" where id in (${sel});`);
      console.log(`removed demo workflow draft: ${ids.replace(/\n/g, ', ') || 'none'}`);
    });
    return {};
  },
  steps: {
    async open(c) {
      await nav(c, 'Workflow', /\/admin\/workflow/);
    },
    async draft(c) {
      await c.click(c.page.getByRole('button', { name: 'Edit as new draft' }));
      await settle(c, 900);
    },
    async steps(c) {
      await scrollTo(c, c.page.getByRole('heading', { name: 'Steps' }), 120);
      const sw = c.page.getByRole('switch', { name: /^Turn on Automatic assignment/ });
      await c.click(sw);
    },
    async graph(c) {
      const g = c.page.getByTestId('workflow-graph');
      await scrollTo(c, g, 90);
      const from = g.locator('.react-flow__node').filter({ hasText: /^On hold$/ }).locator('.react-flow__handle.source').first();
      const to = g.locator('.react-flow__node').filter({ hasText: /^Ready for assignment$/ }).locator('.react-flow__handle.target').first();
      try {
        await c.hover(from);
        await c.page.mouse.down();
        const b = await to.boundingBox();
        if (!b) throw new Error('no target');
        await c.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 30 });
        await c.page.mouse.up();
      } catch {
        await c.hover(g);
      }
      await sleep(500);
    },
    async validate(c) {
      const b = c.page.getByRole('button', { name: 'Validate' });
      await scrollTo(c, c.page.getByRole('heading', { name: 'Check & publish' }), 140);
      await c.click(b);
      await settle(c, 500);
      const st = c.page.getByRole('status').first();
      if (await st.count()) await c.hover(st);
    },
    async save(c) {
      const b = c.page.getByRole('button', { name: 'Save draft' });
      if (await b.isEnabled()) await c.click(b);
      else await c.hover(b);
      await settle(c, 500);
    },
    async publish(c) {
      const b = c.page.getByRole('button', { name: 'Publish', exact: true });
      if (await b.isEnabled()) {
        await c.click(b);
        await dialog(c).waitFor();
        await reason(c, 'Auto-assignment for new cases');
        await pointAt(c, dialog(c).getByRole('button', { name: 'Publish workflow' }));
        await sleep(1000);
        await cancel(c);
      } else await c.hover(b);
    },
  },
});
export default flow;
