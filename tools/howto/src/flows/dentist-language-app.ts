import type { HelpLocale } from '../../../../apps/web/src/content/help/types';
import { appLabel, screenElements, type AppFlow } from '../app/driver';
import { appFlow, escape, scrollTo, tab } from '../lib-app';

/** Radio labels: "<native name> (<English name>)". */
const OPTION: Record<HelpLocale, RegExp> = {
  en: /^English \(/,
  ar: /^العربية \(/,
  fr: /^Français \(/,
  ru: /^Русский \(/,
};
// The language picked on camera (left to right), and one that changes direction
// (the app then asks to be reopened).
const pickFor = (l: HelpLocale): HelpLocale => (l === 'fr' ? 'ru' : 'fr');
const flipFor = (l: HelpLocale): HelpLocale => (l === 'ar' ? 'en' : 'ar');

const flow: AppFlow = appFlow({
  article: 'dentist-language-app',
  steps: {
    async account(c) {
      await c.sleep(700);
      await tab(c, 'Account');
      await c.sleep(900);
    },
    async language(c) {
      // Account → "Language" section, with the four languages.
      await scrollTo(c, OPTION.ru, { at: 640, top: 400, bottom: 780 });
      await c.sleep(400);
    },
    async pick(c) {
      const to = pickFor(c.locale);
      await c.tap(OPTION[to]);
      await c.sleep(1500);
      // The app re-draws in the new language and may jump to the Cases tab: go back.
      if (!(await screenElements()).some((e) => OPTION.ru.test(e.label))) {
        await c.tap(new RegExp(`^${escape(appLabel(to, 'common.tabs.Account'))}($|[,،])`));
        await c.sleep(1200);
      }
      // Show the tick.
      await scrollTo(c, OPTION.ru, { at: 640, top: 250, bottom: 800 });
      await c.sleep(600);
    },
    async restart(c) {
      const to = flipFor(c.locale);
      await scrollTo(c, OPTION[to], { at: 500 });
      await c.tap(OPTION[to]);
      // The "Reopen DentaCarve" dialog is in the language just chosen; its button is "OK".
      const ok = await c.waitFor(appLabel(to, 'common.language.restartNow'), 10_000);
      await c.sleep(2500);
      await c.tap({ x: ok.x + ok.w / 2, y: ok.y + ok.h / 2 });
      await c.sleep(1500);
    },
  },
});
export default flow;
