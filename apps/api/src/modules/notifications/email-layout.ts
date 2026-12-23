/**
 * Minimal branded HTML wrapper for notification e-mails (mint band, deep teal text).
 * The text part stays the plain rendered body; this adds lang + dir so Arabic
 * mail clients lay it out right-to-left.
 */
import { palette } from '@dd/design-tokens';
import { type AppLocale, isRtlLocale, matchAppLocale } from '@dd/shared';
import { EMAIL_LAYOUT_STRINGS } from './templates.i18n';
import { substitute } from './templates';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function emailHtml(input: {
  title: string;
  body: string;
  locale: string | null | undefined;
  productName: string;
}): string {
  const locale: AppLocale = matchAppLocale(input.locale) ?? 'en';
  const dir = isRtlLocale(locale) ? 'rtl' : 'ltr';
  const align = dir === 'rtl' ? 'right' : 'left';
  const s = EMAIL_LAYOUT_STRINGS[locale];
  const vars = { productName: input.productName };
  const paragraphs = input.body
    .split(/\n{2,}/)
    .map((p) => `<p style="margin:0 0 12px">${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
  return `<!DOCTYPE html><html lang="${locale}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(input.title)}</title></head><body style="margin:0;background:${palette.ground};font-family:Hind,-apple-system,'Segoe UI',Tahoma,Arial,sans-serif;color:${palette.ink}"><div dir="${dir}" style="max-width:560px;margin:0 auto;padding:24px;text-align:${align}"><div style="font-weight:700;font-size:20px;color:${palette.teal800};background:${palette.mint200};border-radius:24px 24px 0 0;padding:20px 24px">${esc(input.productName)}</div><div style="background:${palette.card};border-radius:0 0 24px 24px;padding:24px"><h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;color:${palette.teal800}">${esc(input.title)}</h1>${paragraphs}</div><p style="font-size:12px;color:${palette.mutedOnLight};margin:16px 0 0">${esc(substitute(s.footer, vars))}<br>${esc(substitute(s.manage, vars))}</p></div></body></html>`;
}
