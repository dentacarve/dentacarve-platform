import type { AppFlow } from '../app/driver';
import { appFlow, ci, escape, scrollTo, starts, tab, tapUntil, tpl } from '../lib-app';

/** The plan buttons: "Choose …" without a plan, "Upgrade to …" / "Switch to …" with one. */
const planButton = (c: Parameters<AppFlow['steps'][string]>[0]) =>
  new RegExp(
    ['account.plan.upgradeTo', 'account.plan.choose', 'account.plan.switchTo']
      .map((k) => tpl(c, k).source)
      .join('|'),
  );

const flow: AppFlow = appFlow({
  article: 'dentist-plans-credits-app',
  steps: {
    async open(c) {
      await c.sleep(600);
      await tab(c, 'Account');
      await c.sleep(900);
      await tapUntil(c, starts(c, 'account.plan.title'), c.m('account.plan.balance'), { wait: 8000 });
    },
    async balance(c) {
      await c.sleep(500);
    },
    async membership(c) {
      await scrollTo(c, ci(c, 'account.plan.memberships'), { at: 180, bottom: 300 });
    },
    async plans(c) {
      await scrollTo(c, ci(c, 'account.plan.creditPlans'), { at: 180, bottom: 300 });
      await c.sleep(800);
      await scrollTo(c, planButton(c), { at: 620, top: 300 });
      await c.sleep(400);
      await c.tap(planButton(c));
      await c.sleep(1200);
    },
    async confirm(c) {
      // The confirm dialog. This video stops here: "Not now" (nothing is bought).
      await c.sleep(1200);
      await c.tap(new RegExp(`^${escape(c.m('common.actions.notNow'))}$`));
      await c.sleep(500);
    },
    async buy(c) {
      await scrollTo(c, ci(c, 'account.plan.buyCredits'), { at: 200, bottom: 320 });
    },
    async history(c) {
      await scrollTo(c, ci(c, 'account.plan.history'), { at: 200, bottom: 320 });
      await c.sleep(600);
    },
  },
});
export default flow;
