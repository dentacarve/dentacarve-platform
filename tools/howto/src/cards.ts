/**
 * Caption, title and background images for the videos, drawn by the browser
 * (correct Arabic shaping, brand fonts) and laid over the recording by ffmpeg.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type Page } from 'playwright';
import type { HelpLocale } from '../../../apps/web/src/content/help/types';
import { BRAND, CANVAS, CAPTION_BAND, PHONE_VIEW, ROOT, WEB_VIEW } from './config';

export type Kind = 'web' | 'app';

const LOGO = `data:image/png;base64,${readFileSync(
  path.join(ROOT, 'design/brand-dentacarve/png/dentacarve-logo-on-dark.png'),
).toString('base64')}`;

const FONTS =
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Hind:wght@400;500;600;700&family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=block';

let browser: Browser | null = null;
let page: Page | null = null;

async function canvas(): Promise<Page> {
  if (page) return page;
  browser = await chromium.launch({ channel: 'chrome' });
  page = await browser.newPage({ viewport: { width: CANVAS.w, height: CANVAS.h } });
  return page;
}

export async function closeCards(): Promise<void> {
  await browser?.close();
  browser = null;
  page = null;
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function doc(locale: HelpLocale, body: string, transparent: boolean): string {
  const rtl = locale === 'ar';
  const text =
    locale === 'ar' ? "'IBM Plex Sans Arabic', Inter, sans-serif" : 'Inter, sans-serif';
  // Hind has no Cyrillic or Arabic glyphs.
  const head = locale === 'en' || locale === 'fr' ? 'Hind, Inter, sans-serif' : text;
  return `<!doctype html><html lang="${locale}" dir="${rtl ? 'rtl' : 'ltr'}"><head>
<link rel="stylesheet" href="${FONTS}">
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{width:${CANVAS.w}px;height:${CANVAS.h}px;overflow:hidden;
    background:${transparent ? 'transparent' : BRAND.teal800};font-family:${text};color:#fff}
  .h{font-family:${head}}
  .chip{display:inline-flex;align-items:center;justify-content:center;min-width:92px;height:56px;
    padding:0 18px;border-radius:999px;background:${BRAND.mustard};color:${BRAND.ink};
    font-weight:700;font-size:26px;white-space:nowrap;direction:ltr}
  .ground{position:absolute;inset:0;background:
    radial-gradient(900px 600px at 85% -10%, ${BRAND.teal600} 0%, transparent 60%),
    radial-gradient(700px 500px at -10% 110%, ${BRAND.tealAlt}55 0%, transparent 60%),
    linear-gradient(160deg, ${BRAND.teal800}, ${BRAND.teal900})}
</style></head><body>${body}</body></html>`;
}

async function shoot(
  locale: HelpLocale,
  body: string,
  file: string,
  transparent = true,
): Promise<string> {
  const p = await canvas();
  await p.setContent(doc(locale, body, transparent), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: file, omitBackground: transparent });
  return file;
}

/** Brand background with a frame where the recording goes. */
export function background(kind: Kind, file: string): Promise<string> {
  const frame =
    kind === 'web'
      ? `<div style="position:absolute;left:${WEB_VIEW.x - 6}px;top:${WEB_VIEW.y - 6}px;
          width:${WEB_VIEW.w + 12}px;height:${WEB_VIEW.h + 12}px;border-radius:14px;
          background:${BRAND.teal600};box-shadow:0 20px 60px #0008"></div>`
      : `<div style="position:absolute;left:${phoneX() - 14}px;top:${PHONE_VIEW.y - 14}px;
          width:${phoneW() + 28}px;height:${PHONE_VIEW.h + 28}px;border-radius:64px;
          background:#0d0f0e;box-shadow:0 30px 80px #000a, inset 0 0 0 3px #2b302d"></div>`;
  const logo =
    kind === 'app'
      ? `<img src="${LOGO}" style="position:absolute;right:80px;bottom:56px;height:56px;opacity:.9">`
      : '';
  return shoot('en', `<div class="ground"></div>${frame}${logo}`, file, false);
}

/** A mustard touch ring centred on canvas point (x, y), for phone taps. */
export function tapMark(x: number, y: number, file: string): Promise<string> {
  const r = 34;
  return shoot(
    'en',
    `<div style="position:absolute;left:${Math.round(x - r)}px;top:${Math.round(y - r)}px;width:${r * 2}px;height:${r * 2}px;
      border-radius:50%;border:5px solid ${BRAND.mustard};background:${BRAND.mustard}55;box-shadow:0 0 18px ${BRAND.mustard}aa"></div>`,
    file,
  );
}

/** Phone screen is 1284×2778 (iPhone 14 Plus); scaled to PHONE_VIEW.h. */
export const phoneW = () => Math.round((PHONE_VIEW.h * 1284) / 2778 / 2) * 2;
export const phoneX = () => 300;

export interface CaptionInput {
  locale: HelpLocale;
  kind: Kind;
  n: number;
  total: number;
  text: string;
  /** Article title, shown above the caption on phone videos. */
  title: string;
}

export function caption(c: CaptionInput, file: string): Promise<string> {
  const chip = `<span class="chip">${c.n} / ${c.total}</span>`;
  if (c.kind === 'web') {
    const body = `<div style="position:absolute;left:${WEB_VIEW.x}px;top:${CAPTION_BAND.y}px;
        width:${WEB_VIEW.w}px;height:${CAPTION_BAND.h}px;display:flex;align-items:center;gap:28px;
        padding:0 36px;border-radius:22px;background:${BRAND.tealBar}F2;
        box-shadow:0 10px 40px #0007;border:1px solid ${BRAND.teal600}">
        ${chip}<div style="font-size:${c.text.length > 95 ? 32 : 38}px;line-height:1.3;font-weight:600">${esc(c.text)}</div></div>`;
    return shoot(c.locale, body, file);
  }
  const left = phoneX() + phoneW() + 120;
  const body = `<div style="position:absolute;inset-inline-start:${c.locale === 'ar' ? 80 : left}px;
      width:${CANVAS.w - left - 100}px;top:0;bottom:0;display:flex;flex-direction:column;
      justify-content:center;gap:36px">
      <div class="h" style="font-size:30px;font-weight:600;color:${BRAND.mustard};opacity:.95">${esc(c.title)}</div>
      <div>${chip}</div>
      <div class="h" style="font-size:${c.text.length > 95 ? 50 : 60}px;line-height:1.25;font-weight:700">${esc(c.text)}</div>
    </div>`;
  return shoot(c.locale, body, file);
}

export interface TitleInput {
  locale: HelpLocale;
  kicker: string;
  title: string;
  summary: string;
  badges: string[];
}

export function titleCard(t: TitleInput, file: string): Promise<string> {
  const badges = t.badges
    .map(
      (b) =>
        `<span style="padding:12px 24px;border-radius:999px;border:2px solid ${BRAND.mustard};
          color:${BRAND.mustard};font-size:26px;font-weight:600">${esc(b)}</span>`,
    )
    .join('');
  const body = `<div class="ground"></div>
    <div style="position:absolute;inset:0;padding:120px 160px;display:flex;flex-direction:column;gap:40px;justify-content:center">
      <img src="${LOGO}" style="height:84px;align-self:flex-start">
      <div style="font-size:30px;letter-spacing:.08em;text-transform:uppercase;color:${BRAND.mustard};font-weight:600">${esc(t.kicker)}</div>
      <div class="h" style="font-size:84px;line-height:1.1;font-weight:700;max-width:1500px">${esc(t.title)}</div>
      <div style="font-size:36px;line-height:1.45;max-width:1400px;opacity:.88">${esc(t.summary)}</div>
      <div style="display:flex;gap:16px">${badges}</div>
    </div>`;
  return shoot(t.locale, body, file, false);
}

export function endCard(locale: HelpLocale, text: string, file: string): Promise<string> {
  const body = `<div class="ground"></div>
    <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:48px;text-align:center;padding:0 200px">
      <img src="${LOGO}" style="height:110px">
      <div class="h" style="font-size:52px;line-height:1.35;font-weight:700">${esc(text)}</div>
      <div style="font-size:34px;color:${BRAND.mustard};font-weight:600;direction:ltr">dentacarve.com/help · support@dentacarve.com</div>
    </div>`;
  return shoot(locale, body, file, false);
}
