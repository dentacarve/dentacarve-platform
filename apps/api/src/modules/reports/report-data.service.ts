/**
 * Report data: Prisma range queries feeding the pure aggregations in
 * report-math.ts. Read-only. No PHI: case references, case types, tiers and
 * organisation display names only — never patient references or Rx.
 */
import { Inject, Injectable } from '@nestjs/common';
import {
  type AdminReportType,
  dayRangeBounds,
  REPORT_DEFINITIONS,
  type ReportKpi,
  type ReportQuery,
  type ReportResult,
  type ReportSection,
} from '@dd/shared';
import { PRISMA, type Db } from '../../db/prisma.module';
import {
  activityByOrg,
  cohortRows,
  creditUsageRows,
  type DesignerFacts,
  overlapMinutes,
  productivitySections,
  receivableRows,
  revenueSections,
  slaSections,
  volumeSections,
} from './report-math';

const NOT_SUBMITTED = ['DRAFT'];

export interface BuildOptions {
  /** Row cap for long lists (on-screen); background runs pass Infinity. */
  maxRows: number;
  now?: Date;
}

@Injectable()
export class ReportDataService {
  constructor(@Inject(PRISMA) private readonly prisma: Db) {}

  async build(type: AdminReportType, q: ReportQuery, o: BuildOptions): Promise<ReportResult> {
    const def = REPORT_DEFINITIONS.find((d) => d.type === type)!;
    const body: { kpis: ReportKpi[]; sections: ReportSection[]; notes?: string[] } =
      type === 'REVENUE'
        ? await this.revenue(q)
        : type === 'CASE_VOLUME'
          ? await this.volume(q)
          : type === 'SLA'
            ? await this.sla(q, o)
            : type === 'DESIGNER_PRODUCTIVITY'
              ? await this.productivity(q, o)
              : await this.customers(q, o);
    return {
      type,
      title: def.title,
      from: q.from,
      to: q.to,
      groupBy: q.groupBy,
      generatedAt: (o.now ?? new Date()).toISOString(),
      kpis: body.kpis,
      sections: body.sections,
      notes: body.notes ?? [],
    };
  }

  private async revenue(q: ReportQuery) {
    const { start, end } = dayRangeBounds(q.from, q.to);
    const cur = q.currency ? { currency: q.currency } : {};
    const [payments, refunds] = await Promise.all([
      this.prisma.payment.findMany({
        where: {
          status: { in: ['CAPTURED', 'REFUNDED'] },
          provider: { not: 'CREDITS' },
          confirmedAt: { gte: start, lt: end },
          ...cur,
        },
        select: {
          provider: true,
          currency: true,
          amountMinor: true,
          feeMinor: true,
          purpose: true,
          subscriptionId: true,
          confirmedAt: true,
        },
      }),
      this.prisma.refund.findMany({
        where: { status: 'PROCESSED', updatedAt: { gte: start, lt: end }, ...cur },
        select: { amountMinor: true, currency: true, updatedAt: true, payment: { select: { provider: true } } },
      }),
    ]);
    const subIds = [...new Set(payments.map((p) => p.subscriptionId).filter((s): s is string => !!s))];
    const subs = subIds.length
      ? await this.prisma.subscription.findMany({
          where: { id: { in: subIds } },
          select: { id: true, plan: { select: { name: true } } },
        })
      : [];
    const planOf = new Map(subs.map((s) => [s.id, s.plan.name]));
    const r = revenueSections(
      payments.map((p) => ({
        provider: p.provider,
        currency: p.currency,
        amountMinor: p.amountMinor,
        feeMinor: p.feeMinor,
        plan:
          p.purpose === 'SUBSCRIPTION'
            ? (planOf.get(p.subscriptionId ?? '') ?? 'Subscription')
            : p.purpose === 'CASES'
              ? 'Pay per case'
              : p.purpose,
        at: p.confirmedAt!,
      })),
      refunds.map((x) => ({
        provider: x.payment.provider,
        currency: x.currency,
        amountMinor: x.amountMinor,
        at: x.updatedAt,
      })),
      q,
    );
    return {
      ...r,
      notes: [
        'Cash basis: payments by capture date, refunds by processing date. Credits spent on cases are not revenue here (see Customers → credit usage).',
      ],
    };
  }

  private async volume(q: ReportQuery) {
    const { start, end } = dayRangeBounds(q.from, q.to);
    const cases = await this.prisma.case.findMany({
      where: { submittedAt: { gte: start, lt: end }, status: { notIn: NOT_SUBMITTED } },
      select: {
        submittedAt: true,
        status: true,
        remakeOfCaseId: true,
        intakeChannel: true,
        caseType: { select: { name: true } },
        tier: { select: { name: true } },
        order: { select: { channel: true } },
      },
    });
    return volumeSections(
      cases.map((c) => ({
        at: c.submittedAt!,
        caseType: c.caseType.name,
        tier: c.tier.name,
        source: c.order.channel || c.intakeChannel,
        status: c.status,
        isRemake: Boolean(c.remakeOfCaseId),
      })),
      q,
    );
  }

  private async sla(q: ReportQuery, o: BuildOptions) {
    const { start, end } = dayRangeBounds(q.from, q.to);
    const cases = await this.prisma.case.findMany({
      where: {
        OR: [
          { slaStoppedAt: { gte: start, lt: end } },
          // Still open and already overdue with the due date inside the range.
          { slaStoppedAt: null, slaBreached: true, slaDueAt: { gte: start, lt: end } },
        ],
      },
      select: {
        reference: true,
        intakeAcceptedAt: true,
        submittedAt: true,
        slaDueAt: true,
        slaStoppedAt: true,
        slaPausedSeconds: true,
        slaBreached: true,
        caseType: { select: { name: true } },
        tier: { select: { name: true, durationMinutes: true } },
      },
    });
    return slaSections(
      cases.map((c) => ({
        reference: c.reference,
        caseType: c.caseType.name,
        tier: c.tier.name,
        tierTargetMinutes: c.tier.durationMinutes,
        startedAt: c.intakeAcceptedAt ?? c.submittedAt,
        dueAt: c.slaDueAt,
        stoppedAt: c.slaStoppedAt,
        pausedSeconds: c.slaPausedSeconds,
        // Delivered after the due time counts as late even if the sweep never flagged it.
        breached:
          c.slaBreached ||
          Boolean(c.slaStoppedAt && c.slaDueAt && c.slaStoppedAt.getTime() > c.slaDueAt.getTime()),
      })),
      q,
      o.maxRows,
      o.now,
    );
  }

  private async productivity(q: ReportQuery, o: BuildOptions) {
    const { start, end } = dayRangeBounds(q.from, q.to);
    const now = o.now ?? new Date();
    const [versions, reviews, assignments, earnings, revisions] = await Promise.all([
      this.prisma.designVersion.findMany({
        where: { OR: [{ submittedAt: { gte: start, lt: end } }, { submittedAt: null, createdAt: { gte: start, lt: end } }] },
        select: { designerId: true, caseId: true },
      }),
      this.prisma.qcReview.findMany({
        where: { createdAt: { gte: start, lt: end } },
        select: { result: true, designVersion: { select: { designerId: true } } },
      }),
      this.prisma.assignment.findMany({
        where: {
          role: 'DESIGNER',
          assignedAt: { lt: end },
          OR: [{ endedAt: null }, { endedAt: { gt: start } }],
        },
        select: { userId: true, assignedAt: true, acceptedAt: true, endedAt: true },
      }),
      this.prisma.designerEarning.findMany({
        where: { createdAt: { gte: start, lt: end } },
        select: { designerUserId: true, currency: true, status: true, amountMinor: true },
      }),
      this.prisma.revision.findMany({
        where: { createdAt: { gte: start, lt: end } },
        select: { designVersion: { select: { designerId: true } } },
      }),
    ]);
    const ids = new Set<string>([
      ...versions.map((v) => v.designerId),
      ...reviews.map((r) => r.designVersion.designerId),
      ...assignments.map((a) => a.userId),
      ...earnings.map((e) => e.designerUserId),
    ]);
    const [users, profiles] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: [...ids] } }, select: { id: true, name: true } }),
      this.prisma.designerProfile.findMany({
        where: { userId: { in: [...ids] } },
        select: { userId: true, isFreelancer: true },
      }),
    ]);
    const nameOf = new Map(users.map((u) => [u.id, u.name?.trim() || `Designer ${u.id.slice(-6)}`]));
    const freelancer = new Map(profiles.map((p) => [p.userId, p.isFreelancer]));
    const facts = new Map<string, DesignerFacts>();
    const f = (id: string): DesignerFacts => {
      let d = facts.get(id);
      if (!d)
        facts.set(
          id,
          (d = {
            userId: id,
            name: nameOf.get(id) ?? `Designer ${id.slice(-6)}`,
            isFreelancer: freelancer.get(id) ?? false,
            caseIds: new Set(),
            versions: 0,
            minutes: 0,
            qcReviews: 0,
            qcFails: 0,
            revisions: 0,
            earnings: [],
          }),
        );
      return d;
    };
    for (const v of versions) {
      const d = f(v.designerId);
      d.versions += 1;
      d.caseIds.add(v.caseId);
    }
    for (const r of reviews) {
      const d = f(r.designVersion.designerId);
      d.qcReviews += 1;
      if (r.result === 'FAIL') d.qcFails += 1;
    }
    for (const a of assignments)
      f(a.userId).minutes += overlapMinutes(a.acceptedAt ?? a.assignedAt, a.endedAt ?? now, start, end < now ? end : now);
    for (const e of earnings) f(e.designerUserId).earnings.push(e);
    for (const r of revisions) f(r.designVersion.designerId).revisions += 1;
    return productivitySections([...facts.values()]);
  }

  private async customers(q: ReportQuery, o: BuildOptions) {
    const { start, end } = dayRangeBounds(q.from, q.to);
    const asOf = end < (o.now ?? new Date()) ? end : (o.now ?? new Date());
    const orgs = await this.prisma.organization.findMany({
      where: { isInternal: false },
      select: { id: true, displayName: true },
    });
    const nameOf = new Map(orgs.map((x) => [x.id, x.displayName]));
    const external = { organizationId: { in: orgs.map((x) => x.id) } };
    // Cohorts need every submission up to the end of the range (first-case month).
    const [submissions, ledger, balances, open] = await Promise.all([
      this.prisma.case.findMany({
        where: { ...external, submittedAt: { lt: end }, status: { notIn: NOT_SUBMITTED } },
        select: { organizationId: true, submittedAt: true },
      }),
      this.prisma.creditLedger.findMany({
        where: { ...external, createdAt: { gte: start, lt: end } },
        select: { organizationId: true, type: true, amountCenti: true, isBonus: true },
      }),
      this.prisma.creditLedger.groupBy({
        by: ['organizationId'],
        where: { ...external, createdAt: { lt: end } },
        _sum: { amountCenti: true },
      }),
      this.prisma.invoice.findMany({
        where: {
          ...external,
          kind: 'INVOICE',
          status: 'ISSUED',
          issuedAt: { lt: end },
          ...(q.currency ? { currency: q.currency } : {}),
        },
        select: {
          organizationId: true,
          number: true,
          issuedAt: true,
          dueAt: true,
          totalMinor: true,
          currency: true,
        },
      }),
    ]);
    const activity = activityByOrg(submissions.map((s) => ({ org: s.organizationId, at: s.submittedAt! })));
    const cohorts = cohortRows(activity, q);
    const activeInRange = new Set(
      submissions.filter((s) => s.submittedAt! >= start).map((s) => s.organizationId),
    ).size;
    const credits = creditUsageRows(
      ledger.map((l) => ({
        org: nameOf.get(l.organizationId) ?? l.organizationId,
        type: l.type,
        amountCenti: l.amountCenti,
        isBonus: l.isBonus,
      })),
      new Map(balances.map((b) => [nameOf.get(b.organizationId) ?? b.organizationId, b._sum.amountCenti ?? 0])),
    );
    const recv = receivableRows(
      open.map((i) => ({ ...i, customer: nameOf.get(i.organizationId) ?? i.organizationId })),
      asOf,
    );
    const capped = (rows: typeof recv.detail) => rows.slice(0, o.maxRows);
    const outstanding = new Map<string, number>();
    for (const r of recv.detail)
      outstanding.set(String(r.currency), (outstanding.get(String(r.currency)) ?? 0) + Number(r.totalMinor));
    const kpis: ReportKpi[] = [
      { label: 'Active customers', value: activeInRange, kind: 'int', hint: 'Submitted at least one case in range' },
      { label: 'New customers', value: cohorts.reduce((a, c) => a + Number(c.customers), 0), kind: 'int', hint: 'First case in range' },
      ...[...outstanding.entries()].map(([currency, v]) => ({
        label: `Outstanding (${currency})`,
        value: v,
        kind: 'money' as const,
        currency,
      })),
    ];
    const retentionCols = [1, 2, 3, 4, 5].map((k) => ({ key: `m${k}`, label: `M+${k}`, kind: 'percent' as const }));
    const sections: ReportSection[] = [
      {
        key: 'cohorts',
        title: 'Cohorts & retention',
        description:
          'Customers grouped by the month of their first submitted case; M+k = % who submitted again k months later (blank = month not reached yet).',
        columns: [
          { key: 'cohort', label: 'Cohort', kind: 'text' },
          { key: 'customers', label: 'Customers', kind: 'int' },
          ...retentionCols,
        ],
        rows: cohorts,
        chart: { kind: 'bar', x: 'cohort', series: ['customers'] },
      },
      {
        key: 'credits',
        title: 'Credit usage',
        description: 'Credit ledger movements in range per customer; balance at the end of the range.',
        columns: [
          { key: 'customer', label: 'Customer', kind: 'text' },
          { key: 'grantedCenti', label: 'Granted', kind: 'credits' },
          { key: 'bonusCenti', label: 'Bonus', kind: 'credits' },
          { key: 'usedCenti', label: 'Used', kind: 'credits' },
          { key: 'refundedCenti', label: 'Refunded', kind: 'credits' },
          { key: 'expiredCenti', label: 'Expired', kind: 'credits' },
          { key: 'adjustedCenti', label: 'Adjusted', kind: 'credits' },
          { key: 'balanceCenti', label: 'Balance', kind: 'credits' },
        ],
        rows: credits.slice(0, o.maxRows),
        truncated: credits.length > o.maxRows,
      },
      {
        key: 'aging',
        title: 'Outstanding invoices — ageing',
        description: `Issued, unpaid invoices as of ${asOf.toISOString().slice(0, 10)}.`,
        columns: [
          { key: 'aging', label: 'Overdue', kind: 'text' },
          { key: 'currency', label: 'Currency', kind: 'text' },
          { key: 'invoices', label: 'Invoices', kind: 'int' },
          { key: 'totalMinor', label: 'Amount', kind: 'money' },
        ],
        rows: recv.aging,
      },
      {
        key: 'outstanding',
        title: 'Outstanding invoices',
        columns: [
          { key: 'customer', label: 'Customer', kind: 'text' },
          { key: 'number', label: 'Invoice', kind: 'text' },
          { key: 'issuedAt', label: 'Issued', kind: 'date' },
          { key: 'dueAt', label: 'Due', kind: 'date' },
          { key: 'currency', label: 'Currency', kind: 'text' },
          { key: 'totalMinor', label: 'Amount', kind: 'money' },
          { key: 'daysOverdue', label: 'Days overdue', kind: 'int' },
        ],
        rows: capped(recv.detail),
        truncated: recv.detail.length > o.maxRows,
      },
    ];
    return { kpis, sections };
  }
}
