/**
 * Phase 4 (integrations-ai): pure helpers for the Connected scanners screen and
 * the scan pre-check card. No React Native imports, so they unit-test in node.
 */
import type {
  CaseScanQuality,
  ConnectorInfo,
  ScannerConnectionDto,
  ScannerImportDto,
  ScanAnalysisDto,
} from '@dd/shared';
import type { Tone } from '../theme/tones';
import { t } from '../i18n/core';

type Verdict = NonNullable<CaseScanQuality['verdict']>;

/** Verdict badge: OK → green, WARN → amber, BLOCK → red; null (nothing finished) → neutral. */
export function verdictView(
  verdict: Verdict | null | undefined,
  pending = false,
): { label: string; tone: Tone } {
  if (pending && !verdict)
    return { label: t('account.scanners.verdict.checking'), tone: 'neutral' };
  switch (verdict) {
    case 'OK':
      return { label: t('account.scanners.verdict.ok'), tone: 'success' };
    case 'WARN':
      return { label: t('account.scanners.verdict.warn'), tone: 'warning' };
    case 'BLOCK':
      return { label: t('account.scanners.verdict.block'), tone: 'danger' };
    default:
      return { label: t('account.scanners.verdict.none'), tone: 'neutral' };
  }
}

/** One file row: score/100 when done, else a status word. */
export function fileScoreLabel(f: Pick<ScanAnalysisDto, 'status' | 'score'>): string {
  if (f.status === 'DONE')
    return f.score == null ? t('account.scanners.file.done') : `${f.score}/100`;
  if (f.status === 'PENDING' || f.status === 'RUNNING') return t('account.scanners.file.checking');
  if (f.status === 'FAILED') return t('account.scanners.file.failed');
  return t('account.scanners.file.skipped');
}

/** Poll every 3 s while the worker is still analysing. */
export function scanQualityRefetchInterval(
  q: Pick<CaseScanQuality, 'pending'> | undefined,
): number | false {
  return q?.pending ? 3_000 : false;
}

/**
 * Comma/space separated FDI numbers → sorted unique list. Returns an error
 * message instead when any entry is not a valid permanent-tooth FDI number.
 */
export function parseTeethInput(text: string): { teeth: number[]; error: string | null } {
  const parts = text
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!parts.length) return { teeth: [], error: t('account.scanners.teeth.empty') };
  const out = new Set<number>();
  for (const p of parts) {
    const n = Number(p);
    const q = Math.floor(n / 10);
    const unit = n % 10;
    if (!/^\d{2}$/.test(p) || q < 1 || q > 4 || unit < 1 || unit > 8) {
      return { teeth: [], error: t('account.scanners.teeth.invalid', { value: p }) };
    }
    out.add(n);
  }
  return { teeth: [...out].sort((a, b) => a - b), error: null };
}

export type ConnectorAction = 'connect' | 'connected' | 'coming-soon';

/** What the connector row offers given current connections. */
export function connectorAction(
  c: Pick<ConnectorInfo, 'code' | 'availability' | 'enabled'>,
  connections: Pick<ScannerConnectionDto, 'connector' | 'status'>[],
): ConnectorAction {
  if (c.availability === 'PARTNER_REQUIRED' || !c.enabled) return 'coming-soon';
  if (connections.some((x) => x.connector === c.code && x.status !== 'DISCONNECTED'))
    return 'connected';
  return 'connect';
}

export function connectionStatusView(s: ScannerConnectionDto['status']): {
  label: string;
  tone: Tone;
} {
  switch (s) {
    case 'ACTIVE':
      return { label: t('account.scanners.connection.ACTIVE'), tone: 'success' };
    case 'NEEDS_REAUTH':
      return { label: t('account.scanners.connection.NEEDS_REAUTH'), tone: 'warning' };
    case 'ERROR':
      return { label: t('account.scanners.connection.ERROR'), tone: 'danger' };
    default:
      return { label: t('account.scanners.connection.DISCONNECTED'), tone: 'neutral' };
  }
}

export function importStatusView(s: ScannerImportDto['status']): { label: string; tone: Tone } {
  switch (s) {
    case 'NEW':
      return { label: t('account.scanners.import.NEW'), tone: 'review' };
    case 'IMPORTING':
      return { label: t('account.scanners.import.IMPORTING'), tone: 'neutral' };
    case 'IMPORTED':
      return { label: t('account.scanners.import.IMPORTED'), tone: 'success' };
    case 'ATTACHED':
      return { label: t('account.scanners.import.ATTACHED'), tone: 'success' };
    case 'FAILED':
      return { label: t('account.scanners.import.FAILED'), tone: 'danger' };
    default:
      return { label: t('account.scanners.import.IGNORED'), tone: 'neutral' };
  }
}

/** NEW / FAILED imports can become an order. */
export function canCreateOrder(s: ScannerImportDto['status']): boolean {
  return s === 'NEW' || s === 'FAILED';
}
