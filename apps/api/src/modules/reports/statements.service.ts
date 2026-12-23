/**
 * Monthly statements: a customer's (organisation) cases, spend and credits,
 * and a designer's earnings statement. JSON for the web portal / mobile app,
 * plus a branded PDF rendered by the shared report renderer. UTC months.
 * No PHI: case references, types and tiers only.
 */
import { Inject, Injectable } from '@nestjs/common';
import {
  type CustomerStatement,
  dayRangeBounds,
  type DesignerStatement,
  monthBounds,
  type ReportKpi,
  type ReportResult,
  DEFAULT_WORKFLOW,
} from '@dd/shared';
import { AppError } from '../../common/app-error';
import { PRISMA, type Db } from '../../db/prisma.module';
import { money } from '../billing/invoice-pdf';
import { renderReportPdf } from './report-render';

function guardMonth(
  month: string,
  now = new Date(),
): { from: string; to: string; start: Date; end: Date } {
  const { from, to } = monthBounds(month);
  if (from > now.toISOString().slice(0, 10))
    throw new AppError('VALIDATION_FAILED', "That month hasn't started yet");
  return { from, to, ...dayRangeBounds(from, to) };
}

/** The clinic's name for a case status (as on the website), for statement PDFs. */
function customerStatus(code: string): string {
  const st = DEFAULT_WORKFLOW.statuses.find((x) => x.code === code);
  return st?.customerLabel ?? st?.label ?? titleWords(code);
}
/** PAYMENT_VERIFICATION → "Payment verification". */
function titleWords(code: string): string {
  const w = code.replace(/_/g, ' ').toLowerCase();
  return w.charAt(0).toUpperCase() + w.slice(1);
}

@Injectable()
export class StatementsService {
  constructor(@Inject(PRISMA) private readonly prisma: Db) {}

  // ── Customer ───────────────────────────────────────────────────────

  async customer(orgId: string, month: string, now = new Date()): Promise<CustomerStatement> {
    const { from, to, start, end } = guardMonth(month, now);
    const org = await this.prisma.organization.findUnique({
      where: { id: orgId },
      select: { id: true, displayName: true },
    });
    if (!org) throw new AppError('NOT_FOUND', 'Organisation not found');
    const [cases, completed, cancelled, payments, refunds, opening, ledger, invoices, open] =
      await Promise.all([
        this.prisma.case.findMany({
          where: {
            organizationId: orgId,
            submittedAt: { gte: start, lt: end },
            status: { not: 'DRAFT' },
          },
          orderBy: { submittedAt: 'asc' },
          select: {
            id: true,
            reference: true,
            status: true,
            submittedAt: true,
            amountMinor: true,
            currency: true,
            creditsCenti: true,
            caseType: { select: { name: true } },
            tier: { select: { name: true } },
          },
        }),
        this.prisma.case.count({
          where: {
            organizationId: orgId,
            OR: [
              { completedAt: { gte: start, lt: end } },
              { completedAt: null, releasedAt: { gte: start, lt: end } },
            ],
          },
        }),
        this.prisma.case.count({
          where: { organizationId: orgId, cancelledAt: { gte: start, lt: end } },
        }),
        this.prisma.payment.findMany({
          where: {
            organizationId: orgId,
            status: { in: ['CAPTURED', 'REFUNDED'] },
            provider: { not: 'CREDITS' },
            confirmedAt: { gte: start, lt: end },
          },
          select: { currency: true, amountMinor: true },
        }),
        this.prisma.refund.findMany({
          where: {
            status: 'PROCESSED',
            updatedAt: { gte: start, lt: end },
            payment: { organizationId: orgId },
          },
          select: { currency: true, amountMinor: true },
        }),
        this.prisma.creditLedger.aggregate({
          where: { organizationId: orgId, createdAt: { lt: start } },
          _sum: { amountCenti: true },
        }),
        this.prisma.creditLedger.findMany({
          where: { organizationId: orgId, createdAt: { gte: start, lt: end } },
          select: { type: true, amountCenti: true },
        }),
        this.prisma.invoice.findMany({
          where: {
            organizationId: orgId,
            issuedAt: { gte: start, lt: end },
            status: { not: 'DRAFT' },
          },
          orderBy: { issuedAt: 'asc' },
          select: {
            id: true,
            number: true,
            kind: true,
            status: true,
            issuedAt: true,
            dueAt: true,
            totalMinor: true,
            currency: true,
          },
        }),
        this.prisma.invoice.findMany({
          where: {
            organizationId: orgId,
            kind: 'INVOICE',
            status: { in: ['ISSUED', 'PAID'] },
            issuedAt: { lt: end },
            OR: [{ paidAt: null }, { paidAt: { gte: end } }],
          },
          select: { currency: true, totalMinor: true, status: true },
        }),
      ]);
    const spend = new Map<string, { payments: number; paidMinor: number; refundedMinor: number }>();
    const s = (c: string) => {
      let v = spend.get(c);
      if (!v) spend.set(c, (v = { payments: 0, paidMinor: 0, refundedMinor: 0 }));
      return v;
    };
    for (const p of payments) {
      s(p.currency).payments += 1;
      s(p.currency).paidMinor += p.amountMinor;
    }
    for (const r of refunds) s(r.currency).refundedMinor += r.amountMinor;
    const credits = {
      grantedCenti: 0,
      usedCenti: 0,
      refundedCenti: 0,
      expiredCenti: 0,
      adjustedCenti: 0,
    };
    for (const l of ledger) {
      if (l.type === 'GRANT' || l.type === 'ROLLOVER') credits.grantedCenti += l.amountCenti;
      else if (l.type === 'DEBIT') credits.usedCenti += -l.amountCenti;
      else if (l.type === 'REFUND') credits.refundedCenti += l.amountCenti;
      else if (l.type === 'EXPIRY') credits.expiredCenti += -l.amountCenti;
      else credits.adjustedCenti += l.amountCenti;
    }
    const openingCenti = opening._sum.amountCenti ?? 0;
    const outstanding = new Map<string, { amountMinor: number; invoices: number }>();
    for (const i of open) {
      const v = outstanding.get(i.currency) ?? { amountMinor: 0, invoices: 0 };
      v.amountMinor += i.totalMinor;
      v.invoices += 1;
      outstanding.set(i.currency, v);
    }
    // Credits actually charged per case (net of reversals). Case.creditsCenti is
    // only the credit price, so a pay-per-case clinic would otherwise show "1 cr"
    // on cases it paid for in money.
    const charged = cases.length
      ? await this.prisma.creditLedger.groupBy({
          by: ['caseId'],
          where: { organizationId: orgId, caseId: { in: cases.map((c) => c.id) } },
          _sum: { amountCenti: true },
        })
      : [];
    const creditsByCase = new Map(
      charged.map((g) => [g.caseId, Math.max(0, -(g._sum.amountCenti ?? 0))]),
    );

    return {
      organizationId: org.id,
      organizationName: org.displayName,
      month,
      from,
      to,
      generatedAt: now.toISOString(),
      summary: {
        casesSubmitted: cases.length,
        casesCompleted: completed,
        casesCancelled: cancelled,
      },
      cases: cases.map((c) => ({
        id: c.id,
        reference: c.reference,
        caseType: c.caseType.name,
        tier: c.tier.name,
        status: c.status,
        submittedAt: c.submittedAt?.toISOString() ?? null,
        amountMinor: c.amountMinor,
        currency: c.currency,
        creditsCenti: creditsByCase.get(c.id) ?? 0,
      })),
      spend: [...spend.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([currency, v]) => ({ currency, ...v, netMinor: v.paidMinor - v.refundedMinor })),
      credits: {
        openingCenti,
        ...credits,
        closingCenti: openingCenti + ledger.reduce((a, l) => a + l.amountCenti, 0),
      },
      invoices: invoices.map((i) => ({
        ...i,
        issuedAt: i.issuedAt?.toISOString() ?? null,
        dueAt: i.dueAt?.toISOString() ?? null,
      })),
      outstanding: [...outstanding.entries()].map(([currency, v]) => ({ currency, ...v })),
    };
  }

  customerAsReport(st: CustomerStatement): ReportResult {
    const kpis: ReportKpi[] = [
      { label: 'Cases submitted', value: st.summary.casesSubmitted, kind: 'int' },
      { label: 'Delivered', value: st.summary.casesCompleted, kind: 'int' },
      ...st.spend.map((x) => ({
        label: `Spend (${x.currency})`,
        value: x.netMinor,
        kind: 'money' as const,
        currency: x.currency,
        hint: `${x.payments} payments`,
      })),
      { label: 'Credits used', value: st.credits.usedCenti, kind: 'credits' },
      {
        label: 'Credit balance',
        value: st.credits.closingCenti,
        kind: 'credits',
        hint: 'End of month',
      },
    ];
    const c = st.credits;
    return {
      type: 'CUSTOMER_STATEMENT',
      title: `Statement · ${st.month}`,
      from: st.from,
      to: st.to,
      groupBy: 'month',
      generatedAt: st.generatedAt,
      kpis,
      sections: [
        {
          key: 'cases',
          title: 'Cases',
          columns: [
            { key: 'reference', label: 'Case', kind: 'text' },
            { key: 'caseType', label: 'Type', kind: 'text' },
            { key: 'tier', label: 'Turnaround', kind: 'text' },
            { key: 'submittedAt', label: 'Submitted', kind: 'date' },
            { key: 'status', label: 'Status', kind: 'text' },
            { key: 'creditsCenti', label: 'Credits', kind: 'credits' },
            { key: 'amountMinor', label: 'Price', kind: 'money' },
          ],
          rows: st.cases.map((x) => ({ ...x, status: customerStatus(x.status) })),
        },
        {
          key: 'spend',
          title: 'Payments',
          columns: [
            { key: 'currency', label: 'Currency', kind: 'text' },
            { key: 'payments', label: 'Payments', kind: 'int' },
            { key: 'paidMinor', label: 'Paid', kind: 'money' },
            { key: 'refundedMinor', label: 'Refunded', kind: 'money' },
            { key: 'netMinor', label: 'Net', kind: 'money' },
          ],
          rows: st.spend,
        },
        {
          key: 'credits',
          title: 'Credits',
          columns: [
            { key: 'item', label: 'Movement', kind: 'text' },
            { key: 'centi', label: 'Credits', kind: 'credits' },
          ],
          rows: [
            { item: 'Opening balance', centi: c.openingCenti },
            { item: 'Granted (plan / top-up)', centi: c.grantedCenti },
            { item: 'Used on cases', centi: -c.usedCenti },
            { item: 'Refunded', centi: c.refundedCenti },
            { item: 'Expired', centi: -c.expiredCenti },
            { item: 'Adjustments', centi: c.adjustedCenti },
            { item: 'Closing balance', centi: c.closingCenti },
          ],
        },
        {
          key: 'invoices',
          title: 'Invoices issued',
          columns: [
            { key: 'number', label: 'Number', kind: 'text' },
            { key: 'kind', label: 'Kind', kind: 'text' },
            { key: 'issuedAt', label: 'Issued', kind: 'date' },
            { key: 'status', label: 'Status', kind: 'text' },
            { key: 'totalMinor', label: 'Total', kind: 'money' },
          ],
          rows: st.invoices.map((x) => ({ ...x, status: titleWords(x.status) })),
        },
        {
          key: 'outstanding',
          title: 'Outstanding at month end',
          columns: [
            { key: 'currency', label: 'Currency', kind: 'text' },
            { key: 'invoices', label: 'Invoices', kind: 'int' },
            { key: 'amountMinor', label: 'Amount due', kind: 'money' },
          ],
          rows: st.outstanding,
        },
      ],
      notes: [
        'Times are UTC. Spend is cash paid in the month (refunds deducted); credit-covered cases show their credits.',
      ],
    };
  }

  async customerPdf(orgId: string, month: string): Promise<{ body: Buffer; fileName: string }> {
    const st = await this.customer(orgId, month);
    const body = await renderReportPdf(this.customerAsReport(st), {
      kind: 'Monthly statement',
      subtitle: [st.organizationName],
      footer: 'DentaCarve · Statement (not a tax invoice)',
    });
    return { body, fileName: `dentacarve-statement-${st.month}` };
  }

  // ── Designer ───────────────────────────────────────────────────────

  async designer(userId: string, month: string, now = new Date()): Promise<DesignerStatement> {
    const { from, to, start, end } = guardMonth(month, now);
    const [user, profile, rows] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { name: true } }),
      this.prisma.designerProfile.findUnique({ where: { userId }, select: { isFreelancer: true } }),
      this.prisma.designerEarning.findMany({
        where: { designerUserId: userId, createdAt: { gte: start, lt: end } },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    if (!user) throw new AppError('NOT_FOUND', 'Designer not found');
    const caseIds = [...new Set(rows.map((r) => r.caseId).filter((c): c is string => !!c))];
    const refs = new Map(
      (
        await this.prisma.case.findMany({
          where: { id: { in: caseIds } },
          select: { id: true, reference: true },
        })
      ).map((c) => [c.id, c.reference]),
    );
    const totals = new Map<string, DesignerStatement['totals'][number]>();
    for (const r of rows) {
      if (r.status === 'VOID') continue;
      let t = totals.get(r.currency);
      if (!t)
        totals.set(
          r.currency,
          (t = {
            currency: r.currency,
            earnedMinor: 0,
            adjustmentsMinor: 0,
            reversalsMinor: 0,
            netMinor: 0,
            pendingMinor: 0,
            approvedMinor: 0,
            paidMinor: 0,
          }),
        );
      if (r.type === 'CASE') t.earnedMinor += r.amountMinor;
      else if (r.type === 'REVERSAL') t.reversalsMinor += r.amountMinor;
      else t.adjustmentsMinor += r.amountMinor;
      t.netMinor += r.amountMinor;
      if (r.status === 'PENDING') t.pendingMinor += r.amountMinor;
      if (r.status === 'APPROVED') t.approvedMinor += r.amountMinor;
      if (r.status === 'PAID') t.paidMinor += r.amountMinor;
    }
    const caseRows = rows.filter((r) => r.type === 'CASE' && r.status !== 'VOID');
    return {
      designerUserId: userId,
      designerName: user.name?.trim() || 'Designer',
      isFreelancer: profile?.isFreelancer ?? false,
      month,
      from,
      to,
      generatedAt: now.toISOString(),
      cases: new Set(caseRows.map((r) => r.caseId)).size,
      creditsCenti: caseRows.reduce((a, r) => a + r.creditsCenti, 0),
      lines: rows.map((r) => ({
        id: r.id,
        date: r.createdAt.toISOString(),
        caseReference: r.caseId ? (refs.get(r.caseId) ?? null) : null,
        type: r.type,
        creditsCenti: r.creditsCenti,
        amountMinor: r.amountMinor,
        currency: r.currency,
        status: r.status,
        note: r.note,
      })),
      totals: [...totals.values()].sort((a, b) => a.currency.localeCompare(b.currency)),
    };
  }

  designerAsReport(st: DesignerStatement): ReportResult {
    return {
      type: 'DESIGNER_STATEMENT',
      title: `Earnings statement · ${st.month}`,
      from: st.from,
      to: st.to,
      groupBy: 'month',
      generatedAt: st.generatedAt,
      kpis: [
        { label: 'Cases', value: st.cases, kind: 'int' },
        { label: 'Credits', value: st.creditsCenti, kind: 'credits' },
        ...st.totals.map((t) => ({
          label: `Net earnings (${t.currency})`,
          value: t.netMinor,
          kind: 'money' as const,
          currency: t.currency,
          hint: `Paid ${money(t.paidMinor, t.currency)}`,
        })),
      ],
      sections: [
        {
          key: 'totals',
          title: 'Totals',
          columns: [
            { key: 'currency', label: 'Currency', kind: 'text' },
            { key: 'earnedMinor', label: 'Case earnings', kind: 'money' },
            { key: 'adjustmentsMinor', label: 'Adjustments', kind: 'money' },
            { key: 'reversalsMinor', label: 'Reversals', kind: 'money' },
            { key: 'netMinor', label: 'Net', kind: 'money' },
            { key: 'pendingMinor', label: 'Pending', kind: 'money' },
            { key: 'approvedMinor', label: 'Approved', kind: 'money' },
            { key: 'paidMinor', label: 'Paid', kind: 'money' },
          ],
          rows: st.totals,
        },
        {
          key: 'lines',
          title: 'Ledger',
          columns: [
            { key: 'date', label: 'Date', kind: 'date' },
            { key: 'caseReference', label: 'Case', kind: 'text' },
            { key: 'type', label: 'Type', kind: 'text' },
            { key: 'creditsCenti', label: 'Credits', kind: 'credits' },
            { key: 'amountMinor', label: 'Amount', kind: 'money' },
            { key: 'status', label: 'Status', kind: 'text' },
          ],
          rows: st.lines,
        },
      ],
      notes: ['Times are UTC. Void rows are listed but not counted in totals.'],
    };
  }

  async designerPdf(userId: string, month: string): Promise<{ body: Buffer; fileName: string }> {
    const st = await this.designer(userId, month);
    const body = await renderReportPdf(this.designerAsReport(st), {
      kind: 'Earnings statement',
      subtitle: [
        `${st.designerName} · ${st.isFreelancer ? 'Freelance designer' : 'In-house designer'}`,
      ],
      footer: 'DentaCarve · Designer earnings statement',
    });
    return { body, fileName: `dentacarve-earnings-${st.month}` };
  }
}
