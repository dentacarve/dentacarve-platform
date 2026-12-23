import { existsSync } from 'node:fs';
import path from 'node:path';
import type { HelpLocale } from './types';

const PUBLIC = path.join(process.cwd(), 'public');

/** The how-to video for an article: the visitor's language, else English, else none. */
export function videoFor(
  locale: HelpLocale,
  id: string,
): { src: string; poster?: string; lang: HelpLocale } | null {
  for (const l of locale === 'en' ? (['en'] as const) : ([locale, 'en'] as const)) {
    const rel = `/help/videos/${l}/${id}.mp4`;
    if (existsSync(path.join(PUBLIC, rel))) {
      const poster = rel.replace(/\.mp4$/, '.jpg');
      return {
        src: rel,
        lang: l,
        poster: existsSync(path.join(PUBLIC, poster)) ? poster : undefined,
      };
    }
  }
  return null;
}

/** The printable guide, when it has been generated (tools/howto pdf). */
export function pdfFor(locale: HelpLocale, audience: string): string | null {
  const rel = `/help/pdf/${locale}/dentacarve-${audience}-guide.pdf`;
  return existsSync(path.join(PUBLIC, rel)) ? rel : null;
}
