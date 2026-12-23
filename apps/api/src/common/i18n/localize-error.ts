/**
 * Error messages in the caller's language. Services keep throwing English
 * (AppError); the error filter maps the English text to a stable messageKey +
 * params via the API_MESSAGES patterns and renders the caller's language.
 * Unknown messages: English stays for 'en', other languages get the generic
 * message for the error code (still with the stable `code`).
 */
import { type AppLocale, type ErrorCode, matchAppLocale } from '@dd/shared';
import { API_MESSAGES, type ApiMessageDef, GENERIC_ERROR_MESSAGES } from './api-messages';

interface Compiled {
  def: ApiMessageDef;
  re: RegExp;
  params: string[];
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

let compiled: Compiled[] | null = null;
function patterns(): Compiled[] {
  if (compiled) return compiled;
  compiled = API_MESSAGES.map((def) => {
    const params: string[] = [];
    const src = def.en
      .split(/(\{[a-zA-Z0-9_]+\})/)
      .map((part) => {
        const m = /^\{([a-zA-Z0-9_]+)\}$/.exec(part);
        if (!m) return escapeRe(part);
        params.push(m[1]!);
        return '([\\s\\S]+?)';
      })
      .join('');
    return { def, re: new RegExp(`^${src}$`), params };
  });
  return compiled;
}

const fill = (s: string, p: Record<string, string>) =>
  s.replace(/\{([a-zA-Z0-9_]+)\}/g, (m, k: string) => p[k] ?? m);

/** The catalogue entry for an English message, with its params; null when unknown. */
export function matchApiMessage(
  english: string,
): { key: string; params: Record<string, string>; def: ApiMessageDef } | null {
  for (const c of patterns()) {
    const m = c.re.exec(english);
    if (!m) continue;
    const params: Record<string, string> = {};
    c.params.forEach((name, i) => (params[name] = m[i + 1]!));
    return { key: c.def.key, params, def: c.def };
  }
  return null;
}

export function localizeErrorMessage(
  code: string,
  english: string,
  locale: string | null | undefined,
): { message: string; messageKey?: string; params?: Record<string, string> } {
  const l: AppLocale = matchAppLocale(locale) ?? 'en';
  const hit = matchApiMessage(english);
  if (hit) {
    const params = Object.keys(hit.params).length ? hit.params : undefined;
    return {
      message: l === 'en' ? english : fill(hit.def[l], hit.params),
      messageKey: hit.key,
      ...(params ? { params } : {}),
    };
  }
  if (l === 'en') return { message: english };
  const generic = GENERIC_ERROR_MESSAGES[code as ErrorCode];
  return { message: generic?.[l] ?? english };
}
