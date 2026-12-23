import type { WebFlow } from '../web/driver';
import { designerCase, resetLocale, scrollTo, settle } from '../lib-designer';

const Q: Record<string, string> = {
  en: 'The opposing scan does not show the distal cusp of 37. Please send a new opposing scan.',
  fr: 'Le scan antagoniste ne montre pas la cuspide distale de 37. Merci d’envoyer un nouveau scan antagoniste.',
  ar: 'مسح الفك المقابل لا يُظهر الحدبة البعيدة للسن 37. يرجى إرسال مسح جديد للفك المقابل.',
  ru: 'На скане антагониста не видно дистального бугра 37. Пришлите, пожалуйста, новый скан антагониста.',
};

/** Ask a question: the case goes on hold, then back to design with "Back to design". */
const flow: WebFlow = {
  article: 'designer-ask-clarification-web',
  account: 'designer',
  start: '/designer/cases/{id}',
  async prepare() {
    await resetLocale();
    const c = await designerCase('IN_DESIGN');
    await settle();
    return { id: c.id };
  },
  steps: {
    async open(c) {
      const btn = c.page.getByRole('button', { name: c.m('designer.workbench.askClarification') });
      await btn.waitFor();
      await scrollTo(c, btn, 520);
      await c.click(btn);
      await c.page.getByRole('dialog').waitFor();
    },
    async type(c) {
      await c.type(c.page.getByRole('dialog').getByRole('textbox'), Q[c.locale] ?? Q.en!);
    },
    async send(c) {
      await c.click(c.page.getByRole('dialog').getByRole('button', { name: c.m('designer.workbench.clarifyConfirm') }));
      await c.page.getByText(c.m('designer.workbench.sentToOps')).first().waitFor({ timeout: 15_000 });
    },
    async hold(c) {
      const waiting = c.page.getByText(c.m('designer.workbench.waitingTitle')).first();
      await waiting.waitFor({ timeout: 15_000 });
      await scrollTo(c, waiting, 160);
      await c.hover(waiting);
      await c.page.waitForTimeout(800);
      await c.hover(c.page.locator('main .bg-warning-bg').first());
    },
    async resume(c) {
      await c.click(c.page.getByRole('button', { name: c.m('designer.workbench.backToDesign') }));
      await c.page.getByText(c.m('designer.workbench.backInDesign')).first().waitFor({ timeout: 15_000 });
    },
  },
};
export default flow;
