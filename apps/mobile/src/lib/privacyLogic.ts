import type {
  ConsentsResponse,
  DataExportDto,
  DeletionBlocker,
  DeletionStatus as DeletionStatusDto,
  RecordConsentsRequest,
} from '@dd/shared';
import { CONSENT_VERSIONS } from '../config/legal';
import { t } from '../i18n/core';

/** Pure helpers for src/lib/privacy.ts (no RN imports, unit-tested in __tests__/privacy.test.ts). */

export type DeletionState = 'NONE' | 'PENDING' | 'CANCELLED' | 'COMPLETED' | 'BLOCKED';

export interface DeletionStatus {
  state: DeletionState;
  requestedAt: string | null;
  /** When the account is actually erased (end of the grace period). */
  scheduledFor: string | null;
  graceDays: number;
  reason: string | null;
  /** Organisations where the user is the last owner (deletion refused until resolved). */
  blockers: DeletionBlocker[];
}

export const DEFAULT_GRACE_DAYS = 30;

export const DELETION_REASON_CODES = [
  'NOT_NEEDED',
  'SWITCHING',
  'PRIVACY',
  'COST',
  'OTHER',
] as const;
export type DeletionReasonCode = (typeof DELETION_REASON_CODES)[number];

/** Reason options with labels in the active language. */
export function deletionReasons(): { code: DeletionReasonCode; label: string }[] {
  return DELETION_REASON_CODES.map((code) => ({
    code,
    label: t(`account.delete.reasons.${code}`),
  }));
}

const STATE_BY_STATUS: Record<string, DeletionState> = {
  REQUESTED: 'PENDING',
  CANCELLED: 'CANCELLED',
  COMPLETED: 'COMPLETED',
  BLOCKED: 'BLOCKED',
};

/** GET/POST /v1/me/deletion-request → one view model. Pure + tested. */
export function normalizeDeletion(raw: DeletionStatusDto | null | undefined): DeletionStatus {
  const graceDays = raw?.graceDays && raw.graceDays > 0 ? raw.graceDays : DEFAULT_GRACE_DAYS;
  const r = raw?.request ?? null;
  return {
    state: r ? (STATE_BY_STATUS[r.status] ?? 'NONE') : 'NONE',
    requestedAt: r?.requestedAt ?? null,
    scheduledFor: r?.scheduledFor ?? null,
    graceDays,
    reason: r?.reason ?? null,
    blockers: raw?.blockers ?? [],
  };
}

/** Whole days until the scheduled erase (0 when due; null when unknown). */
export function daysUntil(iso: string | null, now: number = Date.now()): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return Math.max(0, Math.ceil((t - now) / 86_400_000));
}

/** Free-text reason sent to the API: "<CODE>: note" (note trimmed, ≤ 500 chars). */
export function deletionReasonText(
  code: DeletionReasonCode | null,
  note: string,
): string | undefined {
  const n = note.trim().slice(0, 500);
  if (!code && !n) return undefined;
  if (!code) return n;
  return n ? `${code}: ${n}` : code;
}

/** "Demo Dental Clinic (3 open cases)" lines for the last-owner blocker message. */
export function blockerText(blockers: readonly DeletionBlocker[]): string {
  return blockers
    .map(
      (b) =>
        `${b.organizationName}${b.activeCases ? ` (${t(b.activeCases === 1 ? 'account.delete.openCase' : 'account.delete.openCases', { count: b.activeCases })})` : ''}`,
    )
    .join(', ');
}

export type ExportView =
  | { kind: 'ready'; url: string; expiresAt: string | null }
  | { kind: 'pending' }
  | { kind: 'failed'; message: string | null }
  | { kind: 'none' };

/** Data export (async ZIP) → what the Account row shows / does. Pure + tested. */
export function exportView(
  e: DataExportDto | null | undefined,
  now: number = Date.now(),
): ExportView {
  if (!e) return { kind: 'none' };
  if (e.status === 'READY' && e.downloadUrl) {
    if (e.expiresAt && Date.parse(e.expiresAt) <= now) return { kind: 'none' };
    return { kind: 'ready', url: e.downloadUrl, expiresAt: e.expiresAt };
  }
  if (e.status === 'QUEUED') return { kind: 'pending' };
  if (e.status === 'FAILED') return { kind: 'failed', message: e.error };
  return { kind: 'none' };
}

/** POST /v1/me/consents body for sign-up: TERMS + PRIVACY accepted, MARKETING as chosen (opt-in). */
export function consentPayload(
  marketing: boolean,
  versions: { terms: string; privacy: string } = CONSENT_VERSIONS,
  source: NonNullable<RecordConsentsRequest['source']> = 'signup',
): RecordConsentsRequest {
  return {
    consents: [
      { kind: 'TERMS', version: versions.terms, granted: true },
      { kind: 'PRIVACY', version: versions.privacy, granted: true },
      { kind: 'MARKETING', granted: marketing },
    ],
    source,
  };
}

/** Current marketing opt-in from GET /v1/me/consents. */
export function marketingOptIn(c: ConsentsResponse | null | undefined): boolean {
  return !!c?.current.find((x) => x.kind === 'MARKETING')?.granted;
}
