/** Verification-code e-mail in the user's language (subject, text, RTL-aware HTML). */
import { isRtlLocale, matchAppLocale } from '@dd/shared';
import { OTP_EMAIL_STRINGS } from '../../modules/notifications/templates.i18n';

const PRODUCT = 'DentaCarve';

function fill(s: string, vars: Record<string, string>): string {
  return s.replace(/\{([a-zA-Z0-9_]+)\}/g, (m, k: string) => vars[k] ?? m);
}

export function otpEmail(
  code: string,
  expiresInMinutes: number,
  locale?: string | null,
): { subject: string; text: string; html: string } {
  const l = matchAppLocale(locale) ?? 'en';
  const s = OTP_EMAIL_STRINGS[l];
  const v = { code, productName: PRODUCT, minutes: String(expiresInMinutes) };
  const intro = fill(s.intro, v);
  const expires = fill(s.expires, v);
  const ignore = fill(s.ignore, v);
  const dir = isRtlLocale(l) ? 'rtl' : 'ltr';
  return {
    subject: fill(s.subject, v),
    text: `${intro} ${code}. ${expires} ${ignore}`,
    html: `<div lang="${l}" dir="${dir}" style="text-align:${dir === 'rtl' ? 'right' : 'left'}"><p>${intro}</p><p dir="ltr" style="font-size:28px;font-weight:700;letter-spacing:4px">${code}</p><p>${expires} ${ignore}</p></div>`,
  };
}
