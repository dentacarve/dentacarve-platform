import { screenElements, type AppFlow } from '../app/driver';
import { appFlow, onOnboardingRaw, setDemoModeRaw, signInMockRaw, signOutRaw, tpl, type Ctx } from '../lib-app';

/**
 * "Set up your practice" only shows on a brand-new account. These videos never
 * create accounts or organisations, so the flow runs in the app's built-in demo
 * mode (in-app sample backend: nothing reaches the API) and stops before
 * "Start ordering" is submitted.
 *
 * Off camera before: sign out, demo mode on with fresh sample data, demo sign-in.
 * Off camera after (not automatic): "Use a different number", demo mode off,
 * sign the demo dentist back in (signInDemoRaw).
 */
const NAME: Record<string, string> = { en: 'Dr Demo Dentist', ar: 'د. طبيب تجريبي', fr: 'Dr Démo Dentiste', ru: 'Д-р Демо Стоматолог' };
const PRACTICE: Record<string, string> = { en: 'Demo Dental Clinic', ar: 'عيادة الأسنان التجريبية', fr: 'Cabinet dentaire démo', ru: 'Демо-клиника' };

/** The text field under a label (fields have no own label). */
async function fieldUnder(c: Ctx, label: string) {
  const els = await screenElements();
  const l = els.find((e) => e.label === label);
  if (!l) throw new Error(`No "${label}" label`);
  const f = els.filter((e) => e.type === 'TextField' && e.y > l.y && e.y < l.y + 90)[0];
  if (!f) throw new Error(`No field under "${label}"`);
  return f;
}

async function typeInto(c: Ctx, label: string, text: string) {
  for (let i = 0; i < 3; i++) {
    const f = await fieldUnder(c, label);
    await c.tap({ x: f.x + f.w / 2, y: f.y + f.h / 2 });
    await c.sleep(1200);
    await c.type(text.slice(0, 1));
    await c.sleep(500);
    if ((await fieldUnder(c, label)).value === text.slice(0, 1)) break;
    if (i === 2) throw new Error(`"${label}" did not take focus`);
  }
  await c.type(text.slice(1));
  await c.sleep(600);
}

const flow: AppFlow = appFlow({
  article: 'dentist-set-up-practice-app',
  prepare: async () => {
    if (await onOnboardingRaw()) return {};
    await signOutRaw();
    await setDemoModeRaw(true, true);
    await signInMockRaw();
    return {};
  },
  steps: {
    async name(c) {
      await c.waitFor(c.m('auth.onboarding.title'), 20_000);
      await c.sleep(1000);
      await typeInto(c, c.m('auth.onboarding.yourName'), NAME[c.locale] ?? NAME.en!);
    },
    async type(c) {
      await c.tap(c.m('auth.onboarding.typeClinic'));
      await c.sleep(1200);
    },
    async practice(c) {
      await typeInto(c, c.m('auth.onboarding.clinicName'), PRACTICE[c.locale] ?? PRACTICE.en!);
    },
    async country(c) {
      // Hide the keyboard (tap on the heading), then show the country row.
      await c.tap(c.m('auth.onboarding.title'));
      await c.sleep(800);
      const row = await c.find(tpl(c, 'auth.onboarding.countryA11y'));
      if (row.y > 700) await c.scroll('up', 0.3);
      await c.sleep(1500);
    },
    async terms(c) {
      const box = (await screenElements()).find((e) => e.label.startsWith(c.m('auth.onboarding.agreePrefix').trim()));
      if (!box) throw new Error('No terms checkbox');
      // Tap the box itself (left edge), not the Terms / Privacy links in the text.
      await c.tap({ x: box.x + 14, y: box.y + 14 });
      await c.sleep(1200);
    },
    async start(c) {
      // Show the button; it is not tapped: no practice is created for the video.
      const btn = await c.find(c.m('auth.onboarding.start'));
      if (btn.y > 760) await c.scroll('up', 0.3);
      await c.sleep(2500);
    },
  },
});
export default flow;

