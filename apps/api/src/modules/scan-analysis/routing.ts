/**
 * Pure routing helpers for the scan pre-check: verdict from admin thresholds,
 * suggested case type (for imports / customers who picked nothing yet) and the
 * designer-minute estimate used by assignment. All numbers come from settings
 * (scans.quality, ai.routing) — nothing hard-coded beyond the registry defaults.
 */
import type { ScanVerdict, SettingValue } from '@dd/shared';

export interface ReportLike {
  score: number;
  issues: { code: string; severity: string; data?: Record<string, unknown> }[];
  jaw?: { value: string };
  toothRegions?: number | null;
  scanType?: string;
  mesh?: Record<string, unknown>;
}

export function verdictFor(r: ReportLike, q: SettingValue<'scans.quality'>): ScanVerdict {
  if (r.score < q.blockBelowScore) return 'BLOCK';
  if (q.blockOnErrorIssues && r.issues.some((i) => i.severity === 'error')) return 'BLOCK';
  if (r.score < q.warnBelowScore || r.issues.some((i) => i.severity === 'error')) return 'WARN';
  return 'OK';
}

/** First sentence of an issue message; dots inside numbers ("0.89 mm") don't end it. */
export function firstSentence(message: string): string {
  return message.split(/\.(?=\s|$)/)[0]!.trim();
}

/**
 * The one-line summary shown to users, rebuilt from the verdict (admin
 * thresholds, re-derived on read) so it never contradicts the badge — the
 * analyser's own summary only knows issue severities, not the score cut-offs.
 */
export function summaryFor(
  verdict: ScanVerdict | null,
  issues: { severity: string; message: string }[],
): string | null {
  if (!verdict) return null;
  const notable = issues
    .filter((i) => i.severity === 'error' || i.severity === 'warn')
    .map((i) => firstSentence(i.message));
  if (verdict === 'OK' && !notable.length) return 'Scan looks good.';
  const lead =
    verdict === 'BLOCK'
      ? 'Scan quality is too low — please send a rescan'
      : verdict === 'WARN'
        ? 'Scan has problems that may need a rescan'
        : 'Scan is usable with minor issues';
  return notable.length ? `${lead}: ${notable.join('; ')}.`.slice(0, 400) : `${lead}.`;
}

const ORDER: Record<ScanVerdict, number> = { OK: 0, WARN: 1, BLOCK: 2 };
export function worstVerdict(vs: (ScanVerdict | null | undefined)[]): ScanVerdict | null {
  let w: ScanVerdict | null = null;
  for (const v of vs) if (v && (!w || ORDER[v] > ORDER[w])) w = v;
  return w;
}

/**
 * Case type suggestion from geometry when the customer/vendor gave none.
 * Conservative: crown unless the scan clearly looks like an arch-level case.
 */
export function suggestCaseType(r: ReportLike, current?: string | null, teeth = 0): string {
  if (current) return current;
  if (r.scanType === 'FULL_ARCH' && r.jaw?.value === 'BOTH' && teeth === 0) return 'NIGHT_GUARD';
  if (teeth >= 3) return 'BRIDGE_UNIT';
  return 'CROWN';
}

export function holesOf(r: ReportLike): number {
  const h = r.issues.find((i) => i.code === 'HOLES')?.data?.holes;
  return Array.isArray(h) ? h.length : Number(r.mesh?.holes ?? 0);
}

export function estimateDesignerMinutes(
  caseTypeCode: string,
  units: number,
  reports: ReportLike[],
  cfg: SettingValue<'ai.routing'>,
  warnBelowScore: number,
): number {
  let m = cfg.baseMinutes[caseTypeCode] ?? cfg.defaultBaseMinutes;
  m += Math.max(0, units - 1) * cfg.perExtraUnitMinutes;
  for (const r of reports) {
    m += holesOf(r) * cfg.perHoleMinutes;
    if (r.score < warnBelowScore) m += cfg.lowScoreMinutes;
  }
  if (reports.some((r) => r.jaw?.value === 'BOTH')) m += cfg.bothJawsMinutes;
  return Math.round(m);
}
