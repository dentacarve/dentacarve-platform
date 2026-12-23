/**
 * exocad design bundle helpers (pure; used by the designer workbench and the
 * designer brief). A designer's deliverable is a ZIP with, per case:
 *   `<case> -<FDI>-crown_cad.stl`, `<case> -<FDI>-modeldie.stl`,
 *   `<case> -<FDI>-<FDI>-modelbase.stl`, `<case>.constructionInfo` (XML) and
 *   `<case>.html` (exocad webview preview).
 */
import type { FileKind } from './enums';

export type DesignPart = 'crown' | 'die' | 'base' | 'html' | 'construction' | 'project' | 'other';

export const DESIGN_PART_LABELS: Record<DesignPart, string> = {
  crown: 'Crown',
  die: 'Die',
  base: 'Model base',
  html: 'exocad HTML preview',
  construction: 'constructionInfo',
  project: 'Design ZIP',
  other: 'Other file',
};

/** Valid permanent FDI tooth number (11–48). */
export const isFdi = (n: number): boolean =>
  Number.isInteger(n) && n >= 11 && n <= 48 && n % 10 >= 1 && n % 10 <= 8;

const baseName = (name: string) => name.split(/[\\/]/).pop() ?? name;

/**
 * FDI numbers in an exocad file name: the hyphen-separated two-digit tokens of
 * the part after the case name, e.g. "19c-P -11-21-modelbase.stl" → [11, 21],
 * "19c-P 2-21-crown_cad.stl" → [21].
 */
export function teethFromFileName(name: string): number[] {
  const stem = baseName(name).replace(/\.[^.]+$/, '');
  const tail = stem.includes(' ') ? stem.slice(stem.lastIndexOf(' ') + 1) : stem;
  const out = tail
    .split('-')
    .filter((t) => /^\d{2}$/.test(t))
    .map(Number)
    .filter(isFdi);
  return [...new Set(out)];
}

/** What a file in an exocad bundle is. */
export function designPartOf(name: string): DesignPart {
  const n = baseName(name).toLowerCase();
  if (/\.html?$/.test(n)) return 'html';
  if (/\.constructioninfo(\.xml)?$/.test(n)) return 'construction';
  if (/\.zip$/.test(n)) return 'project';
  if (/\.(stl|ply|obj|3mf)$/.test(n)) {
    if (/crown|cad\b|_cad|coping|bridge|inlay|onlay|veneer/.test(n)) return 'crown';
    if (/modeldie|[-_ ]die\b|\bdie[-_.]/.test(n)) return 'die';
    if (/modelbase|model[-_ ]?base|[-_ ]base\b|\bmodel\b/.test(n)) return 'base';
    return 'crown';
  }
  return 'other';
}

/** Upload kind for each part (DESIGN_HTML is never locked; outputs unlock after payment). */
export function fileKindForPart(part: DesignPart): FileKind | null {
  switch (part) {
    case 'crown':
      return 'OUTPUT_RESTORATION';
    case 'die':
    case 'base':
      return 'OUTPUT_MODEL';
    case 'construction':
      return 'OUTPUT_SIDECAR';
    case 'project':
      return 'OUTPUT_PROJECT';
    case 'html':
      return 'DESIGN_HTML';
    default:
      return null;
  }
}

/** Tooth numbers from a .constructionInfo XML (<Teeth><Tooth><Number>15</Number>…). */
export function teethFromConstructionInfo(xml: string): number[] {
  const out: number[] = [];
  for (const m of xml.matchAll(/<Tooth>[\s\S]*?<Number>\s*(\d+)\s*<\/Number>/g)) {
    const n = Number(m[1]);
    if (isFdi(n) && !out.includes(n)) out.push(n);
  }
  return out;
}

export interface ToothCheck {
  /** Case teeth no design file mentions. */
  missing: number[];
  /** Teeth in the design files that are not on the case. */
  extra: number[];
  ok: boolean;
}

/**
 * Compare the case's teeth with those found in crown file names / the
 * constructionInfo. Model bases and dies span neighbours, so only crowns and
 * the constructionInfo count. Nothing found = nothing to warn about.
 */
export function checkDesignTeeth(caseTeeth: readonly number[], found: readonly number[]): ToothCheck {
  if (!found.length || !caseTeeth.length) return { missing: [], extra: [], ok: true };
  const missing = caseTeeth.filter((t) => !found.includes(t));
  const extra = [...new Set(found)].filter((t) => !caseTeeth.includes(t));
  return { missing, extra, ok: missing.length === 0 && extra.length === 0 };
}
