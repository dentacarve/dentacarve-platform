/**
 * Report output: CSV (spreadsheet-safe) and a branded PDF (pdfkit, same look
 * as the invoice PDFs: forest header band, lime accent, mint cards, Space
 * Grotesk + Inter). One renderer for every ReportResult — admin reports and
 * the customer / designer statements alike.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { palette } from '@dd/design-tokens';
import {
  formatReportCell,
  formatReportKpi,
  minorDigits,
  reportCurrencyOf,
  type ReportCell,
  type ReportColumn,
  type ReportKpi,
  type ReportResult,
  type ReportRow,
  type ReportSection,
} from '@dd/shared';
import PDFDocument from 'pdfkit';
import { money } from '../billing/invoice-pdf';

// ── Cell formatting ──────────────────────────────────────────────────

const pdfMoney = { money };

/** Human display (PDF, emails) — the shared formatter with the PDF's money symbols. */
export function displayCell(value: ReportCell, col: ReportColumn, row: ReportRow): string {
  return formatReportCell(value, col, row, pdfMoney);
}

export function displayKpi(k: ReportKpi): string {
  return formatReportKpi(k, pdfMoney);
}

// ── CSV ──────────────────────────────────────────────────────────────

/** Spreadsheet formula-injection guard (OWASP): text starting with = + - @ tab CR is prefixed with '. */
export function csvSafe(s: string): string {
  return /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
}

function csvField(v: string): string {
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** Machine-friendly values: money in major units (decimal), credits as decimals, raw numbers. */
export function csvCell(value: ReportCell, col: ReportColumn, row: ReportRow): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return csvField(csvSafe(value));
  if (col.kind === 'money') {
    const cur = reportCurrencyOf(col, row);
    const d = cur ? minorDigits(cur) : 2;
    return (value / 10 ** d).toFixed(d);
  }
  if (col.kind === 'credits') return (value / 100).toFixed(2);
  return String(value);
}

export function sectionToCsv(section: ReportSection): string[] {
  const cols = section.columns.map((c) =>
    c.kind === 'money' ? { ...c, label: `${c.label} (major units)` } : c,
  );
  const lines = [cols.map((c) => csvField(csvSafe(c.label))).join(',')];
  for (const r of section.rows) lines.push(section.columns.map((c) => csvCell(r[c.key] ?? null, c, r)).join(','));
  return lines;
}

/** One CSV per report: a title block, then each section (title row, header, rows, blank line). */
export function reportToCsv(r: ReportResult): Buffer {
  const lines: string[] = [
    csvField(`${r.title}`),
    csvField(`Period ${r.from} to ${r.to} (UTC), grouped by ${r.groupBy}`),
    csvField(`Generated ${r.generatedAt}`),
    '',
  ];
  if (r.kpis.length) {
    lines.push('Summary', 'Metric,Value,Currency');
    for (const k of r.kpis)
      lines.push(
        [
          csvField(csvSafe(k.label)),
          k.value === null ? '' : csvCell(k.value, { key: 'v', label: '', kind: k.kind }, { currency: k.currency ?? null }),
          k.currency ?? '',
        ].join(','),
      );
    lines.push('');
  }
  for (const s of r.sections) {
    lines.push(csvField(csvSafe(s.title)));
    lines.push(...sectionToCsv(s));
    lines.push('');
  }
  for (const n of r.notes) lines.push(csvField(csvSafe(`Note: ${n}`)));
  // UTF-8 BOM so Excel opens ₹ / € correctly.
  return Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`, 'utf8');
}

// ── PDF ──────────────────────────────────────────────────────────────

const FONT_DIR_CANDIDATES = [
  join(__dirname, '../../../assets/fonts'),
  join(__dirname, '../../assets/fonts'),
  join(process.cwd(), 'assets/fonts'),
  join(process.cwd(), 'apps/api/assets/fonts'),
];

/** Chart series colours from the brand ramp (forest -> emerald -> lime). */
export const CHART_SERIES = [palette.forest700, palette.lime500, palette.emerald500, palette.forest950];

export interface PdfOptions {
  /** Eyebrow in the header band, e.g. "ADMIN REPORT" / "MONTHLY STATEMENT". */
  kind: string;
  /** Lines under the title (customer name, period…). */
  subtitle?: string[];
  footer?: string;
  /** Rows per section in the PDF (CSV has them all). */
  maxRowsPerSection?: number;
}

export function renderReportPdf(r: ReportResult, opts: PdfOptions): Promise<Buffer> {
  const maxCols = Math.max(4, ...r.sections.map((s) => s.columns.length));
  const landscape = maxCols > 6;
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: landscape ? 'landscape' : 'portrait',
      margin: 40,
      bufferPages: true,
      info: { Title: `${r.title} ${r.from} – ${r.to}`, Author: 'DentaForge' },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const dir = FONT_DIR_CANDIDATES.find((d) => existsSync(join(d, 'Inter-Regular.ttf')));
    const F = { body: 'Helvetica', semi: 'Helvetica-Bold', head: 'Helvetica-Bold' };
    if (dir) {
      doc.registerFont('Inter', join(dir, 'Inter-Regular.ttf'));
      doc.registerFont('Inter-SemiBold', join(dir, 'Inter-SemiBold.ttf'));
      doc.registerFont('Sora', join(dir, 'Sora-Bold.ttf'));
      F.body = 'Inter';
      F.semi = 'Inter-SemiBold';
      F.head = 'Sora';
    }
    const W = doc.page.width;
    const H = doc.page.height;
    const L = 40;
    const R = W - 40;
    const BOTTOM = H - 50;
    // Brand rule: never pure white paper — every page gets the raised-card ground.
    const paint = () => doc.rect(0, 0, W, H).fill(palette.raisedCard);
    paint();
    doc.on('pageAdded', paint);

    // Header band
    doc.rect(0, 0, W, 92).fill(palette.forest900);
    doc.rect(0, 92, W, 4).fill(palette.lime400);
    doc.font(F.head).fontSize(20).fillColor(palette.textOnDark).text('DentaCarve', L, 24);
    doc.font(F.semi).fontSize(9).fillColor(palette.lime300).text(opts.kind.toUpperCase(), L, 28, { width: R - L, align: 'right' });
    doc.font(F.head).fontSize(14).fillColor(palette.textOnDark).text(r.title, L, 50, { width: R - L, align: 'right' });
    doc
      .font(F.body)
      .fontSize(9)
      .fillColor(palette.mutedOnDark)
      .text(`${r.from} – ${r.to} (UTC)`, L, 70, { width: R - L, align: 'right' });

    let y = 112;
    for (const line of opts.subtitle ?? []) {
      doc.font(F.semi).fontSize(10).fillColor(palette.ink).text(line, L, y, { width: R - L });
      y = doc.y + 2;
    }
    if (opts.subtitle?.length) y += 8;

    const ensure = (h: number) => {
      if (y + h > BOTTOM) {
        doc.addPage();
        y = 40;
      }
    };

    // KPI chips (mint cards)
    if (r.kpis.length) {
      const perRow = landscape ? 4 : 3;
      const gap = 10;
      const cw = (R - L - gap * (perRow - 1)) / perRow;
      r.kpis.forEach((k, i) => {
        if (i % perRow === 0) {
          if (i > 0) y += 62;
          ensure(56);
        }
        const x = L + (i % perRow) * (cw + gap);
        doc.roundedRect(x, y, cw, 54, 8).fill(palette.card);
        doc.rect(x, y + 10, 3, 34).fill(palette.lime500);
        doc.font(F.semi).fontSize(7.5).fillColor(palette.mutedOnLight).text(k.label.toUpperCase(), x + 12, y + 9, { width: cw - 20 });
        doc.font(F.head).fontSize(14).fillColor(palette.ink).text(displayKpi(k), x + 12, y + 22, { width: cw - 20 });
        if (k.hint)
          doc.font(F.body).fontSize(7).fillColor(palette.mutedOnLight).text(k.hint, x + 12, y + 40, { width: cw - 20, height: 10, ellipsis: true });
      });
      y += 72;
    }

    const maxRows = opts.maxRowsPerSection ?? 300;
    for (const s of r.sections) {
      ensure(70);
      doc.font(F.head).fontSize(12).fillColor(palette.forest800).text(s.title, L, y);
      y = doc.y + 2;
      if (s.description) {
        doc.font(F.body).fontSize(8).fillColor(palette.mutedOnLight).text(s.description, L, y, { width: R - L });
        y = doc.y + 4;
      }
      if (s.chart && s.rows.length > 1)
        drawChart(doc, s, { L, R, F, getY: () => y, setY: (v) => (y = v), ensure });
      y = drawTable(doc, s, maxRows, { L, R, F, getY: () => y, setY: (v) => (y = v), ensure });
      y += 14;
    }
    for (const n of r.notes) {
      ensure(20);
      doc.font(F.body).fontSize(8).fillColor(palette.mutedOnLight).text(n, L, y, { width: R - L });
      y = doc.y + 4;
    }

    // Footer on every page
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      // Writing below the bottom margin would make pdfkit add a blank page.
      doc.page.margins.bottom = 0;
      doc
        .font(F.body)
        .fontSize(7)
        .fillColor(palette.mutedOnLight)
        .text(
          `${opts.footer ?? 'Generated by DentaForge'} · ${r.generatedAt.slice(0, 16).replace('T', ' ')} UTC · Page ${i + 1} of ${range.count}`,
          L,
          H - 32,
          { width: R - L, align: 'center', lineBreak: false },
        );
    }
    doc.end();
  });
}

type Doc = PDFKit.PDFDocument;
interface Fonts {
  body: string;
  semi: string;
  head: string;
}

function drawTable(
  doc: Doc,
  s: ReportSection,
  maxRows: number,
  o: { L: number; R: number; F: Fonts; getY: () => number; setY: (y: number) => void; ensure: (h: number) => void },
): number {
  const { L, R, F } = o;
  const width = R - L;
  const cols = s.columns;
  // First (label) column gets double weight.
  const weights = cols.map((c, i) => (i === 0 ? 2 : c.kind === 'text' || c.kind === 'date' ? 1.4 : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  const widths = weights.map((w) => (w / total) * width);
  const numeric = (c: ReportColumn) => c.kind !== 'text' && c.kind !== 'date';
  const header = () => {
    o.ensure(40);
    const y = o.getY();
    doc.rect(L, y, width, 20).fill(palette.forest800);
    let x = L;
    doc.font(F.semi).fontSize(7.5).fillColor(palette.textOnDark);
    cols.forEach((c, i) => {
      doc.text(c.label, x + 5, y + 6, { width: widths[i]! - 10, align: numeric(c) ? 'right' : 'left', lineBreak: false, ellipsis: true });
      x += widths[i]!;
    });
    o.setY(y + 20);
  };
  header();
  if (s.rows.length === 0) {
    doc.font(F.body).fontSize(8.5).fillColor(palette.mutedOnLight).text('No data in this range.', L + 6, o.getY() + 6);
    return o.getY() + 22;
  }
  const rows = s.rows.slice(0, maxRows);
  rows.forEach((row, ri) => {
    const h = 17;
    if (o.getY() + h > doc.page.height - 50) {
      doc.addPage();
      o.setY(40);
      header();
    }
    const y = o.getY();
    if (ri % 2 === 1) doc.rect(L, y, width, h).fill(palette.card);
    let x = L;
    doc.font(F.body).fontSize(8).fillColor(palette.ink);
    cols.forEach((c, i) => {
      doc.text(displayCell(row[c.key] ?? null, c, row), x + 5, y + 5, {
        width: widths[i]! - 10,
        align: numeric(c) ? 'right' : 'left',
        lineBreak: false,
        ellipsis: true,
      });
      x += widths[i]!;
    });
    o.setY(y + h);
  });
  const y = o.getY();
  doc.moveTo(L, y).lineTo(R, y).lineWidth(0.5).strokeColor(palette.border).stroke();
  if (s.rows.length > rows.length || s.truncated) {
    doc
      .font(F.body)
      .fontSize(7.5)
      .fillColor(palette.mutedOnLight)
      .text(`Showing ${rows.length} rows. The CSV export contains every row.`, L, y + 4);
    return y + 16;
  }
  return y + 4;
}

/** Simple bar / line chart of the first chart series (first split value only, so currencies never mix). */
function drawChart(
  doc: Doc,
  s: ReportSection,
  o: { L: number; R: number; F: Fonts; getY: () => number; setY: (y: number) => void; ensure: (h: number) => void },
): void {
  const chart = s.chart!;
  const splitValues = chart.splitBy ? [...new Set(s.rows.map((r) => String(r[chart.splitBy!])))] : [null];
  for (const split of splitValues.slice(0, 2)) {
    const rows = s.rows.filter((r) => split === null || String(r[chart.splitBy!]) === split).slice(0, 40);
    const height = 110;
    o.ensure(height + 30);
    const y = o.getY();
    const L = o.L;
    const width = o.R - o.L;
    doc.roundedRect(L, y, width, height + 22, 8).fill(palette.card);
    const series = chart.series.slice(0, 2);
    const max = Math.max(1, ...rows.flatMap((r) => series.map((k) => Number(r[k] ?? 0))));
    const plotX = L + 12;
    const plotW = width - 24;
    const baseY = y + height;
    const slot = plotW / Math.max(1, rows.length);
    const barW = Math.max(2, Math.min(22, (slot - 4) / series.length));
    rows.forEach((r, i) => {
      series.forEach((k, si) => {
        const v = Math.max(0, Number(r[k] ?? 0));
        const h = (v / max) * (height - 20);
        doc.rect(plotX + i * slot + 2 + si * barW, baseY - h, barW - 1, h).fill(CHART_SERIES[si % CHART_SERIES.length]!);
      });
      if (rows.length <= 16 || i % Math.ceil(rows.length / 12) === 0)
        doc
          .font(o.F.body)
          .fontSize(6)
          .fillColor(palette.mutedOnLight)
          .text(String(r[chart.x] ?? '').slice(0, 12), plotX + i * slot, baseY + 4, { width: Math.max(slot, 30), lineBreak: false });
    });
    doc.moveTo(plotX, baseY).lineTo(plotX + plotW, baseY).lineWidth(0.5).strokeColor(palette.border).stroke();
    const labels = series.map((k) => s.columns.find((c) => c.key === k)?.label ?? k);
    doc
      .font(o.F.semi)
      .fontSize(7)
      .fillColor(palette.mutedOnLight)
      .text(`${labels.join(' / ')}${split ? ` · ${split}` : ''}`, L + 12, y + 6, { width: width - 24, align: 'right' });
    o.setY(y + height + 30);
  }
}
