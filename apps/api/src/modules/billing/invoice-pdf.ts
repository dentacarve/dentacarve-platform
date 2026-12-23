/**
 * Branded invoice / receipt PDFs (pdfkit). Colours come from @dd/design-tokens
 * (forest / lime / mint), fonts are Sora (headings) + Inter (body),
 * bundled in apps/api/assets/fonts (copied from apps/mobile/assets/fonts).
 *
 * Fixed labels follow the reader's language (pdf-i18n.ts). Sora has no
 * Cyrillic (or ₹) glyphs, so Russian headings use Inter SemiBold; Arabic
 * labels need assets/fonts/NotoNaskhArabic-Regular.ttf (OFL, see README there)
 * and are only used when it is present. Data (names, addresses, descriptions)
 * stays in Inter.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { palette } from '@dd/design-tokens';
import PDFDocument from 'pdfkit';
import { type PdfTitle, pdfLabels, pdfLocale } from './pdf-i18n';

const FONT_DIR_CANDIDATES = [
  join(__dirname, '../../../assets/fonts'), // src/modules/billing -> apps/api/assets
  join(__dirname, '../../assets/fonts'),
  join(process.cwd(), 'assets/fonts'),
  join(process.cwd(), 'apps/api/assets/fonts'),
];

function fontDir(): string | null {
  return FONT_DIR_CANDIDATES.find((d) => existsSync(join(d, 'Inter-Regular.ttf'))) ?? null;
}

export const ARABIC_FONT_FILE = 'NotoNaskhArabic-Regular.ttf';

/**
 * Prepare mixed Arabic text for pdfkit, which lays a shaped Arabic string out as one
 * right-to-left run: keep word gaps (no-break spaces) and pre-reverse Latin/number
 * runs (case refs, payment ids) so they read left-to-right after the run is mirrored.
 */
export function arabicRun(t: string): string {
  return t
    .replace(/[A-Za-z0-9][A-Za-z0-9_\-./:]*[A-Za-z0-9]|[A-Za-z0-9]/g, (m) =>
      [...m].reverse().join(''),
    )
    .replace(/ /g, '\u00A0');
}

/** Path of the optional Arabic font, or null when it has not been added. */
export function arabicFontPath(): string | null {
  const dir = fontDir();
  const p = dir ? join(dir, ARABIC_FONT_FILE) : null;
  return p && existsSync(p) ? p : null;
}

export interface PdfParty {
  name: string;
  lines: string[];
}

export interface PdfDocInput {
  title: PdfTitle;
  /** Reader's language for the fixed labels (en | ar | fr | ru; default en). */
  locale?: string;
  number: string;
  date: Date;
  seller: PdfParty;
  buyer: PdfParty;
  meta: [string, string][];
  lines: { description: string; sac?: string | null; quantity: number; amount: string }[];
  totals: [string, string][];
  grandTotal: [string, string];
  footer: string[];
}

export function money(amountMinor: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).format(
      amountMinor / 100,
    );
  } catch {
    return `${currency} ${(amountMinor / 100).toFixed(2)}`;
  }
}

export function renderPdf(input: PdfDocInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: { Title: `${input.title} ${input.number}`, Author: 'DentaCarve' },
      lang: pdfLocale(input.locale),
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const dir = fontDir();
    const locale = pdfLocale(input.locale);
    const arabic = locale === 'ar' ? arabicFontPath() : null;
    const T = pdfLabels(locale, Boolean(arabic));
    // head = brand / Latin headings; num = amounts (needs ₹); label / labelSemi = fixed labels.
    const F = {
      body: 'Helvetica',
      semi: 'Helvetica-Bold',
      head: 'Helvetica-Bold',
      num: 'Helvetica-Bold',
      label: 'Helvetica',
      labelSemi: 'Helvetica-Bold',
      labelHead: 'Helvetica-Bold',
    };
    if (dir) {
      doc.registerFont('Inter', join(dir, 'Inter-Regular.ttf'));
      doc.registerFont('Inter-SemiBold', join(dir, 'Inter-SemiBold.ttf'));
      doc.registerFont('Sora', join(dir, 'Sora-Bold.ttf'));
      F.body = 'Inter';
      F.semi = 'Inter-SemiBold';
      F.head = 'Sora';
      F.num = 'Inter-SemiBold';
      F.label = 'Inter';
      F.labelSemi = 'Inter-SemiBold';
      // Sora has no Cyrillic glyphs.
      F.labelHead = locale === 'ru' ? 'Inter-SemiBold' : 'Sora';
    }
    if (arabic) {
      // fontkit shapes Arabic (joining forms, RTL glyph order) for single-script runs;
      // labels are pure Arabic, so no bidi mixing is needed.
      doc.registerFont('Arabic', arabic);
      F.label = 'Arabic';
      F.labelSemi = 'Arabic';
      F.labelHead = 'Arabic';
    }
    const ARABIC = /[\u0600-\u06FF]/;
    if (arabic) {
      // pdfkit drops plain spaces inside a shaped right-to-left run; a no-break
      // space keeps the gap between Arabic words.
      const text = doc.text.bind(doc) as (...a: unknown[]) => typeof doc;
      (doc as unknown as { text: (...a: unknown[]) => typeof doc }).text = (
        t: unknown,
        ...rest: unknown[]
      ) => text(typeof t === 'string' && ARABIC.test(t) ? arabicRun(t) : t, ...rest);
    }
    /** Label font for this text: Arabic only for text with Arabic letters (data like "SAC", tax names stay Latin). */
    const lf = (text: string, kind: 'label' | 'labelSemi' | 'labelHead') =>
      arabic && !ARABIC.test(text)
        ? kind === 'label'
          ? F.body
          : kind === 'labelSemi'
            ? F.semi
            : F.head
        : F[kind];
    const W = doc.page.width;
    const L = 48;
    const R = W - 48;

    // Header band: deep forest with a lime accent stripe.
    doc.rect(0, 0, W, 96).fill(palette.forest900);
    doc.rect(0, 96, W, 4).fill(palette.lime400);
    doc.font(F.head).fontSize(22).fillColor(palette.textOnDark).text('DentaCarve', L, 34);
    doc
      .font(lf(T.titles[input.title], 'labelSemi'))
      .fontSize(10)
      .fillColor(palette.lime300)
      .text(T.titles[input.title], L, 40, { width: R - L, align: 'right' });
    doc
      .font(F.body)
      .fontSize(9)
      .fillColor(palette.mutedOnDark)
      .text(input.number, L, 56, { width: R - L, align: 'right' });

    // Parties
    let y = 124;
    const col = (x: number, label: string, p: PdfParty) => {
      doc
        .font(lf(label, 'labelSemi'))
        .fontSize(8)
        .fillColor(palette.mutedOnLight)
        .text(label.toLocaleUpperCase(locale), x, y);
      doc
        .font(F.semi)
        .fontSize(11)
        .fillColor(palette.ink)
        .text(p.name, x, y + 12, { width: 230 });
      doc.font(F.body).fontSize(9).fillColor(palette.mutedOnLight);
      let yy = doc.y + 2;
      for (const l of p.lines.filter(Boolean)) {
        doc.text(l, x, yy, { width: 230 });
        yy = doc.y;
      }
      return yy;
    };
    const y1 = col(L, T.from, input.seller);
    const y2 = col(W / 2 + 10, T.billTo, input.buyer);
    y = Math.max(y1, y2) + 16;

    // Meta chips (mint card)
    const metaH = 18 + Math.ceil(input.meta.length / 3) * 30;
    doc.roundedRect(L, y, R - L, metaH, 8).fill(palette.card);
    input.meta.forEach(([k, v], i) => {
      const cx = L + 14 + (i % 3) * ((R - L - 28) / 3);
      const cy = y + 10 + Math.floor(i / 3) * 30;
      doc
        .font(lf(k, 'labelSemi'))
        .fontSize(7)
        .fillColor(palette.mutedOnLight)
        .text(k.toLocaleUpperCase(locale), cx, cy);
      doc
        .font(F.body)
        .fontSize(9.5)
        .fillColor(palette.ink)
        .text(v, cx, cy + 10, { width: (R - L - 28) / 3 - 8 });
    });
    y += metaH + 18;

    // Lines table
    doc.rect(L, y, R - L, 22).fill(palette.forest800);
    doc.fontSize(8.5).fillColor(palette.textOnDark);
    doc.font(lf(T.description, 'labelSemi')).text(T.description, L + 10, y + 7);
    doc.font(lf(T.sac, 'labelSemi')).text(T.sac, L + 300, y + 7);
    doc.font(lf(T.qty, 'labelSemi')).text(T.qty, L + 360, y + 7);
    doc
      .font(lf(T.amount, 'labelSemi'))
      .text(T.amount, L, y + 7, { width: R - L - 10, align: 'right' });
    y += 22;
    input.lines.forEach((ln, i) => {
      // Line descriptions carry translated case-type names, so they may be Arabic.
      doc.font(arabic && ARABIC.test(ln.description) ? 'Arabic' : F.body).fontSize(9.5);
      const h = Math.max(22, doc.heightOfString(ln.description, { width: 280 }) + 12);
      if (i % 2 === 1) doc.rect(L, y, R - L, h).fill(palette.raisedCard);
      doc.fillColor(palette.ink).text(ln.description, L + 10, y + 6, { width: 280 });
      doc
        .font(F.body)
        .fillColor(palette.mutedOnLight)
        .text(ln.sac ?? '', L + 300, y + 6);
      doc.text(String(ln.quantity), L + 360, y + 6);
      doc.fillColor(palette.ink).text(ln.amount, L, y + 6, { width: R - L - 10, align: 'right' });
      y += h;
    });
    doc.moveTo(L, y).lineTo(R, y).lineWidth(0.5).strokeColor(palette.border).stroke();
    y += 10;

    // Totals
    for (const [k, v] of input.totals) {
      doc
        .font(lf(k, 'label'))
        .fontSize(9.5)
        .fillColor(palette.mutedOnLight)
        .text(k, L + 260, y, { width: 150 });
      doc
        .font(F.body)
        .fillColor(palette.ink)
        .text(v, L, y, { width: R - L - 10, align: 'right' });
      y += 16;
    }
    y += 4;
    doc.roundedRect(L + 250, y, R - L - 250, 30, 6).fill(palette.lime400);
    doc
      .font(lf(input.grandTotal[0], 'labelHead'))
      .fontSize(12)
      .fillColor(palette.ink)
      .text(input.grandTotal[0], L + 262, y + 9);
    // Amounts in Inter: Sora has no ₹ glyph.
    doc.font(F.num).text(input.grandTotal[1], L, y + 9, { width: R - L - 12, align: 'right' });
    y += 50;

    doc.fontSize(8.5).fillColor(palette.mutedOnLight);
    for (const f of input.footer.filter(Boolean)) {
      doc.font(lf(f, 'label')).text(f, L, y, { width: R - L });
      y = doc.y + 4;
    }
    doc
      .font(lf(T.computerGenerated, 'label'))
      .fontSize(7.5)
      .fillColor(palette.mutedOnLight)
      .text(T.computerGenerated, L, doc.page.height - 60, {
        width: R - L,
        align: 'center',
      });
    doc.end();
  });
}
