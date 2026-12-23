import type { WebFlow } from '../web/driver';
import { designerCase, resetLocale, scrollTo, settle } from '../lib-designer';

const NOTE: Record<string, string> = {
  en: 'Margin on 36 is clear. Starting the design with a light contact on 37.',
  fr: 'La limite sur 36 est nette. Je commence avec un contact léger sur 37.',
  ar: 'حافة السن 36 واضحة. أبدأ التصميم بتماس خفيف مع 37.',
  ru: 'Граница на 36 чёткая. Начинаю дизайн с лёгким контактом с 37.',
};

const flow: WebFlow = {
  article: 'designer-notes-web',
  account: 'designer',
  start: '/designer/cases/{id}',
  async prepare() {
    await resetLocale();
    const c = await designerCase('IN_DESIGN');
    await settle();
    return { id: c.id };
  },
  steps: {
    async find(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.notes'), exact: true });
      await h.waitFor();
      await scrollTo(c, h, 160);
      await c.hover(h);
    },
    async write(c) {
      await c.type(c.page.getByRole('textbox', { name: c.m('designer.workbench.note'), exact: true }), NOTE[c.locale] ?? NOTE.en!);
    },
    async visibility(c) {
      const sel = c.page.getByRole('combobox', { name: c.m('designer.workbench.noteVisibility') });
      await c.click(sel);
      await c.page.keyboard.press('Escape');
      await sel.selectOption('CUSTOMER');
      await c.page.waitForTimeout(1000);
      await sel.selectOption('INTERNAL');
    },
    async add(c) {
      await c.click(c.page.getByRole('button', { name: c.m('designer.workbench.addNote') }));
      await c.page.getByText(c.m('designer.workbench.internalAdded')).waitFor({ timeout: 10_000 }).catch(() => undefined);
    },
    async tabs(c) {
      await c.click(c.page.getByRole('tab', { name: c.m('designer.workbench.customerTab', { n: 0 }) }));
      await c.page.waitForTimeout(1000);
      await c.click(c.page.getByRole('tab', { name: c.m('designer.workbench.internalTab', { n: 1 }) }));
    },
  },
};
export default flow;
