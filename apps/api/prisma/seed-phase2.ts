/**
 * Phase 2 demo data (idempotent; never in production):
 *  - designer team: 3 designers (2 in-house, 1 freelancer) with skills/shifts/rate cards,
 *    a QC reviewer, a finance user and an operations user
 *  - demo clinic on CLINIC_STARTER (INR) with credits granted for the period
 *  - a pending bank transfer (UTR submitted) for DEMO-PAYMENT-VERIFICATION
 *  - one issued invoice for the paid demo case
 *  - a few in-app notifications for the demo dentist
 */
import { type Prisma, type PrismaClient } from '@prisma/client';
import { SETTINGS } from '@dd/shared';
import { financialYear, splitTax } from '../src/modules/billing/invoice-math';

const json = (v: unknown) => v as Prisma.InputJsonValue;

export const DEMO_STAFF = {
  designers: [
    {
      email: 'designer@dentaforge.local',
      name: 'Demo Designer',
      role: 'DESIGNER',
      freelancer: false,
      skills: ['crown_bridge', 'implant', 'aesthetic'],
      seniority: 'SENIOR',
      shift: [9 * 60, 18 * 60] as const,
    },
    {
      email: 'designer2@dentaforge.local',
      name: 'Priya Designer',
      role: 'DESIGNER',
      freelancer: false,
      skills: ['crown_bridge', 'removable', 'denture', 'aesthetic'],
      seniority: 'MID',
      shift: [13 * 60, 22 * 60] as const,
    },
    {
      email: 'freelancer@dentaforge.local',
      name: 'Arjun Freelancer',
      role: 'FREELANCER',
      freelancer: true,
      skills: ['crown_bridge', 'ortho', 'guided_surgery'],
      seniority: 'MID',
      shift: [22 * 60, 6 * 60] as const,
    },
  ],
  qc: { email: 'qc@dentaforge.local', name: 'Demo QC Reviewer' },
  finance: { email: 'finance@dentaforge.local', name: 'Demo Finance' },
  ops: { email: 'ops@dentaforge.local', name: 'Demo Operations' },
  /** Dev/demo only: a super admin for screenshots and how-to videos (the real one is SEED_ADMIN_EMAIL). */
  admin: { email: 'admin.demo@dentaforge.local', name: 'Demo Admin' },
};

export async function staffUser(
  prisma: PrismaClient,
  email: string,
  name: string,
  roleId: string,
  internalOrgId: string,
): Promise<string> {
  const hit = await prisma.userIdentifier.findFirst({
    where: { type: 'EMAIL', value: email, verifiedAt: { not: null } },
  });
  const userId =
    hit?.userId ??
    (
      await prisma.user.create({
        data: {
          name,
          countryCode: 'IN',
          timeZone: 'Asia/Kolkata',
          identifiers: {
            create: { type: 'EMAIL', value: email, verifiedAt: new Date(), isPrimary: true },
          },
        },
      })
    ).id;
  await prisma.membership.upsert({
    where: { userId_organizationId: { userId, organizationId: internalOrgId } },
    update: { roleId },
    create: {
      userId,
      organizationId: internalOrgId,
      roleId,
      status: 'ACTIVE',
      joinedAt: new Date(),
    },
  });
  return userId;
}

export async function seedPhase2Demo(
  prisma: PrismaClient,
  roleIds: Map<string, string>,
  demoOrgId: string,
  dentistId: string,
): Promise<Record<string, unknown>> {
  const internal = await prisma.organization.findFirstOrThrow({ where: { isInternal: true } });
  const out: Record<string, unknown> = {};

  // ── team ────────────────────────────────────────────────────────
  for (const d of DEMO_STAFF.designers) {
    const id = await staffUser(prisma, d.email, d.name, roleIds.get(d.role)!, internal.id);
    const profile = {
      isFreelancer: d.freelancer,
      skills: d.skills,
      seniority: d.seniority,
      timeZone: 'Asia/Kolkata',
      shiftStartMinute: d.shift[0],
      shiftEndMinute: d.shift[1],
      maxActiveCases: d.freelancer ? 2 : 4,
      capacityPerDay: d.freelancer ? 4 : 8,
      payoutCurrency: 'INR',
      payoutRateMinor: d.freelancer ? 30_000 : 20_000,
      rateCard: json({
        defaultPerCreditMinor: d.freelancer ? 30_000 : 20_000,
        byCaseType: d.freelancer ? { CROWN: 32_000 } : {},
      }),
      agreementSignedAt: d.freelancer ? new Date() : null,
    };
    await prisma.designerProfile.upsert({
      where: { userId: id },
      update: { skills: profile.skills },
      create: { userId: id, ...profile },
    });
  }
  const qcId = await staffUser(
    prisma,
    DEMO_STAFF.qc.email,
    DEMO_STAFF.qc.name,
    roleIds.get('QC_REVIEWER')!,
    internal.id,
  );
  await prisma.designerProfile.upsert({
    where: { userId: qcId },
    update: {
      skills: [
        'crown_bridge',
        'implant',
        'aesthetic',
        'guided_surgery',
        'removable',
        'denture',
        'ortho',
      ],
    },
    create: {
      userId: qcId,
      skills: [
        'crown_bridge',
        'implant',
        'aesthetic',
        'guided_surgery',
        'removable',
        'denture',
        'ortho',
      ],
      seniority: 'SENIOR',
      maxActiveCases: 10,
    },
  });
  await staffUser(
    prisma,
    DEMO_STAFF.finance.email,
    DEMO_STAFF.finance.name,
    roleIds.get('FINANCE')!,
    internal.id,
  );
  await staffUser(
    prisma,
    DEMO_STAFF.ops.email,
    DEMO_STAFF.ops.name,
    roleIds.get('OPERATIONS')!,
    internal.id,
  );
  await staffUser(
    prisma,
    DEMO_STAFF.admin.email,
    DEMO_STAFF.admin.name,
    roleIds.get('SUPER_ADMIN')!,
    internal.id,
  );
  out.staff = 3 + 4;

  // ── subscription + credits ─────────────────────────────────────
  let sub = await prisma.subscription.findFirst({
    where: { organizationId: demoOrgId, status: { in: ['ACTIVE', 'TRIALING'] } },
  });
  if (!sub) {
    const plan = await prisma.plan.findFirstOrThrow({
      where: { code: 'CLINIC_STARTER' },
      orderBy: { version: 'desc' },
    });
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + 1);
    sub = await prisma.subscription.create({
      data: {
        organizationId: demoOrgId,
        planId: plan.id,
        status: 'ACTIVE',
        currentPeriodStart: start,
        currentPeriodEnd: end,
        currency: 'INR',
        provider: 'TEST',
      },
    });
    const expires = new Date(end);
    expires.setUTCMonth(expires.getUTCMonth() + plan.rolloverPeriods);
    await prisma.creditLedger.upsert({
      where: { idempotencyKey: `sub:${sub.id}:grant:${start.toISOString()}` },
      update: {},
      create: {
        organizationId: demoOrgId,
        subscriptionId: sub.id,
        type: 'GRANT',
        amountCenti: plan.includedCreditsCenti,
        expiresAt: expires,
        reason: `${plan.code} credits for the period`,
        idempotencyKey: `sub:${sub.id}:grant:${start.toISOString()}`,
      },
    });
    await prisma.creditLedger.upsert({
      where: { idempotencyKey: `seed:${demoOrgId}:welcome-bonus` },
      update: {},
      create: {
        organizationId: demoOrgId,
        type: 'ADJUSTMENT',
        amountCenti: 200,
        isBonus: true,
        reason: 'Welcome bonus (demo)',
        idempotencyKey: `seed:${demoOrgId}:welcome-bonus`,
      },
    });
  }
  out.subscription = sub.id;

  // ── pending bank transfer ──────────────────────────────────────
  const pv = await prisma.case.findFirst({
    where: { reference: 'DEMO-PAYMENT-VERIFICATION', organizationId: demoOrgId },
  });
  if (
    pv &&
    !(await prisma.payment.findFirst({
      where: { provider: 'BANK_TRANSFER', allocations: { some: { caseId: pv.id } } },
    }))
  ) {
    await prisma.payment.create({
      data: {
        organizationId: demoOrgId,
        provider: 'BANK_TRANSFER',
        method: 'bank_transfer',
        providerRef: 'DEMOUTR4567890123',
        amountMinor: pv.amountMinor ?? 0,
        currency: pv.currency ?? 'INR',
        status: 'VERIFYING',
        purpose: 'CASES',
        idempotencyKey: `demo_bt_${pv.id}`,
        metadata: json({
          submittedAt: new Date().toISOString(),
          note: 'Paid from HDFC current account (demo)',
        }),
        allocations: { create: { caseId: pv.id, amountMinor: pv.amountMinor ?? 0 } },
      },
    });
    out.pendingBankTransfer = true;
  }

  // ── one invoice (for the paid demo case) ───────────────────────
  const paid = await prisma.payment.findFirst({
    where: { organizationId: demoOrgId, status: 'CAPTURED', provider: 'TEST' },
    include: { allocations: { include: { case: { include: { caseType: true, tier: true } } } } },
    orderBy: { createdAt: 'asc' },
  });
  if (paid && !(await prisma.invoice.findFirst({ where: { paymentId: paid.id } }))) {
    const seller = SETTINGS['invoices.seller'].default;
    const org = await prisma.organization.findUniqueOrThrow({ where: { id: demoOrgId } });
    const at = paid.confirmedAt ?? new Date();
    const fy = financialYear(at);
    const tax = splitTax(
      paid.amountMinor,
      paid.currency,
      { countryCode: org.countryCode, stateCode: '29' },
      seller,
    );
    const seq = await prisma.$queryRaw<{ lastNumber: number }[]>`
      INSERT INTO "InvoiceSequence" ("sellerEntity", "financialYear", "kind", "lastNumber") VALUES (${seller.entityCode}, ${fy}, 'INVOICE', 1)
      ON CONFLICT ("sellerEntity", "financialYear", "kind") DO UPDATE SET "lastNumber" = "InvoiceSequence"."lastNumber" + 1
      RETURNING "lastNumber"`;
    const lastNumber = seq[0]!.lastNumber;
    await prisma.invoice.create({
      data: {
        organizationId: demoOrgId,
        number: `${seller.prefix}/${fy}/${String(Number(lastNumber)).padStart(5, '0')}`,
        sellerEntity: seller.entityCode,
        status: 'PAID',
        currency: paid.currency,
        subtotalMinor: tax.subtotalMinor,
        taxMinor: tax.taxMinor,
        totalMinor: paid.amountMinor,
        lines: json(
          paid.allocations.map((a) => ({
            description: a.case
              ? `${a.case.caseType.name} — ${a.case.tier.name} (${a.case.reference})`
              : 'Design service',
            caseId: a.caseId,
            sac: seller.sac ?? null,
            quantity: 1,
            unitMinor: a.amountMinor,
            amountMinor: a.amountMinor,
          })),
        ),
        taxBreakdown: json(tax.breakdown),
        issuedAt: at,
        paidAt: at,
        paymentId: paid.id,
        financialYear: fy,
        seller: json({
          name: seller.legalName,
          lines: [seller.address, seller.gstin ? `GSTIN: ${seller.gstin}` : ''].filter(Boolean),
          stateCode: seller.stateCode,
        }),
        buyer: json({
          name: org.legalName ?? org.displayName,
          lines: ['Bengaluru, Karnataka', 'IN'],
          countryCode: 'IN',
          stateCode: '29',
        }),
        placeOfSupply: '29',
      },
    });
    out.invoice = true;
  }

  // ── notifications for the demo dentist ─────────────────────────
  if ((await prisma.notification.count({ where: { userId: dentistId } })) === 0) {
    const ref = async (r: string) =>
      (
        await prisma.case.findFirst({
          where: { reference: r, organizationId: demoOrgId },
          select: { id: true },
        })
      )?.id ?? null;
    const rows = [
      {
        eventCode: 'PREVIEW_READY',
        title: 'Design ready for review',
        body: 'DEMO-PREVIEW-READY: your crown design is ready. Review and approve it.',
        caseRef: 'DEMO-PREVIEW-READY',
        read: false,
        hoursAgo: 1,
      },
      {
        eventCode: 'PAYMENT_DUE',
        title: 'Payment due',
        body: 'DEMO-AWAITING-PAYMENT is approved. Pay to release the files.',
        caseRef: 'DEMO-AWAITING-PAYMENT',
        read: false,
        hoursAgo: 3,
      },
      {
        eventCode: 'FILES_RELEASED',
        title: 'Files ready to download',
        body: 'DEMO-FILES-RELEASED: manufacturing files are ready.',
        caseRef: 'DEMO-FILES-RELEASED',
        read: false,
        hoursAgo: 6,
      },
      {
        eventCode: 'SUBSCRIPTION_ACTIVATED',
        title: 'Clinic Starter is active',
        body: '10 design credits were added to your account.',
        caseRef: null,
        read: true,
        hoursAgo: 30,
      },
      {
        eventCode: 'CASE_ON_HOLD',
        title: 'Case on hold',
        body: 'DEMO-ON-HOLD needs a bite scan before design can start.',
        caseRef: 'DEMO-ON-HOLD',
        read: true,
        hoursAgo: 48,
      },
    ];
    for (const n of rows) {
      const caseId = n.caseRef ? await ref(n.caseRef) : null;
      await prisma.notification.create({
        data: {
          userId: dentistId,
          organizationId: demoOrgId,
          caseId,
          eventCode: n.eventCode,
          title: n.title,
          body: n.body,
          data: json({ caseRef: n.caseRef, ...(caseId ? { caseId } : {}) }),
          readAt: n.read ? new Date(Date.now() - (n.hoursAgo - 1) * 3_600_000) : null,
          createdAt: new Date(Date.now() - n.hoursAgo * 3_600_000),
        },
      });
    }
    out.notifications = rows.length;
  }
  return out;
}
