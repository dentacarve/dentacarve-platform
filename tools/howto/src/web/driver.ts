/**
 * Website recorder: Playwright drives the real site in the chosen language,
 * shows a visible pointer with click ripples, and holds each step for as long
 * as its voice line runs. Labels come from the site's own message files, so the
 * same script works in every language.
 */
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type BrowserContext, type Locator, type Page } from 'playwright';
import { MESSAGES } from '@/lib/i18n/messages';
import {
  CONSENT_STORAGE_KEY,
  makeConsent,
} from '../../../../packages/shared/src/analytics/consent';
import type { HelpLocale } from '../../../../apps/web/src/content/help/types';
import { holdFor, type Marker } from '../assemble';
import { ACCOUNTS, WEB_URL, WEB_VIEW, WORK, type AccountKey } from '../config';
import { ensureDir, sleep, type Speech } from '../media';

type Msg = typeof MESSAGES.en;

/** Look up a site label by dotted key: m('auth.form.sendCode'). */
export function label(locale: HelpLocale, key: string, vars: Record<string, string | number> = {}): string {
  let v: unknown = MESSAGES[locale] as Msg;
  for (const part of key.split('.')) v = (v as Record<string, unknown> | undefined)?.[part];
  if (typeof v !== 'string') throw new Error(`No message "${key}" for ${locale}`);
  return v.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
}

const POINTER = `
(() => {
  if (window.__dcPointer) return; window.__dcPointer = true;
  const add = () => {
    const s = document.createElement('style');
    s.textContent = '[data-dev-only],nextjs-portal{display:none!important}';
    document.documentElement.appendChild(s);
    const p = document.createElement('div');
    p.id = '__dc_pointer';
    p.style.cssText = 'position:fixed;left:-50px;top:-50px;width:26px;height:26px;z-index:2147483647;pointer-events:none;transition:transform .08s;' +
      'background:url("data:image/svg+xml;utf8,<svg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27><path d=%27M3 2l7 19 2.5-7.5L20 11z%27 fill=%27white%27 stroke=%27black%27 stroke-width=%271.5%27 stroke-linejoin=%27round%27/></svg>") no-repeat;';
    document.documentElement.appendChild(p);
    addEventListener('mousemove', e => { p.style.left = e.clientX - 3 + 'px'; p.style.top = e.clientY - 2 + 'px'; }, true);
    addEventListener('mousedown', e => {
      p.style.transform = 'scale(.85)';
      const r = document.createElement('div');
      r.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;border-radius:50%;border:3px solid #E8B04B;' +
        'left:' + (e.clientX - 22) + 'px;top:' + (e.clientY - 22) + 'px;width:44px;height:44px;opacity:.95;transition:all .5s ease-out;';
      document.documentElement.appendChild(r);
      requestAnimationFrame(() => { r.style.transform = 'scale(1.8)'; r.style.opacity = '0'; });
      setTimeout(() => r.remove(), 600);
    }, true);
    addEventListener('mouseup', () => { p.style.transform = 'scale(1)'; }, true);
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', add); else add();
})();`;

export interface WebCtx {
  page: Page;
  locale: HelpLocale;
  /** Site label in the recording language. */
  m: (key: string, vars?: Record<string, string | number>) => string;
  click: (target: Locator) => Promise<void>;
  type: (target: Locator, text: string) => Promise<void>;
  hover: (target: Locator) => Promise<void>;
  show: (target: Locator) => Promise<void>;
  /** Values prepared before recording (case ids etc.). */
  vars: Record<string, string>;
}

export interface WebFlow {
  article: string;
  /** Demo login used for the recording; null = signed out. */
  account: AccountKey | null;
  /** First page (path), opened before step 1. May use {vars}. */
  start: string;
  /** Create the data the video needs (runs before recording). */
  prepare?: () => Promise<Record<string, string>>;
  /** One action per article step id. A step without an action just holds. */
  steps: Record<string, (c: WebCtx) => Promise<void>>;
}

let lastPos = { x: WEB_VIEW.w / 2, y: WEB_VIEW.h / 2 };

async function moveTo(page: Page, target: Locator): Promise<{ x: number; y: number }> {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error(`Not visible: ${target}`);
  const to = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const dist = Math.hypot(to.x - lastPos.x, to.y - lastPos.y);
  await page.mouse.move(to.x, to.y, { steps: Math.min(40, Math.max(12, Math.round(dist / 18))) });
  lastPos = to;
  return to;
}

function makeCtx(page: Page, locale: HelpLocale, vars: Record<string, string>): WebCtx {
  return {
    page,
    locale,
    vars,
    m: (k, v) => label(locale, k, v),
    async click(t) {
      await moveTo(page, t);
      await sleep(180);
      await page.mouse.down();
      await sleep(70);
      await page.mouse.up();
      await sleep(250);
    },
    async type(t, text) {
      await moveTo(page, t);
      await sleep(120);
      await t.click();
      await t.pressSequentially(text, { delay: 55 });
    },
    async hover(t) {
      await moveTo(page, t);
    },
    async show(t) {
      await t.scrollIntoViewIfNeeded();
      await moveTo(page, t);
    },
  };
}

/** Sign in through the real login page (dev OTP "Fill" button) and keep the cookies. */
async function signIn(ctx: BrowserContext, account: AccountKey, locale: HelpLocale): Promise<void> {
  const page = await ctx.newPage();
  await page.goto(`${WEB_URL}/login?lang=${locale}`);
  await page.getByRole('radio', { name: label(locale, 'auth.form.email') }).click();
  await page.getByRole('textbox').first().fill(ACCOUNTS[account]);
  await page.getByRole('button', { name: label(locale, 'auth.form.sendCode') }).click();
  await page.getByRole('button', { name: label(locale, 'auth.form.fill') }).click({ timeout: 20_000 });
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30_000 });
  await page.close();
}

export interface WebRecording {
  file: string;
  markers: Marker[];
  trimStart: number;
  trimEnd: number;
}

export async function recordWeb(
  flow: WebFlow,
  locale: HelpLocale,
  stepIds: string[],
  speech: Speech[],
  dir: string,
): Promise<WebRecording> {
  ensureDir(dir);
  const vars = (await flow.prepare?.()) ?? {};
  const browser = await chromium.launch({ channel: 'chrome' });
  const base = {
    viewport: { width: WEB_VIEW.w, height: WEB_VIEW.h },
    locale: { en: 'en-IN', ar: 'ar-AE', fr: 'fr-FR', ru: 'ru-RU' }[locale],
    colorScheme: 'light' as const,
  };
  // Sign in off camera, then record in a fresh context with the same cookies.
  // Cached per account (a code can only be asked for every 30 s).
  const cache = flow.account ? path.join(WORK, 'web-sessions', `${flow.account}.json`) : null;
  let state: Awaited<ReturnType<BrowserContext['storageState']>>;
  if (cache && existsSync(cache) && Date.now() - statSync(cache).mtimeMs < 30 * 60_000) {
    state = JSON.parse(readFileSync(cache, 'utf8'));
  } else {
    const login = await browser.newContext(base);
    await login.addCookies([{ name: 'dc_locale', value: locale, url: WEB_URL }]);
    if (flow.account) await signIn(login, flow.account, locale);
    state = await login.storageState();
    await login.close();
    if (cache) {
      ensureDir(path.dirname(cache));
      writeFileSync(cache, JSON.stringify(state));
    }
  }
  // The language comes from the cookie: always the one being recorded.
  state.cookies = state.cookies.filter((ck) => ck.name !== 'dc_locale');

  const ctx = await browser.newContext({
    ...base,
    storageState: state,
    recordVideo: { dir, size: { width: WEB_VIEW.w, height: WEB_VIEW.h } },
  });
  await ctx.addCookies([{ name: 'dc_locale', value: locale, url: WEB_URL }]);
  await ctx.addInitScript(POINTER);
  // Privacy choices already made ("Reject optional"): no banner, and recordings stay out of analytics.
  await ctx.addInitScript(
    ([k, v]) => localStorage.setItem(k, v),
    [CONSENT_STORAGE_KEY, JSON.stringify(makeConsent({ analytics: false, marketing: false }))] as const,
  );
  const page = await ctx.newPage();
  const t0 = Date.now();
  const at = () => Date.now() - t0;
  const start = flow.start.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
  await page.goto(`${WEB_URL}${start}${start.includes('?') ? '&' : '?'}lang=${locale}`);
  await page.waitForLoadState('networkidle').catch(() => undefined);
  if (cache && new URL(page.url()).pathname.startsWith('/login')) {
    rmSync(cache, { force: true });
    await ctx.close();
    await browser.close();
    throw new Error('Saved sign-in expired; run again');
  }
  await sleep(900);
  lastPos = { x: WEB_VIEW.w / 2, y: WEB_VIEW.h / 2 };
  await page.mouse.move(lastPos.x, lastPos.y);

  const c = makeCtx(page, locale, vars);
  const markers: Marker[] = [];
  for (let i = 0; i < stepIds.length; i++) {
    const marker = at();
    markers.push({ index: i, at: marker });
    const action = flow.steps[stepIds[i]!];
    const began = Date.now();
    if (action) await action(c);
    await sleep(holdFor(speech[i]!, Date.now() - began));
  }
  await sleep(600);
  const trimEnd = at();
  const video = page.video();
  await ctx.close();
  await browser.close();
  const raw = await video!.path();
  const file = path.join(dir, 'recording.webm');
  renameSync(raw, file);
  return { file, markers, trimStart: Math.max(0, markers[0]!.at - 500), trimEnd };
}
