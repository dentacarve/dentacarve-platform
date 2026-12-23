/** Invoice / receipt PDF labels in en / ar / fr / ru. */
import { describe, expect, it } from 'vitest';
import { arabicRun, renderPdf, type PdfDocInput } from '../src/modules/billing/invoice-pdf';
import {
  PDF_LABELS,
  PDF_LOCALES,
  fill,
  pdfLabels,
  pdfLocale,
} from '../src/modules/billing/pdf-i18n';

function keysOf(o: object, prefix = ''): string[] {
  return Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object' ? keysOf(v as object, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

const sample = (locale: string): PdfDocInput => {
  const T = pdfLabels(locale);
  return {
    locale,
    title: 'TAX INVOICE',
    number: 'DC/2026-27/00001',
    date: new Date('2026-12-22T10:00:00Z'),
    seller: { name: 'DentaCarve Pvt Ltd', lines: ['Bengaluru, KA'] },
    buyer: { name: 'Smile Clinic', lines: ['Mumbai, MH'] },
    meta: [
      [T.invoiceNo, 'DC/2026-27/00001'],
      [T.date, '2026-12-22'],
    ],
    lines: [
      { description: 'Crown design — DC-1001', sac: '998391', quantity: 1, amount: '₹1,500.00' },
    ],
    totals: [[T.taxableValue, '₹1,271.19']],
    grandTotal: [T.total, '₹1,500.00'],
    footer: [T.inclusiveGst, fill(T.paidRef, { ref: 'pay_123' })],
  };
};

describe('pdf-i18n', () => {
  it('every locale has every label, non-empty', () => {
    const en = keysOf(PDF_LABELS.en).sort();
    for (const l of PDF_LOCALES) {
      expect(keysOf(PDF_LABELS[l]).sort()).toEqual(en);
      for (const k of en) {
        const v = k
          .split('.')
          .reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], PDF_LABELS[l]);
        expect(typeof v === 'string' && v.trim().length > 0, `${l}.${k}`).toBe(true);
      }
      expect(PDF_LABELS[l].paidRef).toContain('{ref}');
    }
  });

  it('matches locale tags and falls back to English', () => {
    expect(pdfLocale('fr-CA')).toBe('fr');
    expect(pdfLocale('ru_RU')).toBe('ru');
    expect(pdfLocale('pt-BR')).toBe('en');
    expect(pdfLocale(null)).toBe('en');
    expect(pdfLabels('ar', false)).toBe(PDF_LABELS.en);
    expect(pdfLabels('ar', true)).toBe(PDF_LABELS.ar);
    expect(pdfLabels('ru').total).toBe('Итого');
  });

  it.each(['en', 'fr', 'ru', 'ar'])('renders a %s invoice PDF', async (l) => {
    const buf = await renderPdf(sample(l));
    expect(Buffer.isBuffer(buf)).toBe(true);
    expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(buf.length).toBeGreaterThan(1000);
  });
});

describe('arabicRun', () => {
  it('keeps Arabic word gaps and pre-reverses Latin runs for the RTL layout', () => {
    expect(arabicRun('تصميم تاج — DC-1001')).toBe('تصميم\u00A0تاج\u00A0—\u00A01001-CD');
    expect(arabicRun('مرجع pay_123.')).toBe('مرجع\u00A0321_yap.');
  });
});
