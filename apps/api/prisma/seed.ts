/**
 * Seed: idempotent (upserts), safe to re-run. Seeds configuration DATA from
 * @dd/shared seed definitions — case types, tiers, USD price book (business
 * case price card), plans, credit weights, default workflow, roles &
 * permissions, module registry, settings (OTP channels per country),
 * reference lists, and the first super admin.
 *
 * Run: pnpm --filter @dd/api db:seed
 *
 * SEED_SYNC=true (what the release pipeline runs on staging and production):
 * only ADD rows that do not exist yet. Plans, prices, tiers, case types, lists
 * and role permissions an admin has changed are left exactly as they are, and
 * neither the admin user nor demo data is touched.
 */
import { Prisma, PrismaClient } from '@prisma/client';
import {
  ALERT_RULE_SEEDS,
  CASE_TYPE_SEEDS,
  DEFAULT_WORKFLOW,
  MODULE_SEEDS,
  normalizeEmail,
  MEMBERSHIP_PLAN_SEEDS,
  PLAN_SEEDS,
  REFERENCE_LIST_SEEDS,
  ROLE_SEEDS,
  SETTING_SEEDS,
  TIER_SEEDS,
  defaultRxForm,
  INR_PER_USD_PLACEHOLDER,
  defaultQcChecklist,
  INR_PRICE_BOOK_CODE,
  INR_PRICE_CARD,
  USD_PRICE_BOOK_CODE,
  USD_PRICE_CARD,
  WorkflowDefinitionSchema,
  CASE_TYPE_TRANSLATIONS,
  PLAN_TRANSLATIONS,
  REFERENCE_LIST_TRANSLATIONS,
  TIER_TRANSLATIONS,
  rxFormTranslations,
} from '@dd/shared';
import { resetDemo, seedDemo } from './seed-demo';

const prisma = new PrismaClient();
const json = (v: unknown) => v as Prisma.InputJsonValue;
const SYNC = process.env.SEED_SYNC === 'true';
/** Upsert `update` payload: nothing in sync mode, so admin edits survive. */
const refresh = <T extends object>(data: T): T | Record<string, never> => (SYNC ? {} : data);
/** Permissions created by this run: the only ones sync mode grants to roles that already exist. */
const newPermissions = new Set<string>();

async function seedModulesAndPermissions(): Promise<void> {
  for (const m of MODULE_SEEDS) {
    await prisma.module.upsert({
      where: { code: m.code },
      // Never flip an admin's on/off choice on re-seed: only create.
      update: {
        name: m.name,
        core: m.core,
        phase: m.phase,
        dependsOn: m.dependsOn,
        manifest: json({ permissions: m.permissions }),
      },
      create: {
        code: m.code,
        name: m.name,
        enabled: m.enabled,
        core: m.core,
        phase: m.phase,
        dependsOn: m.dependsOn,
        manifest: json({ permissions: m.permissions }),
      },
    });
    for (const p of m.permissions) {
      if (!(await prisma.permission.findUnique({ where: { code: p.code }, select: { id: true } })))
        newPermissions.add(p.code);
      await prisma.permission.upsert({
        where: { code: p.code },
        update: { description: p.description, moduleCode: m.code },
        create: { code: p.code, description: p.description, moduleCode: m.code },
      });
    }
  }
}

async function seedRoles(): Promise<Map<string, string>> {
  const allPerms = await prisma.permission.findMany({ select: { id: true, code: true } });
  const byCode = new Map(allPerms.map((p) => [p.code, p.id]));
  const roleIds = new Map<string, string>();
  for (const r of ROLE_SEEDS) {
    const existed = Boolean(
      await prisma.role.findUnique({ where: { code: r.code }, select: { id: true } }),
    );
    const role = await prisma.role.upsert({
      where: { code: r.code },
      update: refresh({
        name: r.name,
        description: r.description,
        scope: r.scope,
        isSystem: true,
        limits: r.limits ? json(r.limits) : undefined,
      }),
      create: {
        code: r.code,
        name: r.name,
        description: r.description,
        scope: r.scope,
        isSystem: true,
        limits: r.limits ? json(r.limits) : undefined,
      },
    });
    roleIds.set(r.code, role.id);
    const codes = r.permissions === '*' ? [...byCode.keys()] : r.permissions;
    const missing = codes.filter((c) => !byCode.has(c));
    if (missing.length)
      throw new Error(`Role ${r.code} references unknown permissions: ${missing.join(', ')}`);
    // Sync mode must not hand back a permission an admin took away from this role.
    const grant = SYNC && existed ? codes.filter((c) => newPermissions.has(c)) : codes;
    await prisma.rolePermission.createMany({
      data: grant.map((c) => ({ roleId: role.id, permissionId: byCode.get(c)! })),
      skipDuplicates: true,
    });
  }
  return roleIds;
}

async function seedReferenceLists(): Promise<void> {
  const tr = (k: string) => json(REFERENCE_LIST_TRANSLATIONS[k] ?? {});
  for (const [listCode, items] of Object.entries(REFERENCE_LIST_SEEDS)) {
    let i = 0;
    for (const item of items) {
      i += 10;
      await prisma.referenceListItem.upsert({
        where: { listCode_code: { listCode, code: item.code } },
        update: refresh({ label: item.label, translations: tr(`${listCode}.${item.code}`) }),
        create: {
          listCode,
          code: item.code,
          label: item.label,
          sortOrder: i,
          translations: tr(`${listCode}.${item.code}`),
        },
      });
    }
  }
}

async function seedCatalogue(): Promise<void> {
  for (const t of TIER_SEEDS) {
    const data = {
      name: t.name,
      durationMinutes: t.durationMinutes,
      minDurationMinutes: t.minDurationMinutes ?? null,
      calendar: t.calendar,
      timeZone: t.timeZone,
      capacityLimit: t.capacityLimit,
      whenFull: t.whenFull,
      priceMultiplierBps: t.priceMultiplierBps,
      sortOrder: t.sortOrder,
      translations: json(TIER_TRANSLATIONS[t.code] ?? {}),
    };
    await prisma.turnaroundTier.upsert({
      where: { code: t.code },
      update: refresh(data),
      create: { code: t.code, ...data },
    });
  }
  for (const c of CASE_TYPE_SEEDS) {
    const data = {
      name: c.name,
      category: c.category,
      basis: c.basis,
      creditWeightCenti: c.creditWeightCenti,
      eligibleTierCodes: c.eligibleTierCodes,
      inputs: json(c.inputs),
      minUnits: c.minUnits,
      maxUnits: c.maxUnits,
      requiresConsecutiveTeeth: c.requiresConsecutiveTeeth,
      skill: c.skill,
      aiExpectation: c.aiExpectation,
      regulatoryNotes: c.regulatoryNotes ?? null,
      icon: c.icon,
      sortOrder: c.sortOrder,
      translations: json(CASE_TYPE_TRANSLATIONS[c.code] ?? {}),
    };
    const row = await prisma.caseType.upsert({
      where: { code: c.code },
      update: refresh(data),
      create: { code: c.code, ...data, qcChecklist: json(defaultQcChecklist(c.category)) },
    });
    if (row.qcChecklist === null)
      await prisma.caseType.update({
        where: { id: row.id },
        data: { qcChecklist: json(defaultQcChecklist(c.category)) },
      });
  }
}

async function seedPriceBook(
  code: string,
  currency: string,
  card: Record<string, Record<'STANDARD' | 'EXPRESS' | 'RUSH', number | null>>,
  notes: string,
): Promise<void> {
  const existing = await prisma.pricingRuleSet.findUnique({
    where: { code_version: { code, version: 1 } },
  });
  if (existing) return; // published price books are immutable; changes create a new version
  const basisByCode = new Map(CASE_TYPE_SEEDS.map((c) => [c.code, c.basis]));
  const rules: Prisma.PricingRuleCreateWithoutRuleSetInput[] = [];
  for (const [caseTypeCode, row] of Object.entries(card)) {
    for (const tierCode of ['STANDARD', 'EXPRESS', 'RUSH'] as const) {
      const amount = row[tierCode];
      if (amount === null) continue;
      rules.push({
        kind: 'BASE',
        caseTypeCode,
        tierCode,
        basis: basisByCode.get(caseTypeCode) ?? 'PER_UNIT',
        unitAmountMinor: amount,
        label: `${caseTypeCode} ${tierCode}`,
      });
    }
  }
  // Sample promotion modifier, inactive until the founder switches it on (C-13).
  rules.push({
    kind: 'MODIFIER',
    code: 'FIRST_CASE_FREE',
    label: 'First case free',
    adjustmentBps: -10000,
    fixedPer: 'CASE',
    priority: 100,
    stackGroup: 'promotion',
    active: false,
  });
  await prisma.pricingRuleSet.create({
    data: {
      code,
      version: 1,
      currency,
      status: 'PUBLISHED',
      effectiveFrom: new Date('2026-01-01T00:00:00Z'),
      publishedAt: new Date(),
      notes,
      rules: { create: rules },
    },
  });
}

async function seedPricing(): Promise<void> {
  await seedPriceBook(
    USD_PRICE_BOOK_CODE,
    'USD',
    USD_PRICE_CARD,
    'Sample price card from reports/Dental design business case.md (1x / 1.45x / 2x). Founder to confirm.',
  );
  await seedPriceBook(
    INR_PRICE_BOOK_CODE,
    'INR',
    INR_PRICE_CARD,
    `PLACEHOLDER: USD card x ${INR_PER_USD_PLACEHOLDER}, rounded to Rs 10. Founder to set real INR prices.`,
  );
}

/** Published Rx form v1 per case type (FR-048) — fields are data, editable later. */
async function seedRxForms(): Promise<void> {
  for (const c of CASE_TYPE_SEEDS) {
    const ct = await prisma.caseType.findUniqueOrThrow({ where: { code: c.code } });
    const form = defaultRxForm(c.code, c.category);
    const translations = json(rxFormTranslations(form.fields.map((f) => f.key)));
    const v1 = await prisma.rxFormVersion.upsert({
      where: { caseTypeId_version: { caseTypeId: ct.id, version: 1 } },
      update: {},
      create: {
        caseTypeId: ct.id,
        version: 1,
        schema: json(form),
        publishedAt: new Date(),
        translations,
      },
    });
    // Rows saved before translations existed (v1 and admin-published versions):
    // fill them once from their own field keys, never overwrite admin edits.
    const untranslated = await prisma.rxFormVersion.findMany({
      where: { caseTypeId: ct.id, translations: { equals: Prisma.DbNull } },
      select: { id: true, schema: true },
    });
    for (const v of untranslated) {
      const fields = (v.schema as { fields?: { key?: unknown }[] } | null)?.fields ?? [];
      const keys = fields.map((f) => f.key).filter((k): k is string => typeof k === 'string');
      await prisma.rxFormVersion.update({
        where: { id: v.id },
        data: { translations: v.id === v1.id ? translations : json(rxFormTranslations(keys)) },
      });
    }
  }
}

async function seedPlans(): Promise<void> {
  const eligible = CASE_TYPE_SEEDS.map((c) => c.code);
  for (const p of PLAN_SEEDS) {
    const data = {
      name: p.name,
      currency: p.currency,
      priceMinor: p.priceMinor,
      period: p.period,
      includedCreditsCenti: p.includedCreditsCenti,
      overageUnitMinor: p.overageUnitMinor,
      rolloverPeriods: p.rolloverPeriods,
      defaultTierCode: p.defaultTierCode,
      includedRushUpgrades: p.includedRushUpgrades,
      eligibleCaseTypeCodes: eligible,
      // INR price list next to the USD primary (placeholder FX, rounded to Rs 100).
      prices: json({
        [p.currency]: p.priceMinor,
        INR: Math.round((p.priceMinor * INR_PER_USD_PLACEHOLDER) / 10_000) * 10_000,
      }),
      perCaseDiscountBps: 1000,
      perks: p.perks,
      visibility: p.visibility,
      sortOrder: p.sortOrder,
      translations: json(PLAN_TRANSLATIONS[p.code] ?? {}),
    };
    await prisma.plan.upsert({
      where: { code_version: { code: p.code, version: 1 } },
      update: refresh(data),
      create: { code: p.code, version: 1, ...data },
    });
  }
  // Discount memberships (no credits, % off every case). Create-only so the
  // admin's edits in Admin -> Plans survive a re-seed.
  for (const m of MEMBERSHIP_PLAN_SEEDS) {
    const [currency, priceMinor] = Object.entries(m.prices)[0]!;
    const translations = json(PLAN_TRANSLATIONS[m.code] ?? {});
    const row = await prisma.plan.upsert({
      where: { code_version: { code: m.code, version: 1 } },
      update: {},
      create: {
        code: m.code,
        version: 1,
        name: m.name,
        currency,
        priceMinor,
        prices: json(m.prices),
        period: m.period,
        includedCreditsCenti: 0,
        overageUnitMinor: null,
        rolloverPeriods: 0,
        perCaseDiscountBps: m.perCaseDiscountBps,
        eligibleCaseTypeCodes: eligible,
        perks: m.perks,
        visibility: 'PUBLIC',
        sortOrder: m.sortOrder,
        translations,
      },
    });
    // Fill translations once on rows seeded before they existed (admin edits survive).
    if (row.translations === null)
      await prisma.plan.update({ where: { id: row.id }, data: { translations } });
  }
}

async function seedWorkflow(): Promise<void> {
  const wf = WorkflowDefinitionSchema.parse(DEFAULT_WORKFLOW);
  const known = await prisma.workflowDefinition.findUnique({
    where: { code_version: { code: wf.code, version: wf.version } },
    select: { id: true },
  });
  if (SYNC && known) return; // an admin may have switched to another version
  await prisma.workflowDefinition.upsert({
    where: { code_version: { code: wf.code, version: wf.version } },
    update: {},
    create: {
      code: wf.code,
      version: wf.version,
      name: wf.name,
      definition: json(wf),
      active: true,
      publishedAt: new Date(),
    },
  });
  // New cases bind to the latest version; older versions stay for existing cases.
  await prisma.workflowDefinition.updateMany({
    where: { code: wf.code, version: { lt: wf.version }, active: true },
    data: { active: false },
  });
}

async function seedSettings(): Promise<void> {
  for (const s of SETTING_SEEDS) {
    await prisma.setting.upsert({
      where: { key_scopeType_scopeId: { key: s.key, scopeType: s.scopeType, scopeId: s.scopeId } },
      update: {},
      create: { key: s.key, scopeType: s.scopeType, scopeId: s.scopeId, value: json(s.value) },
    });
  }
}

async function seedAlertRules(): Promise<void> {
  for (const r of ALERT_RULE_SEEDS) {
    await prisma.alertRule.upsert({
      where: { code: r.code },
      update: {},
      create: { ...r, params: json(r.params ?? {}) },
    });
  }
}

async function seedAdmin(roleIds: Map<string, string>): Promise<void> {
  const email = normalizeEmail(process.env.SEED_ADMIN_EMAIL ?? 'admin@dentaforge.local');
  let org = await prisma.organization.findFirst({ where: { isInternal: true } });
  if (!org) {
    org = await prisma.organization.create({
      data: {
        typeCode: 'INTERNAL',
        displayName: 'DentaCarve Platform',
        legalName: 'DentaCarve (working name)',
        countryCode: 'IN',
        billingCurrency: 'INR',
        isInternal: true,
      },
    });
  } else if (org.displayName.startsWith('DentaForge')) {
    // Renamed to DentaCarve: fix databases seeded under the old name.
    org = await prisma.organization.update({
      where: { id: org.id },
      data: { displayName: 'DentaCarve Platform', legalName: 'DentaCarve (working name)' },
    });
  }
  const ident = await prisma.userIdentifier.findFirst({
    where: { type: 'EMAIL', value: email, verifiedAt: { not: null } },
  });
  let userId = ident?.userId;
  if (!userId) {
    const user = await prisma.user.create({
      data: {
        name: 'Platform Admin',
        countryCode: 'IN',
        timeZone: 'Asia/Kolkata',
        identifiers: {
          create: { type: 'EMAIL', value: email, verifiedAt: new Date(), isPrimary: true },
        },
      },
    });
    userId = user.id;
  }
  await prisma.membership.upsert({
    where: { userId_organizationId: { userId, organizationId: org.id } },
    update: {},
    create: {
      userId,
      organizationId: org.id,
      roleId: roleIds.get('SUPER_ADMIN')!,
      status: 'ACTIVE',
      joinedAt: new Date(),
    },
  });
  await prisma.auditLog.create({
    data: {
      actorType: 'SYSTEM',
      action: 'seed.run',
      entityType: 'System',
      after: json({ adminEmail: email.replace(/^(.).*@/, '$1•••@') }),
    },
  });
}

async function main(): Promise<void> {
  await seedModulesAndPermissions();
  const roleIds = await seedRoles();
  await seedReferenceLists();
  await seedCatalogue();
  await seedPricing();
  await seedPlans();
  await seedWorkflow();
  await seedSettings();
  await seedRxForms();
  await seedAlertRules();
  if (!SYNC) await seedAdmin(roleIds);
  const skipDemo =
    SYNC || process.env.NODE_ENV === 'production' || process.env.SEED_DEMO === 'false';
  // SEED_DEMO_RESET=true: delete the demo clinics' cases/orders/payments/invoices/inbox, then re-seed them.
  const reset =
    !skipDemo && process.env.SEED_DEMO_RESET === 'true' ? await resetDemo(prisma) : undefined;
  const demo = skipDemo
    ? { skipped: true }
    : { ...(reset ? { reset } : {}), ...(await seedDemo(prisma, roleIds)) };
  const counts = {
    caseTypes: await prisma.caseType.count(),
    tiers: await prisma.turnaroundTier.count(),
    priceRules: await prisma.pricingRule.count(),
    plans: await prisma.plan.count(),
    roles: await prisma.role.count(),
    permissions: await prisma.permission.count(),
    modules: await prisma.module.count(),
    settings: await prisma.setting.count(),
    workflows: await prisma.workflowDefinition.count(),
  };
  console.info('Seed complete', counts, demo);
}

main()
  .catch((e: unknown) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
