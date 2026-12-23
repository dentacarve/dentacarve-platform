/**
 * Demo data for local development (never runs in production):
 *  - "Demo Dental Clinic" (India, INR) owned by the demo dentist, who signs
 *    in with +91 98765 43210 or dr.demo@dentacarve.local (OTP; dev code is
 *    in the API log / `devCode`);
 *  - a demo designer (designer@dentacarve.local) in the platform org;
 *  - one demo case per workflow status (reference DEMO-<STATUS>) with the
 *    procedural STL fixtures as inputs/outputs and a watermarked preview;
 *  - "Pay-per-case Dental Studio" (India, INR, NO plan / credits) owned by
 *    +91 98765 00001 / dr.paygo@dentacarve.local, with PAYGO-* cases to demo
 *    the card/UPI (Test provider) and bank-transfer payment flows.
 * Files go to the local storage driver (LOCAL_STORAGE_DIR).
 *
 * SEED_DEMO_RESET=true (or `pnpm --filter @dd/api db:seed:demo-reset`) first
 * deletes both demo clinics' cases, orders, payments, invoices, credit
 * debits and notifications, then recreates them — so approve / pay flows can
 * be demoed again. See resetDemo().
 */
import { readFileSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { type Prisma, type PrismaClient } from '@prisma/client';
import { createHash } from 'node:crypto';
import { DEFAULT_WORKFLOW, quote, selectRuleSet, type PricingRuleSet } from '@dd/shared';
import { makePreviewStl } from '../src/modules/cases/stl';
import { DESIGNER_ACTIVE_STATUSES } from '../src/modules/designers/sla';

export const DEMO_PHONE = '+919876543210';
export const DEMO_EMAIL = 'dr.demo@dentacarve.local';
export const DEMO_DESIGNER_EMAIL = 'designer@dentacarve.local';
export const DEMO_ORG_NAME = 'Demo Dental Clinic';
export const PAYGO_PHONE = '+919876500001';
export const PAYGO_EMAIL = 'dr.paygo@dentacarve.local';
export const PAYGO_ORG_NAME = 'Pay-per-case Dental Studio';

import { seedPhase2Demo } from './seed-phase2';
const FIXTURES = path.join(__dirname, 'fixtures');
const json = (v: unknown) => v as Prisma.InputJsonValue;
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

/** Order of the happy path; each status implies the steps before it happened. */
const PATH = [
  'DRAFT',
  'SUBMITTED',
  'VALIDATING',
  'INTAKE_REVIEW',
  'READY_FOR_ASSIGNMENT',
  'ASSIGNED',
  'IN_DESIGN',
  'IN_QC',
  'PREVIEW_PROCESSING',
  'PREVIEW_READY',
  'APPROVED',
  'AWAITING_PAYMENT',
  'PAYMENT_VERIFICATION',
  'PAID',
  'FILES_RELEASED',
  'COMPLETED',
  'CLOSED',
];

async function user(
  prisma: PrismaClient,
  name: string,
  identifiers: { type: 'PHONE' | 'EMAIL'; value: string }[],
) {
  for (const i of identifiers) {
    const hit = await prisma.userIdentifier.findFirst({
      where: { ...i, verifiedAt: { not: null } },
    });
    if (hit) return hit.userId;
  }
  const u = await prisma.user.create({
    data: {
      name,
      countryCode: 'IN',
      timeZone: 'Asia/Kolkata',
      identifiers: {
        create: identifiers.map((i, n) => ({ ...i, verifiedAt: new Date(), isPrimary: n === 0 })),
      },
    },
  });
  return u.id;
}

export async function seedDemo(
  prisma: PrismaClient,
  roleIds: Map<string, string>,
): Promise<Record<string, unknown>> {
  const storageRoot = path.resolve(process.env.LOCAL_STORAGE_DIR ?? '.data/uploads');
  const put = async (key: string, body: Buffer) => {
    const p = path.join(storageRoot, key);
    await mkdir(path.dirname(p), { recursive: true });
    await writeFile(p, body);
  };

  const dentistId = await user(prisma, 'Dr. Demo Dentist', [
    { type: 'PHONE', value: DEMO_PHONE },
    { type: 'EMAIL', value: DEMO_EMAIL },
  ]);
  const designerId = await user(prisma, 'Demo Designer', [
    { type: 'EMAIL', value: DEMO_DESIGNER_EMAIL },
  ]);
  const internal = await prisma.organization.findFirstOrThrow({ where: { isInternal: true } });
  await prisma.membership.upsert({
    where: { userId_organizationId: { userId: designerId, organizationId: internal.id } },
    update: {},
    create: {
      userId: designerId,
      organizationId: internal.id,
      roleId: roleIds.get('DESIGNER')!,
      status: 'ACTIVE',
      joinedAt: new Date(),
    },
  });

  const org = await clinicOrg(prisma, roleIds, dentistId, {
    name: DEMO_ORG_NAME,
    legalName: 'Demo Dental Clinic Pvt Ltd',
  });
  const paygoDentistId = await user(prisma, 'Dr. Pay-per-case', [
    { type: 'PHONE', value: PAYGO_PHONE },
    { type: 'EMAIL', value: PAYGO_EMAIL },
  ]);
  const paygoOrg = await clinicOrg(prisma, roleIds, paygoDentistId, {
    name: PAYGO_ORG_NAME,
    legalName: 'Pay-per-case Dental Studio LLP',
  });
  const paygo = await seedPaygoCases(prisma, put, {
    orgId: paygoOrg.id,
    dentistId: paygoDentistId,
    designerId,
  });

  if (await prisma.case.findFirst({ where: { reference: 'DEMO-DRAFT' } })) {
    await roomToClaim(prisma, designerId);
    return {
      demoOrgId: org.id,
      cases: 'already seeded',
      paygoOrgId: paygoOrg.id,
      paygo,
      phase2: await seedPhase2Demo(prisma, roleIds, org.id, dentistId),
    };
  }

  const statuses = [...PATH, 'ON_HOLD', 'REVISION_REQUESTED', 'REMAKE_REQUESTED', 'CANCELLED'];
  const created = await seedCases(
    prisma,
    put,
    { orgId: org.id, dentistId, designerId },
    statuses.map((status) => ({ status, reference: `DEMO-${status.replace(/_/g, '-')}` })),
  );
  await roomToClaim(prisma, designerId);
  return {
    demoOrgId: org.id,
    demoCases: created,
    paygoOrgId: paygoOrg.id,
    paygo,
    phase2: await seedPhase2Demo(prisma, roleIds, org.id, dentistId),
  };
}

type Put = (key: string, body: Buffer) => Promise<void>;
interface CaseCtx {
  orgId: string;
  dentistId: string;
  designerId: string;
}

/**
 * Creates one crown case per item at the given status, with the history,
 * files, design version, preview, approval and payment that status implies.
 */
async function seedCases(
  prisma: PrismaClient,
  put: Put,
  ctx: CaseCtx,
  items: { status: string; reference: string }[],
): Promise<number> {
  const crown = await prisma.caseType.findUniqueOrThrow({ where: { code: 'CROWN' } });
  const tier = await prisma.turnaroundTier.findUniqueOrThrow({ where: { code: 'STANDARD' } });
  const wf = await prisma.workflowDefinition.findFirstOrThrow({
    where: { code: DEFAULT_WORKFLOW.code, active: true },
    orderBy: { version: 'desc' },
  });
  const rxForm = await prisma.rxFormVersion.findFirst({
    where: { caseTypeId: crown.id },
    orderBy: { version: 'desc' },
  });
  const sets = await prisma.pricingRuleSet.findMany({
    where: { currency: 'INR', status: 'PUBLISHED' },
    include: { rules: true },
  });
  const engineSets = sets.map((s): PricingRuleSet => ({
    id: s.id,
    code: s.code,
    version: s.version,
    currency: s.currency,
    effectiveFrom: s.effectiveFrom,
    effectiveTo: s.effectiveTo,
    rules: s.rules
      .filter((r) => r.kind === 'BASE')
      .map((r) => ({
        id: r.id,
        kind: 'BASE' as const,
        caseTypeCode: r.caseTypeCode ?? '',
        tierCode: r.tierCode ?? '',
        basis: (r.basis ?? 'PER_UNIT') as 'PER_UNIT',
        unitAmountMinor: r.unitAmountMinor ?? 0,
        active: r.active,
      })),
  }));
  const snapshot = quote(selectRuleSet(engineSets, 'INR', new Date()), {
    caseTypeCode: 'CROWN',
    tierCode: 'STANDARD',
    units: 1,
    currency: 'INR',
  });

  const fx = (n: string) => readFileSync(path.join(FIXTURES, n));
  const inputs = [
    { kind: 'SCAN_PREP', slot: 'prep', buf: fx('sample-prep-scan.stl') },
    { kind: 'SCAN_OPPOSING', slot: 'opposing', buf: fx('sample-opposing-scan.stl') },
    { kind: 'SCAN_BITE', slot: 'bite', buf: fx('sample-bite-scan.stl') },
  ];
  const crownStl = fx('sample-tooth-crown.stl');
  const day = 86_400_000;
  let created = 0;
  for (const [i, { status, reference }] of items.entries()) {
    const pathIdx = PATH.indexOf(status);
    const reached = (s: string) => {
      const target = PATH.indexOf(s);
      if (status === 'ON_HOLD') return target <= PATH.indexOf('VALIDATING');
      if (status === 'REVISION_REQUESTED') return target <= PATH.indexOf('PREVIEW_READY');
      if (status === 'REMAKE_REQUESTED') return target <= PATH.indexOf('COMPLETED');
      if (status === 'CANCELLED') return target <= PATH.indexOf('INTAKE_REVIEW');
      return pathIdx >= target;
    };
    const createdAt = new Date(Date.now() - ((items.length - i) * day) / 4);
    const submitted = reached('SUBMITTED');
    const hasDesign = reached('IN_QC') || status === 'REVISION_REQUESTED';
    const previewed = reached('PREVIEW_READY') || status === 'REVISION_REQUESTED';
    const approved = reached('APPROVED');
    const paid = reached('PAID');
    const order = await prisma.order.create({
      data: { organizationId: ctx.orgId, channel: 'MOBILE', createdById: ctx.dentistId, createdAt },
    });
    const c = await prisma.case.create({
      data: {
        reference,
        orderId: order.id,
        organizationId: ctx.orgId,
        prescriberUserId: ctx.dentistId,
        patientReference: `PT-${1000 + i}`,
        caseTypeId: crown.id,
        rxFormVersionId: rxForm?.id ?? null,
        rx: json({
          shade: 'A2',
          material: 'ZIRCONIA',
          manufacturingMethod: 'MILL',
          notes: 'Demo case',
        }),
        tierId: tier.id,
        status,
        workflowDefinitionId: wf.id,
        intakeChannel: 'MOBILE',
        priceSnapshot: json(snapshot),
        amountMinor: snapshot.totalMinor,
        currency: 'INR',
        creditsCenti: crown.creditWeightCenti,
        submittedAt: submitted ? new Date(createdAt.getTime() + 600_000) : null,
        slaDueAt: submitted
          ? new Date(createdAt.getTime() + 600_000 + tier.durationMinutes * 60_000)
          : null,
        slaPausedAt: status === 'ON_HOLD' ? new Date() : null,
        assignedDesignerId: reached('ASSIGNED') ? ctx.designerId : null,
        approvedAt: approved ? new Date() : null,
        paidAt: paid ? new Date() : null,
        releasedAt: reached('FILES_RELEASED') ? new Date() : null,
        completedAt: reached('COMPLETED') ? new Date() : null,
        cancelledAt: status === 'CANCELLED' ? new Date() : null,
        createdById: ctx.dentistId,
        createdAt,
        teeth: { create: [{ fdi: 36, role: 'PREP' }] },
      },
    });
    // inputs (all but one for the on-hold case)
    for (const [n, f] of inputs.entries()) {
      if (status === 'ON_HOLD' && f.slot === 'bite') continue;
      const key = `org/${ctx.orgId}/case/${c.id}/originals/demo${n}.stl`;
      await put(key, f.buf);
      await prisma.caseFile.create({
        data: {
          caseId: c.id,
          kind: f.kind,
          slot: f.slot,
          storageKey: key,
          originalName: `scan_${f.slot}.stl`,
          displayName: `${reference}_${f.slot}_1.stl`,
          contentType: 'model/stl',
          sizeBytes: BigInt(f.buf.length),
          sha256: sha(f.buf),
          uploadStatus: 'UPLOADED',
          virusStatus: 'SKIPPED',
          processingStatus: 'READY',
          uploadedById: ctx.dentistId,
        },
      });
    }
    // status history along the path
    let prev: string | null = null;
    const trail = PATH.filter((s) => reached(s) && s !== status);
    if (status !== 'DRAFT' && !trail.includes('DRAFT')) trail.unshift('DRAFT');
    for (const [k, s] of [...trail, status].entries()) {
      await prisma.caseStatusEvent.create({
        data: {
          caseId: c.id,
          fromStatus: prev,
          toStatus: s,
          actorId: ['VALIDATING', 'PREVIEW_READY', 'AWAITING_PAYMENT', 'FILES_RELEASED'].includes(s)
            ? null
            : ctx.dentistId,
          actorType: ['VALIDATING', 'PREVIEW_READY', 'AWAITING_PAYMENT', 'FILES_RELEASED'].includes(
            s,
          )
            ? 'SYSTEM'
            : 'USER',
          reasonCode:
            s === 'ON_HOLD' ? 'MISSING_SCAN' : s === 'CANCELLED' ? 'CUSTOMER_REQUEST' : null,
          createdAt: new Date(createdAt.getTime() + k * 3_600_000),
        },
      });
      prev = s;
    }
    if (reached('ASSIGNED'))
      await prisma.assignment.create({
        data: { caseId: c.id, userId: ctx.designerId, role: 'DESIGNER', assignedAt: new Date() },
      });
    if (hasDesign) {
      const v = await prisma.designVersion.create({
        data: {
          caseId: c.id,
          number: 1,
          designerId: ctx.designerId,
          status: approved
            ? 'APPROVED'
            : status === 'REVISION_REQUESTED'
              ? 'SUPERSEDED'
              : previewed
                ? 'PREVIEW_READY'
                : 'SUBMITTED',
          submittedAt: new Date(),
        },
      });
      const outKey = `org/${ctx.orgId}/case/${c.id}/outputs/demo-crown.stl`;
      await put(outKey, crownStl);
      await prisma.caseFile.create({
        data: {
          caseId: c.id,
          designVersionId: v.id,
          kind: 'OUTPUT_RESTORATION',
          storageKey: outKey,
          displayName: `${reference}_restoration_1.stl`,
          contentType: 'model/stl',
          sizeBytes: BigInt(crownStl.length),
          sha256: sha(crownStl),
          isOriginal: false,
          uploadStatus: 'UPLOADED',
          virusStatus: 'SKIPPED',
          processingStatus: 'READY',
          uploadedById: ctx.designerId,
        },
      });
      if (previewed) {
        const prev = makePreviewStl(crownStl, `${reference} v1`);
        const pKey = `org/${ctx.orgId}/case/${c.id}/previews/demo-preview.stl`;
        await put(pKey, prev);
        await prisma.caseFile.create({
          data: {
            caseId: c.id,
            designVersionId: v.id,
            kind: 'PREVIEW_MESH',
            storageKey: pKey,
            displayName: `${reference}_preview_v1.stl`,
            contentType: 'model/stl',
            sizeBytes: BigInt(prev.length),
            sha256: sha(prev),
            deidentified: true,
            isOriginal: false,
            uploadStatus: 'UPLOADED',
            virusStatus: 'SKIPPED',
            processingStatus: 'READY',
          },
        });
        await prisma.preview.create({
          data: {
            designVersionId: v.id,
            assetKeys: json({ mesh: pKey }),
            protection: json({ watermark: true, perturbationMm: 0.05, format: 'stl' }),
            watermarkKey: pKey,
          },
        });
      }
      if (status === 'REVISION_REQUESTED') {
        const r = await prisma.revision.create({
          data: {
            caseId: c.id,
            designVersionId: v.id,
            requestedById: ctx.dentistId,
            categories: ['CONTACTS'],
            comment: 'Mesial contact a little light, please strengthen.',
          },
        });
        await prisma.comment.create({
          data: {
            caseId: c.id,
            designVersionId: v.id,
            revisionId: r.id,
            authorId: ctx.dentistId,
            body: 'Mesial contact a little light, please strengthen.',
            anchor: json({ meshId: 'preview', position: [3.2, 0.4, 6.1] }),
          },
        });
      }
      if (approved) {
        await prisma.case.update({ where: { id: c.id }, data: { approvedVersionId: v.id } });
        await prisma.approval.create({
          data: { caseId: c.id, designVersionId: v.id, approverId: ctx.dentistId },
        });
      }
    }
    if (paid) {
      await prisma.payment.create({
        data: {
          organizationId: ctx.orgId,
          provider: 'TEST',
          providerRef: `demo_${reference}`,
          amountMinor: snapshot.totalMinor,
          currency: 'INR',
          status: 'CAPTURED',
          idempotencyKey: `demo_${c.id}`,
          confirmedAt: new Date(),
          allocations: { create: { caseId: c.id, amountMinor: snapshot.totalMinor } },
        },
      });
    }
    created++;
  }
  return created;
}

/** Find-or-create a clinic owned by `ownerId` (+ ACTIVE ORG_OWNER membership). */
/**
 * Demo walk-throughs keep giving the demo designer cases. Keep their limit a few cases
 * above what they hold, so the queue still shows "Claim" (it hides at the limit).
 */
async function roomToClaim(prisma: PrismaClient, designerId: string): Promise<void> {
  const profile = await prisma.designerProfile.findUnique({ where: { userId: designerId } });
  if (!profile) return;
  const active = await prisma.case.count({
    where: { assignedDesignerId: designerId, status: { in: DESIGNER_ACTIVE_STATUSES } },
  });
  const want = active + 5;
  if (profile.maxActiveCases < want)
    await prisma.designerProfile.update({
      where: { userId: designerId },
      data: { maxActiveCases: want },
    });
}

async function clinicOrg(
  prisma: PrismaClient,
  roleIds: Map<string, string>,
  ownerId: string,
  o: { name: string; legalName: string },
) {
  const org =
    (await prisma.organization.findFirst({
      where: { displayName: o.name, createdById: ownerId },
    })) ??
    (await prisma.organization.create({
      data: {
        typeCode: 'CLINIC',
        displayName: o.name,
        legalName: o.legalName,
        countryCode: 'IN',
        billingCurrency: 'INR',
        createdById: ownerId,
        preferences: json({ demo: true }),
      },
    }));
  await prisma.membership.upsert({
    where: { userId_organizationId: { userId: ownerId, organizationId: org.id } },
    update: {},
    create: {
      userId: ownerId,
      organizationId: org.id,
      roleId: roleIds.get('ORG_OWNER')!,
      status: 'ACTIVE',
      joinedAt: new Date(),
    },
  });
  return org;
}

/**
 * Pay-per-case clinic (no plan, no credits): a case to approve then pay by
 * card/UPI (Test provider locally), one to pay by bank transfer, one whose
 * transfer is being verified, plus in-design and released cases for context.
 */
async function seedPaygoCases(
  prisma: PrismaClient,
  put: Put,
  ctx: CaseCtx,
): Promise<Record<string, unknown>> {
  if (await prisma.case.findFirst({ where: { reference: 'PAYGO-PREVIEW-READY' } }))
    return { cases: 'already seeded' };
  const items = [
    { status: 'IN_DESIGN', reference: 'PAYGO-IN-DESIGN' },
    { status: 'PREVIEW_READY', reference: 'PAYGO-PREVIEW-READY' },
    { status: 'AWAITING_PAYMENT', reference: 'PAYGO-AWAITING-PAYMENT' },
    { status: 'AWAITING_PAYMENT', reference: 'PAYGO-AWAITING-PAYMENT-BANK' },
    { status: 'PAYMENT_VERIFICATION', reference: 'PAYGO-PAYMENT-VERIFICATION' },
    { status: 'FILES_RELEASED', reference: 'PAYGO-FILES-RELEASED' },
  ];
  const cases = await seedCases(prisma, put, ctx, items);
  const pv = await prisma.case.findUniqueOrThrow({
    where: { reference: 'PAYGO-PAYMENT-VERIFICATION' },
  });
  await prisma.payment.create({
    data: {
      organizationId: ctx.orgId,
      provider: 'BANK_TRANSFER',
      method: 'bank_transfer',
      providerRef: 'PAYGOUTR123456789',
      amountMinor: pv.amountMinor ?? 0,
      currency: pv.currency ?? 'INR',
      status: 'VERIFYING',
      purpose: 'CASES',
      idempotencyKey: `demo_bt_${pv.id}`,
      metadata: json({ submittedAt: new Date().toISOString(), note: 'NEFT from ICICI (demo)' }),
      allocations: { create: { caseId: pv.id, amountMinor: pv.amountMinor ?? 0 } },
    },
  });
  return { cases };
}

/**
 * SEED_DEMO_RESET: wipe both demo clinics' transactional data so seedDemo()
 * recreates one case per status (fresh DEMO-PREVIEW-READY / -AWAITING-PAYMENT
 * etc.), the starter subscription + credits, the pending bank transfer, the
 * invoice and the inbox. Users, organisations, memberships, staff, catalogue
 * audit / PHI-access logs (append-only) are kept. Never runs in production.
 */
export async function resetDemo(prisma: PrismaClient): Promise<Record<string, number>> {
  if (process.env.NODE_ENV === 'production') throw new Error('SEED_DEMO_RESET is dev-only');
  const owners = await prisma.userIdentifier.findMany({
    where: { value: { in: [DEMO_EMAIL, PAYGO_EMAIL] }, type: 'EMAIL' },
    select: { userId: true },
  });
  const ownerIds = owners.map((o) => o.userId);
  const orgs = await prisma.organization.findMany({
    where: { displayName: { in: [DEMO_ORG_NAME, PAYGO_ORG_NAME] }, createdById: { in: ownerIds } },
    select: { id: true },
  });
  const orgIds = orgs.map((o) => o.id);
  if (orgIds.length === 0) return { orgs: 0 };
  const caseIds = (
    await prisma.case.findMany({ where: { organizationId: { in: orgIds } }, select: { id: true } })
  ).map((c) => c.id);
  const inCases = { in: caseIds };
  const counts = await prisma.$transaction(async (tx) => {
    // RESTRICT foreign keys to DesignVersion go first; the rest cascade from Case.
    await tx.revision.deleteMany({ where: { caseId: inCases } });
    await tx.approval.deleteMany({ where: { caseId: inCases } });
    await tx.qcReview.deleteMany({ where: { caseId: inCases } });
    // Loose (no FK) case references. PhiAccessLog / AuditLog are append-only (DB triggers) and stay.
    await tx.designerEarning.deleteMany({ where: { caseId: inCases } });
    await tx.downloadEvent.deleteMany({ where: { caseId: inCases } });
    await tx.remakeRequest.deleteMany({
      where: { OR: [{ originalCaseId: inCases }, { newCaseId: inCases }] },
    });
    const notifications = await tx.notification.deleteMany({
      where: {
        OR: [{ organizationId: { in: orgIds } }, { caseId: inCases }, { userId: { in: ownerIds } }],
      },
    });
    await tx.refund.deleteMany({ where: { payment: { organizationId: { in: orgIds } } } });
    const invoices = await tx.invoice.deleteMany({ where: { organizationId: { in: orgIds } } });
    const payments = await tx.payment.deleteMany({ where: { organizationId: { in: orgIds } } });
    await tx.creditLedger.deleteMany({ where: { organizationId: { in: orgIds } } });
    await tx.subscription.deleteMany({ where: { organizationId: { in: orgIds } } });
    const cases = await tx.case.deleteMany({ where: { id: inCases } });
    const orders = await tx.order.deleteMany({ where: { organizationId: { in: orgIds } } });
    return {
      orgs: orgIds.length,
      cases: cases.count,
      orders: orders.count,
      payments: payments.count,
      invoices: invoices.count,
      notifications: notifications.count,
    };
  });
  const storageRoot = path.resolve(process.env.LOCAL_STORAGE_DIR ?? '.data/uploads');
  for (const id of orgIds)
    await rm(path.join(storageRoot, 'org', id, 'case'), { recursive: true, force: true });
  return counts;
}
