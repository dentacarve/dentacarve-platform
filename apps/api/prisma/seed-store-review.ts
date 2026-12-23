/**
 * Demo clinic for the App Store / Google Play reviewers (and for the store
 * screenshots): one clinic, one owner who signs in by email or phone, a handful of cases
 * in different states, plan credits, a short chat and alerts. Synthetic
 * geometry only; no patient data and no payment rows, so finance reports stay clean.
 *
 *   DATABASE_URL=… S3_ENDPOINT=… R2_… pnpm --filter @dd/api exec tsx prisma/seed-store-review.ts
 *
 * Safe to run again: it only ever touches the clinic marked
 * preferences.storeReview, whose cases are deleted and recreated.
 * The fixed sign-in code is the separate setting `otp.reviewer`.
 */
import { createHash } from 'node:crypto';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { PrismaClient, type Prisma } from '@prisma/client';
import { DEFAULT_WORKFLOW, quote, selectRuleSet, type PricingRuleSet } from '@dd/shared';
import { generateToothStl, makePreviewStl, writeStl } from '../src/modules/cases/stl';

const EMAIL = process.env.REVIEW_EMAIL ?? 'review@dentacarve.com';
/** 555-01xx is reserved for fiction: valid to type, but it can never ring a real person. */
const PHONE = process.env.REVIEW_PHONE ?? '+12025550142';
const CLINIC = 'Sample Dental Clinic';
const OWNER = 'Dr. Sample';
const DESIGNER = 'DentaCarve design team';

type V3 = [number, number, number];
const json = (v: unknown) => v as Prisma.InputJsonValue;
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const MIN = 60_000;
const HOUR = 60 * MIN;

/** A smooth molar crown with cusps, grooves and a hollow inside (mm). */
export function molarCrownStl(header: string): Buffer {
  const segs = 144;
  const side = 44;
  const top = 44;
  const outline = (a: number, k: number) => {
    // rounded rectangle, slightly longer front to back, with shallow buccal and lingual dips
    const c = Math.abs(Math.cos(a));
    const s = Math.abs(Math.sin(a));
    const r = 1 / Math.pow(Math.pow(c / 5.5, 2.7) + Math.pow(s / 5.1, 2.7), 1 / 2.7);
    return k * r * (1 - 0.045 * Math.pow(s, 10));
  };
  const cusps: [number, number, number, number][] = [
    [2.6, 2.5, 2.0, 1.75],
    [-2.5, 2.4, 1.8, 1.7],
    [2.5, -2.4, 1.75, 1.7],
    [-2.5, -2.3, 1.65, 1.65],
  ];
  const occlusal = (x: number, y: number) => {
    let z = 5.0;
    for (const [cx, cy, h, w] of cusps)
      z += h * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * w * w));
    // central groove and the two crossing grooves
    z -= 0.5 * Math.exp(-(y * y) / 0.12) * Math.exp(-(x * x) / 9);
    z -= 0.38 * Math.exp(-((x - 0.25 * y) ** 2) / 0.12) * Math.exp(-(y * y) / 9);
    return z;
  };
  const rimR = 0.86;
  const outer = (i: number, j: number): V3 => {
    const a = (j / segs) * Math.PI * 2;
    if (i <= side) {
      const t = i / side;
      const bulge = 0.8 + 0.2 * Math.sin(Math.min(1, t / 0.62) * (Math.PI / 2));
      const k = t < 0.62 ? bulge : 1 - (1 - rimR) * Math.pow((t - 0.62) / 0.38, 2);
      const r = outline(a, k);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      const rim = occlusal(Math.cos(a) * outline(a, rimR), Math.sin(a) * outline(a, rimR));
      const margin = 0.35 * Math.cos(2 * a);
      return [x, y, margin + (rim - margin) * t];
    }
    const k = rimR * (1 - (i - side) / top);
    const r = outline(a, k);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    return [x, y, occlusal(x, y)];
  };
  const inner = (i: number, j: number): V3 => {
    const a = (j / segs) * Math.PI * 2;
    const t = Math.min(1, i / 24);
    const k = i <= 24 ? 0.7 - 0.14 * t : 0.56 * (1 - (i - 24) / 12);
    const r = outline(a, k);
    return [Math.cos(a) * r, Math.sin(a) * r, 0.35 * Math.cos(2 * a) * (1 - t) + 4.1 * t];
  };
  const tris: [V3, V3, V3][] = [];
  const area = ([a, b, c]: [V3, V3, V3]) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as V3;
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as V3;
    return Math.hypot(
      u[1] * v[2] - u[2] * v[1],
      u[2] * v[0] - u[0] * v[2],
      u[0] * v[1] - u[1] * v[0],
    );
  };
  const quad = (a: V3, b: V3, c: V3, d: V3) => {
    for (const t of [
      [a, b, c],
      [a, c, d],
    ] as [V3, V3, V3][])
      if (area(t) > 1e-9) tris.push(t);
  };
  for (let j = 0; j < segs; j++) {
    for (let i = 0; i < side + top; i++)
      quad(outer(i, j), outer(i, j + 1), outer(i + 1, j + 1), outer(i + 1, j));
    for (let i = 0; i < 36; i++)
      quad(inner(i, j + 1), inner(i, j), inner(i + 1, j), inner(i + 1, j + 1));
    quad(inner(0, j), inner(0, j + 1), outer(0, j + 1), outer(0, j));
  }
  return writeStl(tris, header);
}

interface Item {
  status: 'PREVIEW_READY' | 'IN_DESIGN' | 'ON_HOLD' | 'FILES_RELEASED' | 'DRAFT';
  type: string;
  teeth: number[];
  tier: 'STANDARD' | 'EXPRESS';
  shade: string;
  ageHours: number;
  note?: string;
  chat?: { from: 'doctor' | 'designer'; minutesAgo: number; body: string }[];
}

const ITEMS: Item[] = [
  {
    status: 'FILES_RELEASED',
    type: 'CROWN',
    teeth: [46],
    tier: 'STANDARD',
    shade: 'A3',
    ageHours: 70,
  },
  {
    status: 'ON_HOLD',
    type: 'CROWN',
    teeth: [16],
    tier: 'STANDARD',
    shade: 'A1',
    ageHours: 9,
    chat: [{ from: 'designer', minutesAgo: 70, body: 'Please add the bite scan for this case.' }],
  },
  { status: 'DRAFT', type: 'CROWN', teeth: [25], tier: 'STANDARD', shade: 'A2', ageHours: 4 },
  {
    status: 'IN_DESIGN',
    type: 'IMPLANT_CROWN',
    teeth: [14],
    tier: 'EXPRESS',
    shade: 'A2',
    ageHours: 2,
    chat: [
      { from: 'designer', minutesAgo: 64, body: 'Hi Doctor, the scans look good. Design started.' },
      { from: 'doctor', minutesAgo: 58, body: 'Thanks. Please keep the contacts light.' },
      { from: 'designer', minutesAgo: 55, body: 'Sure, light contacts on both sides.' },
      { from: 'doctor', minutesAgo: 31, body: 'Can I see it today?' },
      { from: 'designer', minutesAgo: 27, body: 'Yes. The 3D preview will be ready this evening.' },
    ],
  },
  {
    status: 'PREVIEW_READY',
    type: 'CROWN',
    teeth: [26],
    tier: 'STANDARD',
    shade: 'A2',
    ageHours: 8,
  },
  {
    status: 'PREVIEW_READY',
    type: 'CROWN',
    teeth: [36],
    tier: 'EXPRESS',
    shade: 'A2',
    ageHours: 5,
    note: 'Chamfer margin, 0.5 mm.',
  },
];

const TRAIL: Record<Item['status'], string[]> = {
  DRAFT: ['DRAFT'],
  ON_HOLD: ['DRAFT', 'SUBMITTED', 'VALIDATING', 'ON_HOLD'],
  IN_DESIGN: ['DRAFT', 'SUBMITTED', 'VALIDATING', 'INTAKE_REVIEW', 'ASSIGNED', 'IN_DESIGN'],
  PREVIEW_READY: [
    'DRAFT',
    'SUBMITTED',
    'VALIDATING',
    'INTAKE_REVIEW',
    'ASSIGNED',
    'IN_DESIGN',
    'IN_QC',
    'PREVIEW_READY',
  ],
  FILES_RELEASED: [
    'DRAFT',
    'SUBMITTED',
    'VALIDATING',
    'INTAKE_REVIEW',
    'ASSIGNED',
    'IN_DESIGN',
    'IN_QC',
    'PREVIEW_READY',
    'APPROVED',
    'PAID',
    'FILES_RELEASED',
  ],
};

async function main() {
  const env = (k: string) => {
    const v = process.env[k];
    if (!v) throw new Error(`${k} is required`);
    return v;
  };
  const prisma = new PrismaClient();
  const s3 = new S3Client({
    region: process.env.S3_REGION ?? 'auto',
    endpoint: env('S3_ENDPOINT'),
    forcePathStyle: true,
    credentials: {
      accessKeyId: env('R2_ACCESS_KEY_ID'),
      secretAccessKey: env('R2_SECRET_ACCESS_KEY'),
    },
  });
  const put = (Key: string, Body: Buffer) =>
    s3.send(
      new PutObjectCommand({ Bucket: env('R2_BUCKET'), Key, Body, ContentType: 'model/stl' }),
    );

  // ── owner, clinic, designer name ──
  const known = await prisma.userIdentifier.findFirst({ where: { type: 'EMAIL', value: EMAIL } });
  const ownerId =
    known?.userId ??
    (
      await prisma.user.create({
        data: {
          name: OWNER,
          countryCode: 'IN',
          timeZone: 'Asia/Kolkata',
          identifiers: {
            create: [{ type: 'EMAIL', value: EMAIL, verifiedAt: new Date(), isPrimary: true }],
          },
        },
      })
    ).id;
  // Second way in: the sample phone number, verified here because no SMS can reach it.
  const phone = await prisma.userIdentifier.findFirst({ where: { type: 'PHONE', value: PHONE } });
  if (phone && phone.userId !== ownerId) throw new Error('REVIEW_PHONE belongs to another account');
  if (!phone)
    await prisma.userIdentifier.create({
      data: { userId: ownerId, type: 'PHONE', value: PHONE, verifiedAt: new Date() },
    });
  // The address has no mailbox: alerts go to the phone and the app, never by email.
  await prisma.user.update({
    where: { id: ownerId },
    data: { notificationPrefs: { email: false } },
  });
  const role = await prisma.role.findFirstOrThrow({ where: { code: 'ORG_OWNER' } });
  const org =
    (await prisma.organization.findFirst({
      where: {
        createdById: ownerId,
        preferences: { path: ['storeReview'], equals: true },
      },
    })) ??
    (await prisma.organization.create({
      data: {
        typeCode: 'CLINIC',
        displayName: CLINIC,
        legalName: CLINIC,
        countryCode: 'IN',
        billingCurrency: 'INR',
        createdById: ownerId,
        preferences: json({ demo: true, storeReview: true }),
      },
    }));
  await prisma.membership.upsert({
    where: { userId_organizationId: { userId: ownerId, organizationId: org.id } },
    update: {},
    create: {
      userId: ownerId,
      organizationId: org.id,
      roleId: role.id,
      status: 'ACTIVE',
      joinedAt: new Date(),
    },
  });
  // A name for the chat only: no sign-in and no staff role, so real cases can never be assigned to it.
  const designerId =
    (await prisma.user.findFirst({ where: { name: DESIGNER, identifiers: { none: {} } } }))?.id ??
    (await prisma.user.create({ data: { name: DESIGNER, countryCode: 'IN' } })).id;

  // ── start clean (this clinic only) ──
  const orgId = org.id;
  const old = (
    await prisma.case.findMany({ where: { organizationId: orgId }, select: { id: true } })
  ).map((c) => c.id);
  const inCases = { in: old };
  await prisma.$transaction(async (tx) => {
    await tx.revision.deleteMany({ where: { caseId: inCases } });
    await tx.approval.deleteMany({ where: { caseId: inCases } });
    await tx.qcReview.deleteMany({ where: { caseId: inCases } });
    await tx.designerEarning.deleteMany({ where: { caseId: inCases } });
    await tx.downloadEvent.deleteMany({ where: { caseId: inCases } });
    await tx.notification.deleteMany({ where: { organizationId: orgId } });
    await tx.creditLedger.deleteMany({ where: { organizationId: orgId } });
    await tx.subscription.deleteMany({ where: { organizationId: orgId } });
    await tx.case.deleteMany({ where: { id: inCases } });
    await tx.order.deleteMany({ where: { organizationId: orgId } });
  });

  // ── plan credits (a trial: never billed) ──
  const plan = await prisma.plan.findFirstOrThrow({
    where: { code: 'CLINIC_STARTER', active: true },
  });
  const end = new Date('2027-12-31T00:00:00Z');
  const sub = await prisma.subscription.create({
    data: {
      organizationId: orgId,
      planId: plan.id,
      status: 'TRIALING',
      currentPeriodStart: new Date(),
      currentPeriodEnd: end,
      cancelAtPeriodEnd: true,
      currency: 'INR',
    },
  });
  await prisma.creditLedger.create({
    data: {
      organizationId: orgId,
      subscriptionId: sub.id,
      type: 'GRANT',
      amountCenti: 1000,
      isBonus: true,
      expiresAt: end,
      reason: 'Store review demo clinic',
    },
  });

  // ── cases ──
  const wf = await prisma.workflowDefinition.findFirstOrThrow({
    where: { code: DEFAULT_WORKFLOW.code, active: true },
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
  const crown = molarCrownStl('DentaCarve sample crown (synthetic, no patient)');
  const scans = [
    { kind: 'SCAN_PREP', slot: 'prep', buf: generateToothStl({ seed: 2 }) },
    { kind: 'SCAN_OPPOSING', slot: 'opposing', buf: generateToothStl({ seed: 3 }) },
    { kind: 'SCAN_BITE', slot: 'bite', buf: generateToothStl({ seed: 4 }) },
  ];

  let n = 0;
  for (const item of ITEMS) {
    n++;
    const reference = `DEMO-${100 + n}`;
    const type = await prisma.caseType.findUniqueOrThrow({ where: { code: item.type } });
    const tier = await prisma.turnaroundTier.findUniqueOrThrow({ where: { code: item.tier } });
    const form = await prisma.rxFormVersion.findFirst({
      where: { caseTypeId: type.id },
      orderBy: { version: 'desc' },
    });
    const price = quote(selectRuleSet(engineSets, 'INR', new Date()), {
      caseTypeCode: item.type,
      tierCode: item.tier,
      units: 1,
      currency: 'INR',
    });
    const trail = TRAIL[item.status];
    const has = (s: string) => trail.includes(s);
    const createdAt = new Date(Date.now() - item.ageHours * HOUR);
    const released = item.status === 'FILES_RELEASED';
    const last = released
      ? new Date(createdAt.getTime() + 9 * HOUR)
      : new Date(Date.now() - 20 * MIN);
    const step = (last.getTime() - createdAt.getTime()) / Math.max(1, trail.length - 1);
    const at = (s: string) =>
      has(s) ? new Date(createdAt.getTime() + trail.indexOf(s) * step) : null;
    const submittedAt = at('SUBMITTED');
    const order = await prisma.order.create({
      data: { organizationId: orgId, channel: 'MOBILE', createdById: ownerId, createdAt },
    });
    const c = await prisma.case.create({
      data: {
        reference,
        orderId: order.id,
        organizationId: orgId,
        prescriberUserId: ownerId,
        patientReference: `SAMPLE-${n}`,
        intakeNote: item.note ?? null,
        caseTypeId: type.id,
        rxFormVersionId: form?.id ?? null,
        rx: json({
          shade: item.shade,
          material: 'ZIRCONIA',
          manufacturingMethod: 'MILL',
          ...(item.note ? { notes: item.note } : {}),
        }),
        tierId: tier.id,
        status: item.status,
        workflowDefinitionId: wf.id,
        intakeChannel: 'MOBILE',
        priceSnapshot: json(price),
        amountMinor: released ? 0 : price.totalMinor,
        currency: 'INR',
        creditsCenti: type.creditWeightCenti,
        submittedAt,
        slaDueAt: submittedAt
          ? new Date(
              Math.max(
                submittedAt.getTime() + tier.durationMinutes * MIN,
                released ? 0 : Date.now() + 5 * HOUR,
              ),
            )
          : null,
        slaPausedAt: item.status === 'ON_HOLD' ? last : null,
        slaStoppedAt: at('PREVIEW_READY'),
        assignedDesignerId: has('ASSIGNED') ? designerId : null,
        approvedAt: at('APPROVED'),
        paidAt: at('PAID'),
        releasedAt: at('FILES_RELEASED'),
        createdById: ownerId,
        createdAt,
        teeth: { create: item.teeth.map((fdi) => ({ fdi, role: 'PREP' })) },
      },
    });
    const addFile = async (
      key: string,
      buf: Buffer,
      data: Omit<
        Prisma.CaseFileUncheckedCreateInput,
        'caseId' | 'storageKey' | 'sizeBytes' | 'sha256'
      >,
    ) => {
      const storageKey = `org/${orgId}/case/${c.id}/${key}`;
      await put(storageKey, buf);
      await prisma.caseFile.create({
        data: {
          contentType: 'model/stl',
          uploadStatus: 'UPLOADED',
          virusStatus: 'SKIPPED',
          processingStatus: 'READY',
          ...data,
          caseId: c.id,
          storageKey,
          sizeBytes: BigInt(buf.length),
          sha256: sha(buf),
        },
      });
      return storageKey;
    };
    for (const f of scans) {
      if (item.status === 'ON_HOLD' && f.slot === 'bite') continue;
      await addFile(`originals/${f.slot}.stl`, f.buf, {
        kind: f.kind,
        slot: f.slot,
        originalName: `${f.slot}.stl`,
        displayName: `${reference}_${f.slot}_1.stl`,
        uploadedById: ownerId,
      });
    }
    for (const [i, s] of trail.entries()) {
      const system = ['VALIDATING', 'PREVIEW_READY', 'PAID', 'FILES_RELEASED'].includes(s);
      await prisma.caseStatusEvent.create({
        data: {
          caseId: c.id,
          fromStatus: trail[i - 1] ?? null,
          toStatus: s,
          actorId: system ? null : ownerId,
          actorType: system ? 'SYSTEM' : 'USER',
          reasonCode: s === 'ON_HOLD' ? 'MISSING_SCAN' : null,
          createdAt: at(s)!,
        },
      });
    }
    if (has('PREVIEW_READY')) {
      const v = await prisma.designVersion.create({
        data: {
          caseId: c.id,
          number: 1,
          designerId,
          status: released ? 'APPROVED' : 'PREVIEW_READY',
          submittedAt: at('IN_QC'),
          createdAt: at('IN_QC')!,
          notes: 'Contacts and margins checked.',
        },
      });
      await addFile('outputs/crown.stl', crown, {
        designVersionId: v.id,
        kind: 'OUTPUT_RESTORATION',
        displayName: `${reference}_crown.stl`,
        isOriginal: false,
        uploadedById: designerId,
      });
      const mesh = await addFile(
        'previews/preview.stl',
        makePreviewStl(crown, `${reference} v1`, 0),
        {
          designVersionId: v.id,
          kind: 'PREVIEW_MESH',
          displayName: `${reference}_preview_v1.stl`,
          deidentified: true,
          isOriginal: false,
        },
      );
      await prisma.preview.create({
        data: {
          designVersionId: v.id,
          assetKeys: json({ mesh }),
          protection: json({ watermark: true, perturbationMm: 0, format: 'stl' }),
          watermarkKey: mesh,
        },
      });
      await prisma.notification.create({
        data: {
          userId: ownerId,
          organizationId: orgId,
          caseId: c.id,
          eventCode: released ? 'FILES_RELEASED' : 'PREVIEW_READY',
          title: released ? 'Files ready to download' : 'Draft 1 ready to review',
          body: released
            ? `Case ${reference}: your print-ready files are here.`
            : `Case ${reference}: Draft 1 of your design is ready. View it in 3D, then approve or ask for changes.`,
          createdAt: last,
          readAt: released ? last : null,
        },
      });
      if (released) {
        await prisma.case.update({ where: { id: c.id }, data: { approvedVersionId: v.id } });
        await prisma.approval.create({
          data: {
            caseId: c.id,
            designVersionId: v.id,
            approverId: ownerId,
            createdAt: at('APPROVED')!,
          },
        });
        await prisma.creditLedger.create({
          data: {
            organizationId: orgId,
            subscriptionId: sub.id,
            caseId: c.id,
            type: 'DEBIT',
            amountCenti: -type.creditWeightCenti,
            idempotencyKey: `case:${c.id}:debit`,
          },
        });
      }
    }
    if (item.status === 'IN_DESIGN' || item.status === 'ON_HOLD')
      await prisma.notification.create({
        data: {
          userId: ownerId,
          organizationId: orgId,
          caseId: c.id,
          eventCode: item.status === 'IN_DESIGN' ? 'CASE_IN_DESIGN' : 'CASE_ON_HOLD',
          title: item.status === 'IN_DESIGN' ? 'Design started' : 'Bite scan needed',
          body:
            item.status === 'IN_DESIGN'
              ? `Case ${reference} is now being designed.`
              : `Case ${reference}: please add the bite scan so we can start.`,
          createdAt: new Date(Date.now() - 65 * MIN),
        },
      });
    for (const m of item.chat ?? [])
      await prisma.comment.create({
        data: {
          caseId: c.id,
          authorId: m.from === 'doctor' ? ownerId : designerId,
          body: m.body,
          createdAt: new Date(Date.now() - m.minutesAgo * MIN),
        },
      });
    console.info(`${reference} ${item.type} ${item.status}`);
  }
  console.info(`Clinic ready: ${CLINIC} (${EMAIL}), ${n} cases`);
  await prisma.$disconnect();
}

if (require.main === module)
  void main().catch((e: unknown) => {
    console.error(e);
    process.exit(1);
  });
