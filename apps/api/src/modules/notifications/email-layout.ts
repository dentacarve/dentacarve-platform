/**
 * Minimal branded HTML wrapper for notification e-mails (forest / lime / mint).
 * The text part stays the plain rendered body; this adds lang + dir so Arabic
 * mail clients lay it out right-to-left.
 */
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
  return `<!DOCTYPE html><html lang="${locale}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(input.title)}</title></head><body style="margin:0;background:#F1F7F2;font-family:Inter,-apple-system,'Segoe UI',Tahoma,Arial,sans-serif;color:#10291C"><div dir="${dir}" style="max-width:560px;margin:0 auto;padding:24px;text-align:${align}"><div style="font-family:Sora,Inter,Arial,sans-serif;font-weight:700;font-size:18px;color:#1F4D33;margin-bottom:16px">${esc(input.productName)}</div><div style="background:#ffffff;border-radius:12px;padding:24px;border-top:4px solid #B5E85A"><h1 style="margin:0 0 12px;font-size:20px;line-height:1.3">${esc(input.title)}</h1>${paragraphs}</div><p style="font-size:12px;color:#5B6F62;margin:16px 0 0">${esc(substitute(s.footer, vars))}<br>${esc(substitute(s.manage, vars))}</p></div></body></html>`;
}
