/**
 * Shared helpers for the dentist phone-app flows (src/flows/dentist-*-app.ts).
 * Not a flow itself (kept outside src/flows so `record all` skips it).
 * Demo data only: the demo clinic account and the fixture STL files.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { HelpLocale } from '../../../apps/web/src/content/help/types';
import { UDID, appLabel, screenElements, type AppCtx, type AppFlow, type El } from './app/driver';
import { sleep } from './media';

const run = promisify(execFile);

export type Ctx = AppCtx;

/** Tap a tab bar item (Home, Cases, New, Alerts, Account); Alerts has an unread count in its label. */
export async function tab(c: Ctx, name: 'Home' | 'Cases' | 'New' | 'Alerts' | 'Account') {
  // Tab items sit at the bottom; match the label exactly or "Alerts, N unread".
  const label = c.m(`common.tabs.${name}`);
  const el = await c.find(new RegExp(`^${escape(label)}($|[,،])`));
  await c.tap({ x: el.x + el.w / 2, y: el.y + el.h / 2 });
}

/** The header back button. */
export const back = (c: Ctx) => c.tap(c.m('common.actions.back'));

export const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Regex that matches a label beginning with the app text for `key`. */
export const starts = (c: Ctx, key: string, vars?: Record<string, string | number>) =>
  new RegExp(`^${escape(c.m(key, vars))}`);

const IDB = process.env.HOWTO_IDB ?? `${process.env.HOME}/Library/Python/3.9/bin/idb`;

/** A slow drag (little fling), in points. */
export async function drag(x1: number, y1: number, x2: number, y2: number, seconds = 0.9) {
  await run(IDB, ['ui', 'swipe', ...[x1, y1, x2, y2].map((n) => String(Math.round(n))), '--duration', String(seconds), '--udid', UDID]);
}

/**
 * Scroll (slowly, by the right amount) until an element sits in the visible band,
 * at about `at` from the top. Looks at the whole accessibility tree (off-screen too).
 */
export async function scrollTo(
  c: Ctx,
  t: string | RegExp,
  opts: { at?: number; top?: number; bottom?: number; tries?: number } = {},
) {
  const top = opts.top ?? 150;
  const bottom = opts.bottom ?? 790;
  const at = opts.at ?? 330;
  const hit = (e: El) => (typeof t === 'string' ? e.label === t || e.label.startsWith(t) : t.test(e.label));
  for (let i = 0; i < (opts.tries ?? 8); i++) {
    const el = (await screenElements()).find((e) => e.type !== 'Application' && hit(e));
    if (el && el.y >= top && el.y + el.h <= bottom) return el;
    // Not in the tree yet (long lists): page down.
    const delta = el ? Math.max(-480, Math.min(480, el.y - at)) : 480;
    const from = delta > 0 ? 700 : 220;
    await drag(214, from, 214, from - delta);
    await c.sleep(1100);
  }
  return c.find(t, 1000);
}

/** Regex for an app text with {{placeholders}} (each matches anything), e.g. 'Needs you {{count}}'. */
export function tpl(c: Ctx, key: string, opts: { anchor?: 'start' | 'full' | 'none' } = {}) {
  const raw = c.m(key, new Proxy({}, { get: (_, k) => `\u0001${String(k)}\u0001` }) as Record<string, string>);
  const body = raw
    .split(/\u0001\w+\u0001/)
    .map(escape)
    .join('.+?');
  const a = opts.anchor ?? 'start';
  return new RegExp(a === 'full' ? `^${body}$` : a === 'start' ? `^${body}` : body);
}

/** A case card in the Cases list whose status is `status` (label ends with the status name). */
export const caseCard = (c: Ctx, status: string) => new RegExp(`${escape(c.m(`common.status.${status}`))}($|,)`);

/**
 * simctl only writes a frame when the screen changes. The assembler cuts the
 * recording a little after it starts, and the file ends at its last frame: on a
 * still screen the phone is black at the start and the last seconds are lost.
 * While the recorder runs, flicker the battery level between 100 and 99 %
 * (invisible at video size) so there is always a fresh frame.
 */
async function keepFrames(): Promise<void> {
  const recording = async () =>
    !!(await run('pgrep', ['-f', `simctl io ${UDID} recordVideo`]).catch(() => null))?.stdout.trim();
  const bar = (n: number) =>
    run('xcrun', ['simctl', 'status_bar', UDID, 'override', '--batteryLevel', String(n)]).catch(() => null);
  const end = Date.now() + 120_000;
  while (!(await recording())) {
    if (Date.now() > end) return;
    await sleep(100);
  }
  let i = 0;
  try {
    while (i % 4 !== 0 || (await recording())) {
      await bar(i % 2 ? 100 : 99);
      i++;
      await sleep(150);
    }
  } finally {
    await bar(100);
  }
}

/** An app flow with the recorder frame keeper (see keepFrames). Use for every phone-app flow. */
export function appFlow(f: AppFlow): AppFlow {
  return {
    ...f,
    async prepare() {
      const vars = (await f.prepare?.()) ?? {};
      void keepFrames();
      return vars;
    },
  };
}

/** Tap, and tap again if `expect` does not show up (a tap right after a scroll can be lost). */
export async function tapUntil(c: Ctx, t: string | RegExp, expect: string | RegExp, opts: { tries?: number; wait?: number } = {}) {
  for (let i = 0; i < (opts.tries ?? 3); i++) {
    await c.tap(t);
    const ok = await c.find(expect, opts.wait ?? 5000).catch(() => null);
    if (ok) return ok;
  }
  throw new Error(`Tapped ${String(t)} but ${String(expect)} did not show`);
}

/**
 * The iOS document picker (out of process: not in the accessibility tree, so by position).
 * The demo files live in Files → On My iPhone →
 * "DentaCarve samples" (sample STLs and a drawn demo photo, no patient data).
 * `slots` are grid positions, 0-based, three per row.
 */
export async function pickFromFiles(c: Ctx, slots: number[]) {
  await c.sleep(2600);
  // The picker may open on Recents or in any folder: "Browse" twice is always the top level.
  await c.tap({ x: 300, y: 874 });
  await c.sleep(1200);
  await c.tap({ x: 300, y: 874 });
  await c.sleep(1200);
  await c.tap({ x: 120, y: 253 }); // "On My iPhone"
  await c.sleep(1500);
  await c.tap({ x: 213, y: 245 }); // "DentaCarve samples"
  await c.sleep(1500);
  for (const i of slots) {
    await c.tap({ x: 74 + (i % 3) * 139, y: 245 + Math.floor(i / 3) * 198 });
    await c.sleep(500);
  }
  await c.sleep(400);
  await c.tap({ x: 370, y: 99 }); // "Open"
  await c.sleep(1500);
}

/**
 * The iOS photo library picker (also out of process). Newest photo first, three per
 * row; the privacy card above the grid pushes the first row down.
 */
export async function pickFromPhotos(c: Ctx, slots: number[]) {
  await c.sleep(2600);
  for (const i of slots) {
    await c.tap({ x: 71 + (i % 3) * 143, y: 405 + Math.floor(i / 3) * 143 });
    await c.sleep(500);
  }
  await c.sleep(400);
  await c.tap({ x: 386, y: 133 }); // the tick
  await c.sleep(1500);
}

/**
 * Make sure the start screen is up: the start link can be lost while the app is
 * still reloading (busy machine). If `expect` is not on screen, open `link` again.
 */
export async function ensureStart(c: Ctx, expect: string | RegExp, link: string, timeoutMs = 15_000) {
  if (await c.find(expect, 2500).catch(() => null)) return;
  await c.open(link);
  await c.waitFor(expect, timeoutMs);
}

/** Case-insensitive match for an app text (section labels are drawn in capitals). */
export const ci = (c: Ctx, key: string) => new RegExp(`^${escape(c.m(key))}$`, 'i');

/* ───────────── Off-camera helpers (before or after a recording; no tap rings) ───────────── */

const matchLabel = (e: El, t: string | RegExp) =>
  typeof t === 'string' ? e.label === t || e.label.startsWith(t) : t.test(e.label);

/** Find an element (on screen) by label, waiting up to `ms`. */
export async function rawFind(t: string | RegExp, ms = 8000): Promise<El | null> {
  const end = Date.now() + ms;
  for (;;) {
    const els = (await screenElements()).filter((e) => e.type !== 'Application' && e.y >= 0 && e.y < 926 && matchLabel(e, t));
    const hit = els.find((e) => e.label === t) ?? els.sort((a, b) => a.w * a.h - b.w * b.h)[0];
    if (hit) return hit;
    if (Date.now() > end) return null;
    await sleep(400);
  }
}

export async function rawTap(t: string | RegExp | { x: number; y: number }, ms = 8000): Promise<boolean> {
  const p = typeof t === 'object' && !(t instanceof RegExp) ? t : await rawFind(t, ms).then((e) => e && { x: e.x + e.w / 2, y: e.y + e.h / 2 });
  if (!p) return false;
  await run(IDB, ['ui', 'tap', String(Math.round(p.x)), String(Math.round(p.y)), '--udid', UDID]);
  await sleep(600);
  return true;
}

export async function rawType(text: string) {
  await run(IDB, ['ui', 'text', text, '--udid', UDID]);
  await sleep(300);
}

export async function openLink(path: string, wait = 2000) {
  await run('xcrun', ['simctl', 'openurl', UDID, `dentacarve://${path}`]);
  await sleep(wait);
}


/** Focus the first text field and type `text`, then check the field says exactly that
 *  (typing can drop keys under load: never send a half-typed identifier). A harmless
 *  probe key checks focus first: stray keys reach the React Native dev menu. */
async function typeInFirstField(text: string): Promise<void> {
  const field = async () => (await screenElements()).find((e) => e.type === 'TextField' && e.y > 0 && e.y < 926);
  for (let i = 0; i < 4; i++) {
    const f = await field();
    if (!f) throw new Error('No text field');
    await rawTap({ x: f.x + f.w / 2, y: f.y + f.h / 2 });
    await sleep(900);
    for (let k = 0; k < 3; k++) {
      await run(IDB, ['ui', 'key-sequence', ...Array(20).fill('42'), '--udid', UDID]).catch(() => null);
      await sleep(300);
    }
    await rawType('x');
    if ((await field())?.value !== 'x') continue; // no focus, or not cleared
    await run(IDB, ['ui', 'key-sequence', '42', '--udid', UDID]).catch(() => null);
    await sleep(300);
    for (let j = 0; j < text.length; j += 4) {
      await rawType(text.slice(j, j + 4));
      await sleep(150);
    }
    await sleep(500);
    if ((await field())?.value === text) return;
  }
  throw new Error(`Could not type "${text}" reliably`);
}

/** Labels in the language the app is in now (taken from the screen, so any language works). */
const LOCALES: HelpLocale[] = ['en', 'ar', 'fr', 'ru'];
const anyLang = (key: string) => new RegExp(`^(${LOCALES.map((l) => escape(appLabel(l, key))).join('|')})$`);

/** Sign out of the app (Account → Sign out → confirm). */
export async function signOutRaw(): Promise<void> {
  if (await rawFind(anyLang('auth.login.title'), 1000)) return; // already signed out
  await openLink('app/account', 2500);
  for (let i = 0; i < 6 && !(await rawFind(anyLang('common.actions.signOut'), 500)); i++) {
    await drag(214, 760, 214, 160, 0.4);
    await sleep(700);
  }
  if (!(await rawTap(anyLang('common.actions.signOut')))) throw new Error('No "Sign out" on the Account screen');
  await sleep(800);
  // The alert's destructive button has the same label.
  const alertBtn = (await screenElements()).filter((e) => anyLang('common.actions.signOut').test(e.label)).sort((a, b) => a.y - b.y)[0];
  if (alertBtn) await rawTap({ x: alertBtn.x + alertBtn.w / 2, y: alertBtn.y + alertBtn.h / 2 });
  await sleep(2500);
  if (!(await rawFind(anyLang('auth.login.title'), 8000))) throw new Error('Did not reach the sign-in screen');
}

/**
 * Sign in as the demo dentist by email (the dev build fills the code in).
 * Only ever the demo dentist: these videos never use another identity.
 */
export async function signInDemoRaw(): Promise<void> {
  const email = 'dr.demo@dentacarve.local';
  if (!(await rawFind(anyLang('auth.login.title'), 5000))) {
    // Guest mode: open the sign-in screen from the Account tab.
    await openLink('app/account', 2000);
    await rawTap(anyLang('common.actions.signIn'), 4000);
  }
  if (await rawFind(anyLang('auth.login.useEmail'), 3000)) await rawTap(anyLang('auth.login.useEmail'));
  for (let attempt = 0; attempt < 4; attempt++) {
    await typeInFirstField(email);
    await rawTap(anyLang('auth.login.sendCode'), 4000);
    if (await rawFind(anyLang('auth.login.verify'), 8000)) break;
    await sleep(31_000); // one code per 30 s per account
  }
  await sleep(1500);
  await rawTap(anyLang('auth.login.verify'), 8000);
  for (let i = 0; i < 30; i++) {
    if (await rawFind(anyLang('common.tabs.Cases'), 1000)) return;
  }
  throw new Error('Sign-in did not finish');
}

/** Long-press a point (off camera). */
export async function rawLongPress(x: number, y: number, seconds = 1.2) {
  await run(IDB, ['ui', 'tap', String(Math.round(x)), String(Math.round(y)), '--duration', String(seconds), '--udid', UDID]);
  await sleep(1200);
}

/**
 * The app's built-in demo mode (an in-app sample backend: nothing is sent to the
 * API, no account or organisation is created). Switched by long-pressing the logo
 * on the sign-in screen. `reset` also clears the sample data, so the next sign-in
 * is a first sign-in (→ "Set up your practice").
 */
export async function setDemoModeRaw(on: boolean, reset = false): Promise<void> {
  if (!(await rawFind(anyLang('auth.login.title'), 5000))) throw new Error('Not on the sign-in screen');
  await rawLongPress(70, 82);
  const title = anyLang(on ? 'auth.login.demoOnTitle' : 'auth.login.demoOffTitle');
  if (!(await rawFind(title, 4000))) {
    // Already in that mode (the alert offers the other way): close it.
    if (await rawFind(anyLang(on ? 'auth.login.demoOffTitle' : 'auth.login.demoOnTitle'), 1000)) {
      await rawTap(anyLang('common.actions.cancel'));
      return;
    }
    throw new Error('Demo mode alert did not open');
  }
  await rawTap(anyLang(on && reset ? 'auth.login.resetSample' : on ? 'auth.login.turnOn' : 'auth.login.turnOff'));
  await sleep(1500);
}

/** Sign in to the demo-mode sample backend with the demo dentist's number
 *  (the app fills the code in). */
export async function signInMockRaw(): Promise<void> {
  if (await rawFind(anyLang('auth.login.usePhone'), 1500)) await rawTap(anyLang('auth.login.usePhone'));
  // The demo dentist's number (digits are safe to type even if focus is lost).
  for (let i = 0; i < 3 && !(await rawFind(anyLang('auth.login.verify'), 500)); i++) {
    const phone = (await screenElements()).find((e) => e.type === 'TextField');
    if (!phone) throw new Error('No phone field');
    await rawTap({ x: phone.x + phone.w / 2, y: phone.y + phone.h / 2 });
    await sleep(900);
    await run(IDB, ['ui', 'key-sequence', ...Array(14).fill('42'), '--udid', UDID]).catch(() => null);
    await rawType('9876543210');
    await rawTap(anyLang('auth.login.sendCode'), 4000);
    await sleep(2500);
  }
  await rawTap(anyLang('auth.login.verify'), 8000);
  await sleep(3000);
}

/** After the set-up-practice video: leave demo mode and sign the demo dentist back in. */
export async function leaveDemoRaw(): Promise<void> {
  if (await rawFind(anyLang('auth.onboarding.differentNumber'), 3000)) {
    await rawTap(anyLang('auth.onboarding.differentNumber'));
    await sleep(2500);
  }
  if (!(await rawFind(anyLang('auth.login.title'), 3000))) await signOutRaw();
  await setDemoModeRaw(false);
  await signInDemoRaw();
}

/** Is the app on "Set up your practice" (any language)? */
export const onOnboardingRaw = async () => !!(await rawFind(anyLang('auth.onboarding.title'), 1500));

/** Backspace `n` times in the focused field. */
export async function clearField(n: number): Promise<void> {
  await run(IDB, ['ui', 'key-sequence', ...Array(n).fill('42'), '--udid', UDID]).catch(() => null);
  await sleep(300);
}
