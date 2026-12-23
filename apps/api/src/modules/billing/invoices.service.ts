/**
 * Invoices + receipts (FR-130..FR-133). One invoice per captured payment
 * (issued by the capture hook), numbered sequentially per seller entity per
 * Indian financial year (<prefix>/<FY>/<00001>) via an atomic counter row.
 * Charged amounts are GST-inclusive for domestic buyers (CGST+SGST within the
 * seller's state, IGST otherwise); foreign buyers / non-INR payments are
 * exports of services, zero-rated under LUT.
 */
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { type Invoice, type Prisma } from '@prisma/client';
import { type InvoiceDto, type InvoiceLine, type Paginated } from '@dd/shared';
import { AppError } from '../../common/app-error';
import { currentContext } from '../../common/request-context';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../config-centre/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { type CapturedPayment, PaymentsService } from '../payments/payments.service';
import { financialYear, splitTax } from './invoice-math';
import { arabicFontPath as arabicFontPathSafe, money, renderPdf } from './invoice-pdf';
import { fill, pdfLabels, pdfLocale } from './pdf-i18n';

export { financialYear, splitTax };

interface Snapshot {
  name: string;
  lines: string[];
  countryCode?: string;
  stateCode?: string | null;
  gstin?: string | null;
}

@Injectable()
export class InvoicesService implements OnModuleInit {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly payments: PaymentsService,
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  onModuleInit(): void {
    this.payments.onCaptured('invoices', async (p) => {
      await this.issueForPayment(p);
    });
  }

  /** Atomic next number for (entity, FY, kind). */
  async nextNumber(
    tx: Prisma.TransactionClient,
    entity: string,
    fy: string,
    kind: string,
  ): Promise<number> {
    const rows = await tx.$queryRaw<{ lastNumber: number }[]>`
      INSERT INTO "InvoiceSequence" ("sellerEntity", "financialYear", "kind", "lastNumber")
      VALUES (${entity}, ${fy}, ${kind}, 1)
      ON CONFLICT ("sellerEntity", "financialYear", "kind")
      DO UPDATE SET "lastNumber" = "InvoiceSequence"."lastNumber" + 1
      RETURNING "lastNumber"`;
    return Number(rows[0]!.lastNumber);
  }

  dto(i: Invoice): InvoiceDto {
    return {
      id: i.id,
      number: i.number,
      kind: i.kind as InvoiceDto['kind'],
      status: i.status,
      organizationId: i.organizationId,
      currency: i.currency,
      subtotalMinor: i.subtotalMinor,
      taxMinor: i.taxMinor,
      totalMinor: i.totalMinor,
      lines: (i.lines ?? []) as InvoiceLine[],
      taxBreakdown: (i.taxBreakdown ?? []) as InvoiceDto['taxBreakdown'],
      isExport: Boolean(i.exportLutText),
      exportLutText: i.exportLutText,
      financialYear: i.financialYear,
      paymentId: i.paymentId,
      issuedAt: i.issuedAt?.toISOString() ?? null,
      paidAt: i.paidAt?.toISOString() ?? null,
      pdfPath: `/v1/invoices/${i.id}/pdf`,
    };
  }

  /** Idempotent: one invoice per payment. */
  async issueForPayment(p: CapturedPayment): Promise<Invoice | null> {
    if (p.purpose === 'ORPHAN' || p.amountMinor <= 0) return null;
    const existing = await this.prisma.invoice.findFirst({
      where: { paymentId: p.id, kind: 'INVOICE' },
    });
    if (existing) return existing;
    const seller = await this.settings.get('invoices.seller');
    const org = await this.prisma.organization.findUniqueOrThrow({
      where: { id: p.organizationId },
    });
    const addr = (org.address ?? {}) as Record<string, string | undefined>;
    const buyer: Snapshot = {
      name: org.legalName ?? org.displayName,
      lines: [
        addr.line1,
        addr.line2,
        [addr.city, addr.state, addr.postalCode].filter(Boolean).join(', '),
        org.countryCode,
        org.taxId ? `GSTIN/Tax ID: ${org.taxId}` : undefined,
      ].filter((x): x is string => Boolean(x)),
      countryCode: org.countryCode,
      stateCode:
        addr.stateCode ?? (org.taxId && /^\d{2}/.test(org.taxId) ? org.taxId.slice(0, 2) : null),
      gstin: org.taxId,
    };
    // Lines
    const lines: InvoiceLine[] = [];
    if (p.purpose === 'SUBSCRIPTION' && p.subscriptionId) {
      const sub = await this.prisma.subscription.findUnique({
        where: { id: p.subscriptionId },
        include: { plan: true },
      });
      const meta = (p.metadata ?? {}) as { kind?: string; renewal?: boolean };
      lines.push({
        description: `${sub?.plan.name ?? 'Plan'} — ${meta.kind === 'CHANGE' ? 'plan change (prorated)' : meta.renewal ? 'renewal' : 'subscription'}`,
        caseId: null,
        sac: seller.sac ?? null,
        quantity: 1,
        unitMinor: p.amountMinor,
        amountMinor: p.amountMinor,
      });
    } else if (p.purpose === 'CREDITS_TOPUP') {
      // Phase 4: credit pack bought through the payment router.
      const meta = (p.metadata ?? {}) as { topUp?: { packCode: string; creditsCenti: number } };
      lines.push({
        description: `Credit top-up${meta.topUp ? ` — ${meta.topUp.creditsCenti / 100} credits (${meta.topUp.packCode})` : ''}`,
        caseId: null,
        sac: seller.sac ?? null,
        quantity: 1,
        unitMinor: p.amountMinor,
        amountMinor: p.amountMinor,
      });
    } else {
      const cases = await this.prisma.case.findMany({
        where: {
          id: { in: p.allocations.map((a) => a.caseId).filter((x): x is string => Boolean(x)) },
        },
        include: { caseType: true, tier: true },
      });
      for (const a of p.allocations) {
        const c = cases.find((x) => x.id === a.caseId);
        lines.push({
          description: c
            ? `${c.caseType.name} — ${c.tier.name} (${c.reference})`
            : 'Design service',
          caseId: a.caseId,
          sac: seller.sac ?? null,
          quantity: 1,
          unitMinor: a.amountMinor,
          amountMinor: a.amountMinor,
        });
      }
    }
    const tax = splitTax(
      p.amountMinor,
      p.currency,
      { countryCode: org.countryCode, stateCode: buyer.stateCode },
      seller,
    );
    const issuedAt = p.confirmedAt ?? new Date();
    const fy = financialYear(issuedAt);
    const sellerSnap: Snapshot = {
      name: seller.legalName,
      lines: [
        seller.address,
        seller.gstin ? `GSTIN: ${seller.gstin}` : undefined,
        seller.pan ? `PAN: ${seller.pan}` : undefined,
      ].filter((x): x is string => Boolean(x)),
      stateCode: seller.stateCode ?? null,
      gstin: seller.gstin ?? null,
    };
    let inv: Invoice;
    try {
      inv = await this.prisma.$transaction(async (tx) => {
        const n = await this.nextNumber(tx, seller.entityCode, fy, 'INVOICE');
        return tx.invoice.create({
          data: {
            organizationId: p.organizationId,
            kind: 'INVOICE',
            number: `${seller.prefix}/${fy}/${String(n).padStart(5, '0')}`,
            sellerEntity: seller.entityCode,
            status: 'PAID',
            currency: p.currency,
            subtotalMinor: tax.subtotalMinor,
            taxMinor: tax.taxMinor,
            totalMinor: p.amountMinor,
            lines: lines as unknown as Prisma.InputJsonValue,
            taxBreakdown: tax.breakdown as unknown as Prisma.InputJsonValue,
            exportLutText: tax.isExport ? (seller.lutText ?? 'Export of services under LUT') : null,
            issuedAt,
            paidAt: issuedAt,
            paymentId: p.id,
            financialYear: fy,
            seller: sellerSnap as unknown as Prisma.InputJsonValue,
            buyer: buyer as unknown as Prisma.InputJsonValue,
            placeOfSupply: tax.isExport
              ? 'Outside India (export)'
              : (buyer.stateCode ?? org.countryCode),
          },
        });
      });
    } catch (e) {
      const again = await this.prisma.invoice.findFirst({
        where: { paymentId: p.id, kind: 'INVOICE' },
      });
      if (again) return again;
      throw e;
    }
    await this.audit.record({
      action: 'invoice.issued',
      entityType: 'Invoice',
      entityId: inv.id,
      actorType: 'SYSTEM',
      onBehalfOfOrgId: p.organizationId,
      after: {
        number: inv.number,
        totalMinor: inv.totalMinor,
        currency: inv.currency,
        paymentId: p.id,
      },
    });
    const members = await this.prisma.membership.findMany({
      where: {
        organizationId: p.organizationId,
        status: 'ACTIVE',
        role: {
          permissions: { some: { permission: { code: { in: ['payment.pay', 'payment.view'] } } } },
        },
      },
      select: { userId: true },
    });
    await this.notifications.notifyUsers(
      members.map((m) => m.userId),
      'INVOICE_ISSUED',
      { number: inv.number, amount: money(inv.totalMinor, inv.currency) },
      { organizationId: p.organizationId, data: { invoiceId: inv.id } },
    );
    return inv;
  }

  async get(id: string, orgId: string | null): Promise<Invoice> {
    const i = await this.prisma.invoice.findUnique({ where: { id } });
    if (!i || (orgId && i.organizationId !== orgId))
      throw new AppError('NOT_FOUND', 'Invoice not found');
    return i;
  }

  async list(q: {
    organizationId?: string;
    status?: string;
    cursor?: string;
    limit: number;
  }): Promise<Paginated<InvoiceDto>> {
    const where: Prisma.InvoiceWhereInput = {
      ...(q.organizationId ? { organizationId: q.organizationId } : {}),
      ...(q.status ? { status: q.status } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.invoice.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: q.limit + 1,
        ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
      }),
      this.prisma.invoice.count({ where }),
    ]);
    const page = rows.slice(0, q.limit);
    return {
      items: page.map((i) => this.dto(i)),
      nextCursor: rows.length > q.limit ? page[page.length - 1]!.id : null,
      total,
    };
  }

  /**
   * Language for PDF labels: explicit > request locale (set by the API's
   * locale middleware, when present) > the signed-in user's saved locale > en.
   */
  private async pdfLocale(locale?: string): Promise<string> {
    if (locale) return pdfLocale(locale);
    const ctx = currentContext() as
      (ReturnType<typeof currentContext> & { locale?: string }) | undefined;
    if (ctx?.locale) return pdfLocale(ctx.locale);
    if (!ctx?.userId) return 'en';
    const u = await this.prisma.user
      .findUnique({ where: { id: ctx.userId }, select: { locale: true } })
      .catch(() => null);
    return pdfLocale(u?.locale);
  }

  async pdf(i: Invoice, locale?: string): Promise<Buffer> {
    const lang = await this.pdfLocale(locale);
    // Labels used in meta/totals; Arabic falls back to English when no Arabic font (renderer decides the same).
    const T = pdfLabels(lang, lang === 'ar' && Boolean(arabicFontPathSafe()));
    const seller = (i.seller ?? {}) as unknown as Partial<Snapshot>;
    const buyer = (i.buyer ?? {}) as unknown as Partial<Snapshot>;
    const lines = (i.lines ?? []) as InvoiceLine[];
    const breakdown = (i.taxBreakdown ?? []) as InvoiceDto['taxBreakdown'];
    const domesticTax = breakdown.length > 0;
    return renderPdf({
      locale: lang,
      title: i.kind === 'CREDIT_NOTE' ? 'CREDIT NOTE' : domesticTax ? 'TAX INVOICE' : 'INVOICE',
      number: i.number,
      date: i.issuedAt ?? i.createdAt,
      seller: { name: seller.name ?? 'DentaCarve', lines: seller.lines ?? [] },
      buyer: { name: buyer.name ?? '', lines: buyer.lines ?? [] },
      meta: [
        [T.invoiceNo, i.number],
        [T.date, (i.issuedAt ?? i.createdAt).toISOString().slice(0, 10)],
        [T.financialYear, i.financialYear ?? ''],
        [T.placeOfSupply, i.placeOfSupply ?? ''],
        [T.status, i.status],
        [T.currency, i.currency],
      ],
      lines: lines.map((l) => ({
        description: l.description,
        sac: l.sac,
        quantity: l.quantity,
        amount: money(l.amountMinor, i.currency),
      })),
      totals: [
        [T.taxableValue, money(i.subtotalMinor, i.currency)],
        ...breakdown.map((b): [string, string] => [
          `${b.name} @ ${b.rateBps / 100}%`,
          money(b.amountMinor, i.currency),
        ]),
        ...(i.exportLutText ? ([[T.igstExport, money(0, i.currency)]] as [string, string][]) : []),
      ],
      grandTotal: [T.total, money(i.totalMinor, i.currency)],
      footer: [
        i.exportLutText ?? '',
        domesticTax ? T.inclusiveGst : '',
        i.paymentId ? fill(T.paidRef, { ref: i.paymentId }) : '',
      ],
    });
  }

  /** Payment receipt (any captured payment). */
  async receipt(paymentId: string, orgId: string | null, locale?: string): Promise<Buffer> {
    const lang = await this.pdfLocale(locale);
    const T = pdfLabels(lang, lang === 'ar' && Boolean(arabicFontPathSafe()));
    const p = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { organization: true },
    });
    if (!p || (orgId && p.organizationId !== orgId))
      throw new AppError('NOT_FOUND', 'Payment not found');
    if (!['CAPTURED', 'REFUNDED'].includes(p.status))
      throw new AppError('PRECONDITION_FAILED', 'No receipt until the payment is received');
    const inv = await this.prisma.invoice.findFirst({
      where: { paymentId: p.id, kind: 'INVOICE' },
    });
    const seller = await this.settings.get('invoices.seller');
    return renderPdf({
      locale: lang,
      title: 'RECEIPT',
      number: `RCPT-${inv?.number ?? p.id}`,
      date: p.confirmedAt ?? p.updatedAt,
      seller: { name: seller.legalName, lines: [seller.address] },
      buyer: {
        name: p.organization.legalName ?? p.organization.displayName,
        lines: [p.organization.countryCode],
      },
      meta: [
        [T.receivedOn, (p.confirmedAt ?? p.updatedAt).toISOString().slice(0, 10)],
        [T.method, p.method ?? p.provider],
        [T.reference, p.providerRef ?? '-'],
        [T.againstInvoice, inv?.number ?? '-'],
        [T.paymentId, p.id],
      ],
      lines: [
        {
          description: T.paymentThanks,
          quantity: 1,
          amount: money(p.amountMinor, p.currency),
        },
      ],
      totals: [],
      grandTotal: [T.received, money(p.amountMinor, p.currency)],
      footer: [p.status === 'REFUNDED' ? T.refunded : ''],
    });
  }
}
