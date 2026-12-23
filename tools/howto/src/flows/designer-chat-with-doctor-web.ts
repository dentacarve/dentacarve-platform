import type { WebFlow } from '../web/driver';
import { demoImage, designerCase, doctorSays, resetLocale, scrollTo, settle } from '../lib-designer';

const MSG: Record<string, string> = {
  en: 'Hi Doctor, should the contact with 37 be light or medium? I marked the area in the picture.',
  fr: 'Bonjour Docteur, le contact avec 37 doit-il être léger ou moyen ? J’ai marqué la zone sur l’image.',
  ar: 'مرحباً دكتور، هل يكون التماس مع 37 خفيفاً أم متوسطاً؟ حددت المنطقة في الصورة.',
  ru: 'Здравствуйте, доктор! Контакт с 37 делать лёгким или средним? Я отметил зону на картинке.',
};

const flow: WebFlow = {
  article: 'designer-chat-with-doctor-web',
  account: 'designer',
  start: '/designer/cases/{id}',
  async prepare() {
    await resetLocale();
    demoImage();
    const c = await designerCase('IN_DESIGN');
    await doctorSays(c.id, 'Please keep the occlusion on 36 slightly out of contact; the patient grinds at night.');
    await settle();
    return { id: c.id };
  },
  steps: {
    async find(c) {
      const h = c.page.getByRole('heading', { name: c.m('designer.workbench.chat') });
      await h.waitFor();
      await scrollTo(c, h, 140);
      await c.hover(h);
    },
    async write(c) {
      await c.type(c.page.getByRole('textbox', { name: c.m('caseKit.chat.message') }), MSG[c.locale] ?? MSG.en!);
    },
    async image(c) {
      const chooser = c.page.waitForEvent('filechooser');
      await c.click(c.page.getByRole('button', { name: c.m('caseKit.chat.attachImage') }));
      await (await chooser).setFiles(demoImage());
    },
    async send(c) {
      await c.click(c.page.getByRole('button', { name: c.m('caseKit.chat.send'), exact: true }));
      await c.page.waitForTimeout(1500);
    },
    async ai(c) {
      const clarify = c.page.getByRole('button', { name: c.m('caseKit.chat.clarify') });
      if (await clarify.first().isVisible().catch(() => false)) {
        await c.click(clarify.first());
        await c.page.waitForTimeout(2500);
      } else {
        await c.hover(c.page.getByText('the patient grinds at night', { exact: false }).first());
      }
    },
  },
};
export default flow;
