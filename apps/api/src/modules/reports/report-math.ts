/**
 * Pure report aggregations (no DB): rows in, ReportResult sections out.
 * Kept separate from the Prisma queries so the maths is unit-tested directly.
 * Money never crosses currencies: every money row carries its own currency.
 */
import {
  addMonths,
  bucketOf,
  bucketsBetween,
  monthOf,
  type ReportGroupBy,
  type ReportKpi,
  type ReportRow,
  type ReportSection,
} from '@dd/shared';

const DAY = 86_400_000;

export const pct = (num: number, den: number): number | null =>
  den > 0 ? Math.round((num / den) * 1000) / 10 : null;

export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const i = Math.min(s.length - 1, Math.max(0, Math.ceil((p / 100) * s.length) - 1));
  return s[i]!;
}

export const avg = (values: number[]): number | null =>
  values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;

function sortRows(rows: ReportRow[], ...keys: string[]): ReportRow[] {
  return rows.sort((a, b) => {
    for (const k of keys) {
      const x = a[k];
      const y = b[k];
      if (x === y) continue;
      if (typeof x === 'number' && typeof y === 'number') return y - x; // numbers: descending
      return String(x ?? '').localeCompare(String(y ?? ''));
    }
    return 0;
  });
}

/** Group + sum helper keyed by a composite string. */
class Agg<T extends Record<string, number>> {
  readonly map = new Map<string, { dims: Record<string, string>; v: T }>();
  constructor(private readonly zero: () => T) {}
  add(dims: Record<string, string>, f: (v: T) => void): void {
    const k = JSON.stringify(dims);
    let e = this.map.get(k);
    if (!e) this.map.set(k, (e = { dims, v: this.zero() }));
    f(e.v);
  }
  rows(): ReportRow[] {
    return [...this.map.values()].map((e) => ({ ...e.dims, ...e.v }));
  }
}

// ── Revenue ──────────────────────────────────────────────────────────

export interface RevenuePayment {
  provider: string;
  currency: string;
  amountMinor: number;
  feeMinor: number | null;
  plan: string;
  at: Date;
}
export interface RevenueRefund {
  provider: string;
  currency: string;
  amountMinor: number;
  at: Date;
}

export function revenueSections(
  payments: RevenuePayment[],
  refunds: RevenueRefund[],
  q: { from: string; to: string; groupBy: ReportGroupBy },
): { kpis: ReportKpi[]; sections: ReportSection[] } {
  const zero = () => ({ payments: 0, grossMinor: 0, refundsMinor: 0, feesMinor: 0, netMinor: 0 });
  const byPeriod = new Agg(zero);
  const byProvider = new Agg(zero);
  const byCurrency = new Agg(zero);
  const byPlan = new Agg(() => ({ payments: 0, grossMinor: 0 }));
  for (const p of payments) {
    const add = (v: ReturnType<typeof zero>) => {
      v.payments += 1;
      v.grossMinor += p.amountMinor;
      v.feesMinor += p.feeMinor ?? 0;
      v.netMinor += p.amountMinor - (p.feeMinor ?? 0);
    };
    byPeriod.add({ period: bucketOf(p.at, q.groupBy), currency: p.currency }, add);
    byProvider.add({ provider: p.provider, currency: p.currency }, add);
    byCurrency.add({ currency: p.currency }, add);
    byPlan.add({ plan: p.plan, currency: p.currency }, (v) => {
      v.payments += 1;
      v.grossMinor += p.amountMinor;
    });
  }
  for (const r of refunds) {
    const sub = (v: ReturnType<typeof zero>) => {
      v.refundsMinor += r.amountMinor;
      v.netMinor -= r.amountMinor;
    };
    byPeriod.add({ period: bucketOf(r.at, q.groupBy), currency: r.currency }, sub);
    byProvider.add({ provider: r.provider, currency: r.currency }, sub);
    byCurrency.add({ currency: r.currency }, sub);
  }
  // Show empty periods as zero for every currency seen, so charts have no gaps.
  const currencies = [...new Set(byCurrency.rows().map((r) => String(r.currency)))].sort();
  for (const period of bucketsBetween(q.from, q.to, q.groupBy))
    for (const currency of currencies) byPeriod.add({ period, currency }, () => undefined);

  const money = (key: string, label: string) => ({ key, label, kind: 'money' as const });
  const cur = { key: 'currency', label: 'Currency', kind: 'text' as const };
  const count = { key: 'payments', label: 'Payments', kind: 'int' as const };
  const currencyRows = sortRows(byCurrency.rows(), 'currency');
  return {
    kpis: currencyRows.flatMap((r) => [
      {
        label: `Net revenue (${String(r.currency)})`,
        value: Number(r.netMinor),
        kind: 'money' as const,
        currency: String(r.currency),
        hint: `${Number(r.payments)} payments · after refunds and provider fees`,
      },
    ]),
    sections: [
      {
        key: 'by_period',
        title: 'By period',
        columns: [
          { key: 'period', label: 'Period', kind: 'text' },
          cur,
          count,
          money('grossMinor', 'Gross'),
          money('refundsMinor', 'Refunds'),
          money('feesMinor', 'Provider fees'),
          money('netMinor', 'Net'),
        ],
        rows: byPeriod.rows().sort(
          (a, b) =>
            String(a.period).localeCompare(String(b.period)) ||
            String(a.currency).localeCompare(String(b.currency)),
        ),
        chart: { kind: 'bar', x: 'period', series: ['netMinor'], splitBy: 'currency' },
      },
      {
        key: 'by_provider',
        title: 'By payment provider',
        columns: [
          { key: 'provider', label: 'Provider', kind: 'text' },
          cur,
          count,
          money('grossMinor', 'Gross'),
          money('refundsMinor', 'Refunds'),
          money('netMinor', 'Net'),
        ],
        rows: sortRows(byProvider.rows(), 'currency', 'grossMinor'),
      },
      {
        key: 'by_currency',
        title: 'By currency',
        columns: [
          cur,
          count,
          money('grossMinor', 'Gross'),
          money('refundsMinor', 'Refunds'),
          money('feesMinor', 'Provider fees'),
          money('netMinor', 'Net'),
        ],
        rows: currencyRows,
      },
      {
        key: 'by_plan',
        title: 'By plan',
        description: 'Subscription payments by plan; everything else is pay-per-case.',
        columns: [
          { key: 'plan', label: 'Plan', kind: 'text' },
          cur,
          count,
          money('grossMinor', 'Gross'),
        ],
        rows: sortRows(byPlan.rows(), 'currency', 'grossMinor'),
      },
    ],
  };
}

// ── Case volume & mix ────────────────────────────────────────────────

export interface VolumeCase {
  at: Date;
  caseType: string;
  tier: string;
  source: string;
  status: string;
  isRemake: boolean;
}

export function volumeSections(
  cases: VolumeCase[],
  q: { from: string; to: string; groupBy: ReportGroupBy },
): { kpis: ReportKpi[]; sections: ReportSection[] } {
  const byPeriod = new Agg(() => ({ cases: 0, completed: 0, cancelled: 0, remakes: 0 }));
  for (const b of bucketsBetween(q.from, q.to, q.groupBy)) byPeriod.add({ period: b }, () => undefined);
  const mix = (key: 'caseType' | 'tier' | 'source') => {
    const a = new Agg(() => ({ cases: 0 }));
    for (const c of cases) a.add({ [key]: c[key] }, (v) => (v.cases += 1));
    return sortRows(a.rows(), 'cases').map((r) => ({
      ...r,
      share: pct(Number(r.cases), cases.length),
    }));
  };
  let completed = 0;
  let cancelled = 0;
  let remakes = 0;
  for (const c of cases) {
    const done = c.status === 'COMPLETED' || c.status === 'CLOSED' || c.status === 'FILES_RELEASED';
    const gone = c.status === 'CANCELLED';
    completed += done ? 1 : 0;
    cancelled += gone ? 1 : 0;
    remakes += c.isRemake ? 1 : 0;
    byPeriod.add({ period: bucketOf(c.at, q.groupBy) }, (v) => {
      v.cases += 1;
      v.completed += done ? 1 : 0;
      v.cancelled += gone ? 1 : 0;
      v.remakes += c.isRemake ? 1 : 0;
    });
  }
  const share = { key: 'share', label: 'Share', kind: 'percent' as const };
  const n = { key: 'cases', label: 'Cases', kind: 'int' as const };
  return {
    kpis: [
      { label: 'Cases submitted', value: cases.length, kind: 'int' },
      { label: 'Delivered', value: completed, kind: 'int', hint: 'Files released / completed' },
      { label: 'Cancelled', value: cancelled, kind: 'int' },
      { label: 'Remakes', value: remakes, kind: 'int', hint: `${pct(remakes, cases.length) ?? 0}% of submitted` },
    ],
    sections: [
      {
        key: 'by_period',
        title: 'By period',
        columns: [
          { key: 'period', label: 'Period', kind: 'text' },
          n,
          { key: 'completed', label: 'Delivered', kind: 'int' },
          { key: 'cancelled', label: 'Cancelled', kind: 'int' },
          { key: 'remakes', label: 'Remakes', kind: 'int' },
        ],
        rows: byPeriod.rows().sort((a, b) => String(a.period).localeCompare(String(b.period))),
        chart: { kind: 'bar', x: 'period', series: ['cases', 'completed'] },
      },
      {
        key: 'by_type',
        title: 'By case type',
        columns: [{ key: 'caseType', label: 'Case type', kind: 'text' }, n, share],
        rows: mix('caseType'),
        chart: { kind: 'bar', x: 'caseType', series: ['cases'] },
      },
      {
        key: 'by_tier',
        title: 'By turnaround tier',
        columns: [{ key: 'tier', label: 'Tier', kind: 'text' }, n, share],
        rows: mix('tier'),
      },
      {
        key: 'by_source',
        title: 'By source',
        description: 'Order channel: web, mobile, staff on behalf, scanner-cloud intake…',
        columns: [{ key: 'source', label: 'Source', kind: 'text' }, n, share],
        rows: mix('source'),
      },
    ],
  };
}

// ── SLA ──────────────────────────────────────────────────────────────

export interface SlaCase {
  reference: string;
  caseType: string;
  tier: string;
  tierTargetMinutes: number;
  startedAt: Date | null;
  dueAt: Date | null;
  stoppedAt: Date | null;
  pausedSeconds: number;
  breached: boolean;
}

/** Business turnaround: start -> stop, minus time on hold. */
export function turnaroundMinutes(c: SlaCase): number | null {
  if (!c.startedAt || !c.stoppedAt) return null;
  return Math.max(
    0,
    Math.round((c.stoppedAt.getTime() - c.startedAt.getTime()) / 60_000 - c.pausedSeconds / 60),
  );
}

export function slaSections(
  cases: SlaCase[],
  q: { from: string; to: string; groupBy: ReportGroupBy },
  maxRows: number,
  now = new Date(),
): { kpis: ReportKpi[]; sections: ReportSection[] } {
  const stopped = cases.filter((c) => c.stoppedAt);
  const tiers = new Map<string, { target: number; done: SlaCase[]; openBreached: number }>();
  for (const c of cases) {
    let t = tiers.get(c.tier);
    if (!t) tiers.set(c.tier, (t = { target: c.tierTargetMinutes, done: [], openBreached: 0 }));
    if (c.stoppedAt) t.done.push(c);
    else if (c.breached) t.openBreached += 1;
  }
  const byTier = [...tiers.entries()].map(([tier, t]) => {
    const mins = t.done.map(turnaroundMinutes).filter((m): m is number => m !== null);
    const onTime = t.done.filter((c) => !c.breached).length;
    return {
      tier,
      targetMinutes: t.target,
      completed: t.done.length,
      onTime,
      breached: t.done.length - onTime,
      openBreached: t.openBreached,
      onTimePct: pct(onTime, t.done.length),
      avgMinutes: avg(mins),
      p90Minutes: percentile(mins, 90),
    };
  });
  const byPeriod = new Agg(() => ({ completed: 0, onTime: 0, breached: 0 }));
  for (const b of bucketsBetween(q.from, q.to, q.groupBy)) byPeriod.add({ period: b }, () => undefined);
  for (const c of stopped)
    byPeriod.add({ period: bucketOf(c.stoppedAt!, q.groupBy) }, (v) => {
      v.completed += 1;
      v.onTime += c.breached ? 0 : 1;
      v.breached += c.breached ? 1 : 0;
    });
  const breaches = cases
    .filter((c) => c.breached)
    .map((c) => ({
      reference: c.reference,
      tier: c.tier,
      caseType: c.caseType,
      dueAt: c.dueAt?.toISOString() ?? null,
      stoppedAt: c.stoppedAt?.toISOString() ?? null,
      minutesLate: c.dueAt
        ? Math.max(0, Math.round(((c.stoppedAt ?? now).getTime() - c.dueAt.getTime()) / 60_000))
        : null,
    }))
    .sort((a, b) => (b.minutesLate ?? 0) - (a.minutesLate ?? 0));
  const onTimeAll = stopped.filter((c) => !c.breached).length;
  const allMins = stopped.map(turnaroundMinutes).filter((m): m is number => m !== null);
  return {
    kpis: [
      { label: 'On time', value: pct(onTimeAll, stopped.length), kind: 'percent', hint: `${stopped.length} delivered in range` },
      { label: 'Breaches', value: breaches.length, kind: 'int', hint: 'Delivered late + still open past due' },
      { label: 'Avg turnaround', value: avg(allMins), kind: 'minutes' },
      { label: 'p90 turnaround', value: percentile(allMins, 90), kind: 'minutes' },
    ],
    sections: [
      {
        key: 'by_tier',
        title: 'By turnaround tier',
        columns: [
          { key: 'tier', label: 'Tier', kind: 'text' },
          { key: 'targetMinutes', label: 'Target', kind: 'minutes' },
          { key: 'completed', label: 'Delivered', kind: 'int' },
          { key: 'onTime', label: 'On time', kind: 'int' },
          { key: 'breached', label: 'Late', kind: 'int' },
          { key: 'openBreached', label: 'Open & overdue', kind: 'int' },
          { key: 'onTimePct', label: 'On-time %', kind: 'percent' },
          { key: 'avgMinutes', label: 'Avg turnaround', kind: 'minutes' },
          { key: 'p90Minutes', label: 'p90 turnaround', kind: 'minutes' },
        ],
        rows: byTier.sort((a, b) => a.targetMinutes - b.targetMinutes),
        chart: { kind: 'bar', x: 'tier', series: ['onTime', 'breached'] },
      },
      {
        key: 'by_period',
        title: 'By period',
        columns: [
          { key: 'period', label: 'Period', kind: 'text' },
          { key: 'completed', label: 'Delivered', kind: 'int' },
          { key: 'onTime', label: 'On time', kind: 'int' },
          { key: 'breached', label: 'Late', kind: 'int' },
          { key: 'onTimePct', label: 'On-time %', kind: 'percent' },
        ],
        rows: byPeriod
          .rows()
          .map((r): ReportRow => ({ ...r, onTimePct: pct(Number(r.onTime), Number(r.completed)) }))
          .sort((a, b) => String(a.period).localeCompare(String(b.period))),
        chart: { kind: 'line', x: 'period', series: ['onTime', 'breached'] },
      },
      {
        key: 'breaches',
        title: 'Breaches',
        description:
          breaches.length > maxRows
            ? `Showing the ${maxRows} latest-running of ${breaches.length}. Run it in the background for the full list.`
            : 'Most late first.',
        columns: [
          { key: 'reference', label: 'Case', kind: 'text' },
          { key: 'tier', label: 'Tier', kind: 'text' },
          { key: 'caseType', label: 'Type', kind: 'text' },
          { key: 'dueAt', label: 'Due', kind: 'date' },
          { key: 'stoppedAt', label: 'Delivered', kind: 'date' },
          { key: 'minutesLate', label: 'Late by', kind: 'minutes' },
        ],
        rows: breaches.slice(0, maxRows),
        truncated: breaches.length > maxRows,
      },
    ],
  };
}

// ── Designer productivity ────────────────────────────────────────────

export interface DesignerFacts {
  userId: string;
  name: string;
  isFreelancer: boolean;
  caseIds: Set<string>;
  versions: number;
  minutes: number;
  qcReviews: number;
  qcFails: number;
  revisions: number;
  earnings: { currency: string; status: string; amountMinor: number }[];
}

/** Assigned minutes of [start, end) clipped to the report range. */
export function overlapMinutes(start: Date, end: Date, rangeStart: Date, rangeEnd: Date): number {
  const s = Math.max(start.getTime(), rangeStart.getTime());
  const e = Math.min(end.getTime(), rangeEnd.getTime());
  return e > s ? Math.round((e - s) / 60_000) : 0;
}

export function productivitySections(designers: DesignerFacts[]): {
  kpis: ReportKpi[];
  sections: ReportSection[];
} {
  const type = (d: DesignerFacts) => (d.isFreelancer ? 'Freelancer' : 'In-house');
  const rows = designers.map((d) => ({
    designer: d.name,
    type: type(d),
    cases: d.caseIds.size,
    versions: d.versions,
    minutes: d.minutes,
    minutesPerCase: d.caseIds.size ? Math.round(d.minutes / d.caseIds.size) : null,
    qcReviews: d.qcReviews,
    qcFails: d.qcFails,
    reworkPct: pct(d.qcFails, d.qcReviews),
    revisions: d.revisions,
  }));
  const byType = new Agg(() => ({ designers: 0, cases: 0, versions: 0, minutes: 0, qcReviews: 0, qcFails: 0 }));
  for (const d of designers)
    byType.add({ type: type(d) }, (v) => {
      v.designers += 1;
      v.cases += d.caseIds.size;
      v.versions += d.versions;
      v.minutes += d.minutes;
      v.qcReviews += d.qcReviews;
      v.qcFails += d.qcFails;
    });
  const earn = new Agg(() => ({ earnedMinor: 0, pendingMinor: 0, approvedMinor: 0, paidMinor: 0 }));
  const earnByType = new Agg(() => ({ earnedMinor: 0, paidMinor: 0 }));
  for (const d of designers)
    for (const e of d.earnings) {
      if (e.status === 'VOID') continue;
      earn.add({ designer: d.name, type: type(d), currency: e.currency }, (v) => {
        v.earnedMinor += e.amountMinor;
        if (e.status === 'PENDING') v.pendingMinor += e.amountMinor;
        if (e.status === 'APPROVED') v.approvedMinor += e.amountMinor;
        if (e.status === 'PAID') v.paidMinor += e.amountMinor;
      });
      earnByType.add({ type: type(d), currency: e.currency }, (v) => {
        v.earnedMinor += e.amountMinor;
        if (e.status === 'PAID') v.paidMinor += e.amountMinor;
      });
    }
  const totalReviews = designers.reduce((a, d) => a + d.qcReviews, 0);
  const totalFails = designers.reduce((a, d) => a + d.qcFails, 0);
  const allCases = new Set(designers.flatMap((d) => [...d.caseIds]));
  return {
    kpis: [
      { label: 'Active designers', value: designers.filter((d) => d.versions > 0 || d.minutes > 0).length, kind: 'int' },
      { label: 'Cases designed', value: allCases.size, kind: 'int' },
      { label: 'QC rework rate', value: pct(totalFails, totalReviews), kind: 'percent', hint: `${totalFails} of ${totalReviews} QC reviews failed` },
      { label: 'Assigned time', value: designers.reduce((a, d) => a + d.minutes, 0), kind: 'minutes' },
    ],
    sections: [
      {
        key: 'designers',
        title: 'Per designer',
        description:
          'Cases = distinct cases with a design version in range. Minutes = time assigned (accepted -> ended), clipped to the range. Rework = failed QC reviews / QC reviews.',
        columns: [
          { key: 'designer', label: 'Designer', kind: 'text' },
          { key: 'type', label: 'Type', kind: 'text' },
          { key: 'cases', label: 'Cases', kind: 'int' },
          { key: 'versions', label: 'Versions', kind: 'int' },
          { key: 'minutes', label: 'Minutes', kind: 'minutes' },
          { key: 'minutesPerCase', label: 'Min / case', kind: 'minutes' },
          { key: 'qcReviews', label: 'QC reviews', kind: 'int' },
          { key: 'qcFails', label: 'QC fails', kind: 'int' },
          { key: 'reworkPct', label: 'Rework %', kind: 'percent' },
          { key: 'revisions', label: 'Customer revisions', kind: 'int' },
        ],
        rows: sortRows(rows, 'cases', 'designer'),
        chart: { kind: 'bar', x: 'designer', series: ['cases'] },
      },
      {
        key: 'by_type',
        title: 'In-house vs freelancer',
        columns: [
          { key: 'type', label: 'Type', kind: 'text' },
          { key: 'designers', label: 'Designers', kind: 'int' },
          { key: 'cases', label: 'Cases', kind: 'int' },
          { key: 'versions', label: 'Versions', kind: 'int' },
          { key: 'minutes', label: 'Minutes', kind: 'minutes' },
          { key: 'reworkPct', label: 'Rework %', kind: 'percent' },
        ],
        rows: byType
          .rows()
          .map((r): ReportRow => ({ ...r, reworkPct: pct(Number(r.qcFails), Number(r.qcReviews)) }))
          .sort((a, b) => String(a.type).localeCompare(String(b.type))),
      },
      {
        key: 'earnings',
        title: 'Earnings',
        description: 'Designer earnings ledger rows created in range (void rows excluded).',
        columns: [
          { key: 'designer', label: 'Designer', kind: 'text' },
          { key: 'type', label: 'Type', kind: 'text' },
          { key: 'currency', label: 'Currency', kind: 'text' },
          { key: 'earnedMinor', label: 'Earned', kind: 'money' },
          { key: 'pendingMinor', label: 'Pending', kind: 'money' },
          { key: 'approvedMinor', label: 'Approved', kind: 'money' },
          { key: 'paidMinor', label: 'Paid', kind: 'money' },
        ],
        rows: sortRows(earn.rows(), 'currency', 'earnedMinor'),
      },
      {
        key: 'earnings_by_type',
        title: 'Earnings: in-house vs freelancer',
        columns: [
          { key: 'type', label: 'Type', kind: 'text' },
          { key: 'currency', label: 'Currency', kind: 'text' },
          { key: 'earnedMinor', label: 'Earned', kind: 'money' },
          { key: 'paidMinor', label: 'Paid', kind: 'money' },
        ],
        rows: sortRows(earnByType.rows(), 'type', 'currency'),
      },
    ],
  };
}

// ── Customers: cohorts, credits, receivables ─────────────────────────

/** Retention: % of a cohort (first-case month) that submitted again k months later. */
export function cohortRows(
  activity: Map<string, Set<string>>,
  q: { from: string; to: string },
  horizon = 6,
): ReportRow[] {
  const firstMonth = new Map<string, string>();
  for (const [org, months] of activity) firstMonth.set(org, [...months].sort()[0]!);
  const fromM = q.from.slice(0, 7);
  const toM = q.to.slice(0, 7);
  const cohorts = new Map<string, string[]>();
  for (const [org, m] of firstMonth)
    if (m >= fromM && m <= toM) cohorts.set(m, [...(cohorts.get(m) ?? []), org]);
  return [...cohorts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([cohort, orgs]) => {
      const row: ReportRow = { cohort, customers: orgs.length };
      for (let k = 1; k < horizon; k++) {
        const m = addMonths(cohort, k);
        row[`m${k}`] = m > toM ? null : pct(orgs.filter((o) => activity.get(o)!.has(m)).length, orgs.length);
      }
      return row;
    });
}

export interface LedgerFact {
  org: string;
  type: string;
  amountCenti: number;
  isBonus: boolean;
}

export function creditUsageRows(
  ledger: LedgerFact[],
  balances: Map<string, number>,
): ReportRow[] {
  const a = new Agg(() => ({ grantedCenti: 0, bonusCenti: 0, usedCenti: 0, refundedCenti: 0, expiredCenti: 0, adjustedCenti: 0 }));
  for (const l of ledger)
    a.add({ customer: l.org }, (v) => {
      if (l.type === 'GRANT' || l.type === 'ROLLOVER') {
        if (l.isBonus) v.bonusCenti += l.amountCenti;
        else v.grantedCenti += l.amountCenti;
      } else if (l.type === 'DEBIT') v.usedCenti += -l.amountCenti;
      else if (l.type === 'REFUND') v.refundedCenti += l.amountCenti;
      else if (l.type === 'EXPIRY') v.expiredCenti += -l.amountCenti;
      else v.adjustedCenti += l.amountCenti;
    });
  return sortRows(
    a.rows().map((r) => ({ ...r, balanceCenti: balances.get(String(r.customer)) ?? 0 })),
    'usedCenti',
    'customer',
  );
}

export interface OpenInvoice {
  customer: string;
  number: string;
  issuedAt: Date | null;
  dueAt: Date | null;
  totalMinor: number;
  currency: string;
}

export function agingBucket(daysOverdue: number): string {
  if (daysOverdue <= 0) return 'Not due';
  if (daysOverdue <= 30) return '1-30 days';
  if (daysOverdue <= 60) return '31-60 days';
  if (daysOverdue <= 90) return '61-90 days';
  return '90+ days';
}

export function receivableRows(invoices: OpenInvoice[], asOf: Date): { detail: ReportRow[]; aging: ReportRow[] } {
  const detail = invoices.map((i) => {
    const days = i.dueAt ? Math.floor((asOf.getTime() - i.dueAt.getTime()) / DAY) : 0;
    return {
      customer: i.customer,
      number: i.number,
      issuedAt: i.issuedAt?.toISOString() ?? null,
      dueAt: i.dueAt?.toISOString() ?? null,
      currency: i.currency,
      totalMinor: i.totalMinor,
      daysOverdue: Math.max(0, days),
      aging: agingBucket(days),
    };
  });
  const a = new Agg(() => ({ invoices: 0, totalMinor: 0 }));
  for (const d of detail)
    a.add({ aging: d.aging, currency: d.currency }, (v) => {
      v.invoices += 1;
      v.totalMinor += d.totalMinor;
    });
  const order = ['Not due', '1-30 days', '31-60 days', '61-90 days', '90+ days'];
  return {
    detail: detail.sort((x, y) => y.daysOverdue - x.daysOverdue),
    aging: a
      .rows()
      .sort(
        (x, y) =>
          order.indexOf(String(x.aging)) - order.indexOf(String(y.aging)) ||
          String(x.currency).localeCompare(String(y.currency)),
      ),
  };
}

/** Months [fromMonth .. toMonth] each org submitted a case in. */
export function activityByOrg(rows: { org: string; at: Date }[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const r of rows) {
    let s = m.get(r.org);
    if (!s) m.set(r.org, (s = new Set()));
    s.add(monthOf(r.at));
  }
  return m;
}
