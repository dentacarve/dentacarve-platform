import { existsSync } from 'node:fs';
import { join } from 'node:path';

/** Hind has no Cyrillic, Greek or arrow glyphs: text with those is drawn in Inter. */
const NOT_IN_HIND = /[\u0370-\u05FF\u2190-\u2BFF]/;

export interface BrandPdfFonts {
  body: string;
  semi: string;
  head: string;
}

/**
 * Register the brand PDF fonts (Hind, with Inter for scripts Hind lacks) and
 * return their names; falls back to Helvetica when the files are missing.
 * `doc.text` then swaps to the matching Inter weight for a string Hind cannot
 * draw (a Russian clinic name on an English invoice), so nothing prints as boxes.
 */
export function registerBrandFonts(doc: PDFKit.PDFDocument, dir: string | null): BrandPdfFonts {
  if (!dir || !existsSync(join(dir, 'Hind-Regular.ttf')))
    return { body: 'Helvetica', semi: 'Helvetica-Bold', head: 'Helvetica-Bold' };
  doc.registerFont('Hind', join(dir, 'Hind-Regular.ttf'));
  doc.registerFont('Hind-SemiBold', join(dir, 'Hind-SemiBold.ttf'));
  doc.registerFont('Inter', join(dir, 'Inter-Regular.ttf'));
  doc.registerFont('Inter-SemiBold', join(dir, 'Inter-SemiBold.ttf'));

  type AnyFn = (...a: unknown[]) => unknown;
  const d = doc as unknown as { font: AnyFn; text: AnyFn; heightOfString: AnyFn };
  let current = '';
  const font = d.font.bind(doc) as AnyFn;
  d.font = (name: unknown, ...rest: unknown[]) => {
    if (typeof name === 'string') current = name;
    return font(name, ...rest);
  };
  const withFallback =
    (fn: AnyFn): AnyFn =>
    (t: unknown, ...rest: unknown[]) => {
      if (!current.startsWith('Hind') || typeof t !== 'string' || !NOT_IN_HIND.test(t))
        return fn(t, ...rest);
      font(current.replace('Hind', 'Inter'));
      const out = fn(t, ...rest);
      font(current);
      return out;
    };
  d.text = withFallback(d.text.bind(doc) as AnyFn);
  d.heightOfString = withFallback(d.heightOfString.bind(doc) as AnyFn);
  return { body: 'Hind', semi: 'Hind-SemiBold', head: 'Hind-SemiBold' };
}
