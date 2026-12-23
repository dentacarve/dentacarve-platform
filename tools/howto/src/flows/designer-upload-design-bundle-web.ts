import type { WebFlow } from '../web/driver';
import { chooseFiles, demoFiles, rescrollUpload, designerCase, resetLocale, scrollTo, uploadCard, waitUploaded, settle } from '../lib-designer';

const NOTE: Record<string, string> = {
  en: 'Contact with 37 kept light, as you asked.',
  fr: 'Contact avec 37 léger, comme demandé.',
  ar: 'التماس مع 37 خفيف كما طلبت.',
  ru: 'Контакт с 37 лёгкий, как вы просили.',
};

const flow: WebFlow = {
  article: 'designer-upload-design-bundle-web',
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
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.uploadDraft'), exact: true });
      await h.waitFor();
      await scrollTo(c, h, 120);
      await c.hover(h);
    },
    async drop(c) {
      await c.hover(uploadCard(c).getByText(c.m('designer.bundle.dropTitle')));
      await c.page.waitForTimeout(500);
      await chooseFiles(c, uploadCard(c).getByRole('button', { name: c.m('designer.bundle.chooseButton') }), [demoFiles().zip]);
      await rescrollUpload(c);
    },
    async labels(c) {
      const card = uploadCard(c);
      for (const p of ['crown', 'die', 'base', 'html', 'construction', 'project']) {
        await c.hover(card.locator('li').getByText(c.m(`designer.workbench.parts.${p}`), { exact: true }).first());
        await c.page.waitForTimeout(350);
      }
    },
    async progress(c) {
      await waitUploaded(c);
      const ticks = uploadCard(c).getByLabel(c.m('designer.bundle.uploaded'));
      await c.hover(ticks.first());
      await c.page.waitForTimeout(400);
      await c.hover(ticks.last());
    },
    async teeth(c) {
      await c.hover(uploadCard(c).getByText(c.m('designer.bundle.teethMatch', { teeth: '36' })));
    },
    async note(c) {
      await c.type(uploadCard(c).getByPlaceholder(c.m('designer.workbench.draftNotePlaceholder')), NOTE[c.locale] ?? NOTE.en!);
    },
  },
};
export default flow;
