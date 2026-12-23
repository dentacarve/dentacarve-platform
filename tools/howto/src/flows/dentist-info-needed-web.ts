import { ACCOUNTS } from '../config';
import { SCANS, api, dropFiles, freshCase, lead, pause, settle, sideNav, signedIn } from '../lib-dentist';
import type { WebFlow } from '../web/driver';

const QUESTION = 'Is the margin on 36 a chamfer or a shoulder? The scan is unclear on the distal side.';

const ANSWER: Record<string, string> = {
  en: 'It is a chamfer, about 0.5 mm deep. I have added a fresh scan of the distal side.',
  ar: 'إنه شطب بعمق 0.5 مم تقريبًا. أضفت مسحًا جديدًا للجهة البعيدة.',
  fr: 'C’est un congé d’environ 0,5 mm. J’ai ajouté un nouveau scan du côté distal.',
  ru: 'Это уступ-скос глубиной около 0,5 мм. Я добавил новый скан дистальной стороны.',
};

/**
 * A case on hold ("Info needed"): the designer asked a question. Read it,
 * answer, add a scan and send it back. A fresh case each time: an in-design
 * demo case that the demo designer puts on hold with a clarification question.
 */
const flow: WebFlow = {
  article: 'dentist-info-needed-web',
  account: 'dentist',
  start: '/app',
  prepare: async () => {
    const c = await freshCase('IN_DESIGN');
    const doc = await signedIn(ACCOUNTS.dentist);
    await api('POST', `/cases/${c.id}/transition`, {
      as: ACCOUNTS.designer,
      org: doc.orgId,
      body: { to: 'ON_HOLD', reasonCode: 'CLARIFICATION', note: QUESTION },
    });
    return { id: c.id, ref: c.reference };
  },
  steps: lead({
    async open(c) {
      const cta = c.page.getByRole('link', { name: c.m('portal.dashboard.actions.info.cta') });
      const row = c.page.getByRole('listitem').filter({ hasText: c.vars.ref! }).filter({ has: cta }).first();
      await c.page.waitForLoadState('networkidle').catch(() => undefined);
      if (await row.count()) {
        await c.hover(row);
        await pause(700);
        await c.click(row.locator(cta));
      } else {
        // Only the first six waiting cases show on the dashboard: open it from Cases instead.
        await c.click(sideNav(c, '/app/cases'));
        await settle(c, /\/app\/cases/);
        await c.type(c.page.getByRole('searchbox', { name: c.m('portal.cases.searchLabel') }), c.vars.ref!);
        await pause(700);
        await c.click(c.page.getByRole('link', { name: c.vars.ref!, exact: true }));
      }
      await settle(c, new RegExp(`/app/cases/${c.vars.id}`));
    },
    async read(c) {
      await c.hover(c.page.getByRole('heading', { name: c.m('portal.detail.infoNeeded'), exact: true }));
      await pause(600);
      await c.hover(c.page.getByText(QUESTION).first());
    },
    async answer(c) {
      await c.type(c.page.locator('#hold-answer'), ANSWER[c.locale] ?? ANSWER.en!);
    },
    async upload(c) {
      // Each scan box already holds the first upload; the bite box takes a second file.
      const zone = c.page.locator('[data-testid^="drop-"]').nth(2);
      await c.hover(zone);
      await pause(500);
      await dropFiles(c, zone, [SCANS.bite]);
      await pause(1500);
    },
    async send(c) {
      const btn = c.page
        .getByRole('button', { name: c.m('portal.detail.sendAnswer') })
        .or(c.page.getByRole('button', { name: c.m('portal.detail.sendForChecking') }))
        .or(c.page.getByRole('button', { name: c.m('portal.detail.resubmitWithout') }))
        .first();
      for (let i = 0; i < 40 && !(await btn.isEnabled().catch(() => false)); i++) await pause(300);
      await c.click(btn);
      await c.page
        .getByText(c.m('portal.detail.backToDesigner'))
        .or(c.page.getByText(c.m('portal.detail.resubmitted')))
        .first()
        .waitFor({ timeout: 15_000 })
        .catch(() => undefined);
      await pause(800);
    },
  }),
};
export default flow;
