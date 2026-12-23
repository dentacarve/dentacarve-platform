import { dialog, nav, reason, scrollTo, settle, sql, adminFlow } from '../lib-admin';
import { sleep } from '../media';
import type { WebFlow } from '../web/driver';

/**
 * No job has failed on the dev stack, so prepare adds one harmless failed
 * "sla.check" job (the SLA sweep that runs on a schedule anyway) to retry.
 */
const flow: WebFlow = adminFlow({
  article: 'admin-monitoring-web',
  account: 'admin',
  start: '/admin',
  async prepare() {
    const old = sql(`select id from "Job" where id like 'howto_job_%' and status='FAILED' limit 1`);
    if (old) return { jobId: old };
    const id = `howto_job_${Date.now()}`;
    sql(
      `insert into "Job"(id,type,payload,status,attempts,"maxAttempts","lastError","updatedAt","startedAt","completedAt") ` +
        `values ('${id}','sla.check','{}','FAILED',1,1,'Demo: database timeout',now(),now(),now());` +
        `insert into "JobRun"(id,"jobId","jobType",attempt,status,error,"durationMs","startedAt","finishedAt") ` +
        `values ('${id}_run','${id}','sla.check',1,'FAILED','Demo: database timeout',1200,now(),now());`,
    );
    return { jobId: id };
  },
  steps: {
    async open(c) {
      await nav(c, 'Monitoring', /\/admin\/monitoring/);
    },
    async health(c) {
      const main = c.page.locator('main');
      for (const t of ['API', 'Database', 'Errors · 24 h', 'Job queue']) {
        await c.hover(main.getByText(t, { exact: true }).first());
        await sleep(600);
      }
    },
    async errors(c) {
      await scrollTo(c, c.page.getByRole('heading', { name: 'Errors, grouped' }), 120);
      await c.click(c.page.getByRole('radio', { name: 'api', exact: true }));
      await settle(c, 900);
      // The source filter currently shows nothing (lower-case value vs upper-case rows): back to All.
      await c.click(c.page.getByRole('radio', { name: 'All', exact: true }));
      await settle(c, 300);
    },
    async jobs(c) {
      await scrollTo(c, c.page.getByRole('heading', { name: 'Background jobs' }), 120);
      const btn = c.page.getByRole('button', { name: 'Retry sla.check' }).first();
      await c.hover(c.page.getByText('Failed', { exact: true }).first()).catch(() => undefined);
      await sleep(400);
      await c.click(btn);
      await dialog(c).waitFor();
    },
    async retry(c) {
      await reason(c, 'Database timeout fixed, run again');
      await c.click(dialog(c).getByRole('button', { name: 'Retry', exact: true }));
      await dialog(c).waitFor({ state: 'hidden', timeout: 10_000 }).catch(() => undefined);
      await settle(c, 300);
    },
    async latency(c) {
      const h = c.page.getByRole('heading', { name: 'Latency by route' });
      await scrollTo(c, h, 120);
      await c.hover(h);
    },
  },
});
export default flow;
