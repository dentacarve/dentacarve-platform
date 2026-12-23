/** Case status → customer label, chip tone, list filter and next action (web + mobile). */
import { DEFAULT_WORKFLOW } from '../seed/workflow';

/** Chip tone (a subset of the mobile theme Tone; web maps it to Badge variants). */
export type StatusTone = 'neutral' | 'success' | 'warning' | 'danger' | 'review';

const statusDef = (code: string) => DEFAULT_WORKFLOW.statuses.find((x) => x.code === code);

/** Workflow category → chip tone; preview-ready/review gets the lime "review" tone. */
export function statusTone(status: string): StatusTone {
  const s = statusDef(status);
  if (!s) return 'neutral';
  if (status === 'ON_HOLD' || status === 'CANCELLED' || status === 'REMAKE_REQUESTED')
    return 'danger';
  if (s.category === 'review') return 'review';
  if (status === 'FILES_RELEASED' || status === 'COMPLETED' || status === 'PAID') return 'success';
  if (s.category === 'payment') return 'warning';
  return 'neutral';
}

/** Customer-facing label from the default workflow (customerLabel wins). */
export function customerStatusLabel(status: string, fallback?: string): string {
  const s = statusDef(status);
  return s?.customerLabel ?? s?.label ?? fallback ?? status;
}

/** Case list tabs. Mobile uses active/review/done; web adds "all". */
export type CaseFilter = 'active' | 'review' | 'done' | 'all';

export function caseMatchesFilter(status: string, filter: CaseFilter): boolean {
  if (filter === 'all') return true;
  const cat = statusDef(status)?.category ?? 'production';
  const done = cat === 'done' || status === 'FILES_RELEASED' || status === 'CANCELLED';
  if (filter === 'done') return done;
  if (filter === 'review')
    return cat === 'review' || status === 'AWAITING_PAYMENT' || status === 'APPROVED';
  return !done && cat !== 'draft';
}

/** What the customer must do next on a case (dashboard "Needs your attention"). */
export type CaseAction = 'review' | 'info' | 'pay' | 'verifying' | null;

export function caseAction(status: string): CaseAction {
  if (status === 'PREVIEW_READY') return 'review';
  if (status === 'ON_HOLD') return 'info';
  if (status === 'AWAITING_PAYMENT') return 'pay';
  if (status === 'PAYMENT_VERIFICATION') return 'verifying';
  return null;
}
