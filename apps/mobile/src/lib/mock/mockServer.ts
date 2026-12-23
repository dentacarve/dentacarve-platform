/**
 * In-memory DentaCarve backend for mock mode. Plugged into @dd/api-client as
 * its `fetch`, so the app exercises the real client (headers, refresh, error
 * envelope) with no network. State persists in MMKV so a demo survives reloads.
 *
 * Demo niceties: a new order auto-advances Submitted → In design → Preview
 * ready (with an alert) within about a minute; a change request comes back as
 * a new version; a test payment releases files.
 */
import type {
  CaseDetail,
  CreateCaseRequest,
  CreateOrganizationRequest,
  Me,
  NotificationDto,
  Organization,
  QuoteRequest,
} from '@dd/shared';
import {
  caseTypes,
  DEMO_OTP,
  initialCases,
  initialMe,
  initialNotifications,
  initialOrg,
  detailDefaults,
  dv,
  ev,
  note,
  type MockCase,
  statusCategory,
  statusLabel,
  tiers,
  unitPrice,
} from './mockData';
import { maskPhone } from '@dd/shared';
import { mmkv } from '../storage';
import {
  grantTopUp,
  mockRoute,
  mockTopUpOptions,
  applyPlan,
  balanceOf,
  type BillingDb,
  consumeCredits,
  createPayment,
  demoPdf,
  freshBilling,
  issueInvoice,
  type MockPayment,
  mockPlans,
  paymentDto,
} from './mockBilling';
import { freshScanners, scannerRoute, type ScannerDb } from './mockScanners';
import { mockDraftHistory } from '../../screens/cases/draftHistoryLogic';

interface Db {
  me: Me | null;
  orgs: Organization[];
  cases: MockCase[];
  notifications: NotificationDto[];
  challenges: Record<string, { type: 'PHONE' | 'EMAIL'; identifier: string }>;
  seenLogin: boolean;
  seq: number;
  billing?: BillingDb;
  /** Phase 4 notification preferences (demo). */
  notifPrefs?: { push: boolean; email: boolean; whatsapp: boolean };
  /** Phase 4 connected scanners + scan pre-check (demo). */
  scanners?: ScannerDb;
}

const KEY = 'mock.db.v1';
let db: Db | null = null;

function fresh(): Db {
  return {
    me: null,
    orgs: [initialOrg()],
    cases: initialCases(),
    notifications: initialNotifications(),
    challenges: {},
    seenLogin: false,
    seq: 24820,
    billing: freshBilling(),
  };
}

function load(): Db {
  if (db) return db;
  try {
    const raw = mmkv.getString(KEY);
    db = raw ? (JSON.parse(raw) as Db) : fresh();
  } catch {
    db = fresh();
  }
  return db;
}

function save() {
  if (db) mmkv.set(KEY, JSON.stringify(db));
}

export function resetMockDb() {
  db = fresh();
  save();
}

const now = () => new Date().toISOString();
const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const err = (status: number, code: string, message: string) =>
  json(status, { error: { code, message, requestId: `mock-${Date.now()}` } });

function tokens(isNewUser?: boolean) {
  const t = Date.now();
  return {
    accessToken: `mock-access-${t}`,
    accessTokenExpiresAt: new Date(t + 15 * 60_000).toISOString(),
    refreshToken: `mock-refresh-${t}-xxxxxxxx`,
    refreshTokenExpiresAt: new Date(t + 30 * 24 * 3600_000).toISOString(),
    sessionId: `ses_${t}`,
    ...(isNewUser === undefined ? {} : { isNewUser }),
  };
}

function notify(d: Db, eventCode: string, title: string, body: string, caseId: string | null) {
  d.notifications.unshift({
    id: `ntf_${Date.now()}_${Math.round(Math.random() * 1e4)}`,
    eventCode,
    title,
    body,
    caseId,
    organizationId: d.orgs[0]?.id ?? null,
    data: {},
    readAt: null,
    createdAt: now(),
  });
}

function setStatus(c: MockCase, to: string, reasonCode: string | null = null) {
  c.timeline.push(ev(c.status, to, now(), reasonCode));
  c.status = to;
  c.statusLabel = statusLabel(to);
  c.statusCategory = statusCategory(to);
  c.filesReleased = to === 'FILES_RELEASED' || to === 'COMPLETED';
  c.updatedAt = now();
}

function typeName(code: string) {
  return caseTypes.find((t) => t.code === code)?.name.split(' (')[0] ?? code;
}

function billing(d: Db): BillingDb {
  if (!d.billing) d.billing = freshBilling(d.orgs[0]?.id);
  return d.billing;
}

/** Capture (idempotent): cases PAID → files release shortly; plan payments apply the plan; invoice issued. */
function capture(d: Db, p: MockPayment) {
  if (p.status === 'CAPTURED') return;
  p.status = 'CAPTURED';
  p.confirmedAt = now();
  const b = billing(d);
  const cases = d.cases.filter((c) => p.caseIds.includes(c.id));
  for (const c of cases) {
    setStatus(c, 'PAID');
    c.paid = true;
    c.paidAt = now();
    c.nextStepAt = Date.now() + 2_500;
    c.allowedActions = [];
  }
  if (p.purpose === 'SUBSCRIPTION' && p.planCode) applyPlan(b, p.planCode);
  if (p.purpose === 'CREDITS_TOPUP') grantTopUp(b, p);
  issueInvoice(
    b,
    p,
    cases.length
      ? cases.map((c) => ({
          description: `${typeName(c.caseTypeCode)} (${c.reference})`,
          caseId: c.id,
          amountMinor: c.amountMinor ?? 0,
        }))
      : [
          {
            description: p.topUp
              ? `Credit top-up: ${p.topUp.name}`
              : `Plan ${p.planCode ?? ''}`.trim(),
            caseId: null,
            amountMinor: p.amountMinor,
          },
        ],
  );
  const what = cases.map((c) => c.reference).join(', ') || (p.topUp ? p.topUp.name : 'your plan');
  notify(
    d,
    'payment.received',
    'Payment received',
    `Payment for ${what} confirmed.`,
    cases[0]?.id ?? null,
  );
}

/** Time-based progression so a fresh order turns into a reviewable preview. */
function advance(d: Db) {
  const t = Date.now();
  let changed = false;
  for (const c of d.cases) {
    if (!c.nextStepAt || c.nextStepAt > t) continue;
    changed = true;
    if (c.status === 'SUBMITTED') {
      setStatus(c, 'IN_DESIGN');
      c.nextStepAt = t + 25_000;
    } else if (c.status === 'IN_DESIGN' || c.status === 'REVISION_REQUESTED') {
      const n = c.designVersions.length + 1;
      c.designVersions.push(dv(`dv_${c.id}_${n}`, n, now()));
      setStatus(c, 'PREVIEW_READY');
      c.allowedActions = ['approve', 'request_changes'];
      c.designerNotes.push(
        note(
          'Ravi (designer)',
          n === 1
            ? 'Design v1 ready. Margins traced from your prep scan, contacts set to light.'
            : `Version ${n} addresses your comments.`,
          now(),
          {
            designVersionId: `dv_${c.id}_${n}`,
          },
        ),
      );
      notify(
        d,
        'case.preview_ready',
        'Preview ready',
        `${c.reference} ${typeName(c.caseTypeCode).toLowerCase()}, version ${n} is ready to review and approve.`,
        c.id,
      );
      delete c.nextStepAt;
    } else if (c.status === 'PAID') {
      setStatus(c, 'FILES_RELEASED');
      c.files.push({
        id: `fil_out_${c.id}`,
        kind: 'OUTPUT_RESTORATION',
        slot: null,
        displayName: `${c.reference}_${c.caseTypeCode.toLowerCase()}.stl`,
        sizeBytes: 3_900_000,
        contentType: 'model/stl',
        uploadStatus: 'COMPLETED',
        processingStatus: 'READY',
        designVersionId: c.designVersions[c.designVersions.length - 1]?.id ?? null,
        locked: false,
        sha256: null,
        createdAt: now(),
      });
      c.releasedAt = now();
      c.allowedActions = ['download'];
      notify(
        d,
        'case.files_released',
        'Files delivered',
        `${c.reference} files are ready to download.`,
        c.id,
      );
      delete c.nextStepAt;
    } else delete c.nextStepAt;
  }
  for (const p of billing(d).payments) {
    if (p.status === 'VERIFYING' && p.verifyAt && p.verifyAt <= t) {
      delete p.verifyAt;
      capture(d, p);
      changed = true;
    }
  }
  if (changed) save();
}

function quoteFor(d: Db, q: QuoteRequest) {
  const org = d.orgs.find((o) => o.id === q.organizationId) ?? d.orgs[0];
  const currency = org?.billingCurrency === 'INR' ? 'INR' : 'USD';
  const ct = caseTypes.find((c) => c.code === q.caseTypeCode);
  const units = ct?.basis === 'PER_UNIT' ? Math.max(1, q.units ?? q.teeth.length) : 1;
  const total = (tier: string) => {
    const p = unitPrice(q.caseTypeCode, tier, currency);
    return p == null ? null : p * units;
  };
  const totalMinor = total(q.tierCode) ?? 0;
  return {
    currency,
    totalMinor,
    snapshot: {
      engineVersion: 1,
      ruleSetId: 'rs_mock',
      ruleSetCode: `${currency}-DEFAULT`,
      ruleSetVersion: 1,
      currency,
      input: { ...q, units },
      basis: ct?.basis ?? 'PER_CASE',
      lines: [
        {
          kind: 'BASE',
          code: q.caseTypeCode,
          label: ct?.name ?? q.caseTypeCode,
          ruleId: 'rule_mock',
          quantity: units,
          unitAmountMinor: unitPrice(q.caseTypeCode, q.tierCode, currency) ?? 0,
          amountMinor: totalMinor,
        },
      ],
      subtotalMinor: totalMinor,
      adjustmentsMinor: 0,
      totalMinor,
      computedAt: now(),
    },
    creditsRequiredCenti: (ct?.creditWeightCenti ?? 100) * units,
    creditsAvailableCenti: billing(d).sub ? balanceOf(billing(d)) : null,
    coverage: (() => {
      const need = (ct?.creditWeightCenti ?? 100) * units;
      const b = billing(d);
      if (!b.sub)
        return {
          status: 'NO_PLAN' as const,
          coveredByCredits: false,
          debitCenti: 0,
          shortfallCenti: 0,
          payMinor: totalMinor,
          reason: null,
        };
      const ok = balanceOf(b) >= need;
      return ok
        ? {
            status: 'COVERED' as const,
            coveredByCredits: true,
            debitCenti: need,
            shortfallCenti: 0,
            payMinor: 0,
            reason: null,
          }
        : {
            status: 'PAY' as const,
            coveredByCredits: false,
            debitCenti: 0,
            shortfallCenti: need - balanceOf(b),
            payMinor: totalMinor,
            reason: 'Not enough credits left this period',
          };
    })(),
    tiers: tiers.map((t) => ({
      tierCode: t.code,
      totalMinor: total(t.code) ?? 0,
      available: total(t.code) != null,
    })),
  };
}

function caseOr404(d: Db, id: string): MockCase | Response {
  const c = d.cases.find((x) => x.id === id);
  return c ?? err(404, 'NOT_FOUND', 'Case not found');
}

function summary(c: MockCase) {
  const {
    rx,
    rxFormVersionId,
    files,
    timeline,
    designVersions,
    allowedActions,
    designerNotes,
    nextStepAt,
    paid,
    ...s
  } = c;
  void rx;
  void rxFormVersionId;
  void files;
  void timeline;
  void designVersions;
  void allowedActions;
  void designerNotes;
  void nextStepAt;
  void paid;
  return s;
}

interface Query {
  get(k: string): string | null;
}

function parseQuery(qs: string): Query {
  const map = new Map<string, string>();
  for (const pair of qs.split('&')) {
    if (!pair) continue;
    const [k = '', v = ''] = pair.split('=');
    map.set(decodeURIComponent(k), decodeURIComponent(v.replace(/\+/g, ' ')));
  }
  return { get: (k) => map.get(k) ?? null };
}

let mockDeletion: Record<string, unknown> | null = null;
let mockExport: Record<string, unknown> | null = null;
const mockConsents: Record<
  string,
  { kind: string; version: string | null; granted: boolean; at: string }
> = {};

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- request bodies are validated per route by shape, like an HTTP server would
async function route(method: string, path: string, query: Query, body: any): Promise<Response> {
  const d = load();
  advance(d);
  let m: RegExpMatchArray | null;

  // ---- health / app
  if (path === '/v1/health')
    return json(200, { status: 'ok', version: 'mock', time: now(), uptimeSeconds: 1, checks: {} });
  if (path === '/v1/app/version-check')
    return json(200, {
      status: 'ok',
      native: {
        currentBuild: 1,
        latestBuild: 1,
        latestVersionName: '',
        minSupportedBuild: 0,
        updateAvailable: false,
        forced: false,
        storeUrl: '',
        message: null,
      },
      ota: { latestSequence: 0, available: false },
    });
  if (path === '/v1/client-errors') return json(204);

  // ---- auth
  if (method === 'POST' && path === '/v1/auth/otp/send') {
    const id = `chl_${Date.now()}`;
    d.challenges[id] = { type: body.type, identifier: String(body.identifier) };
    save();
    const ident = String(body.identifier);
    return json(200, {
      challengeId: id,
      channel: body.type === 'EMAIL' ? 'EMAIL' : 'SMS',
      destination: body.type === 'EMAIL' ? ident : `•••••${ident.replace(/\D/g, '').slice(-5)}`,
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      resendAfterSeconds: 30,
      devCode: DEMO_OTP,
    });
  }
  if (method === 'POST' && path === '/v1/auth/otp/resend') {
    const ch = d.challenges[body.challengeId];
    if (!ch) return err(404, 'NOT_FOUND', 'Code expired. Start again.');
    return json(200, {
      challengeId: body.challengeId,
      channel: ch.type === 'EMAIL' ? 'EMAIL' : 'SMS',
      destination:
        ch.type === 'EMAIL' ? ch.identifier : `•••••${ch.identifier.replace(/\D/g, '').slice(-5)}`,
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      resendAfterSeconds: 30,
      devCode: DEMO_OTP,
    });
  }
  if (method === 'POST' && path === '/v1/auth/otp/verify') {
    const ch = d.challenges[body.challengeId];
    if (!ch) return err(400, 'OTP_EXPIRED', 'This code has expired. Request a new one.');
    if (body.code !== DEMO_OTP)
      return err(400, 'OTP_INVALID', `That code isn't right. In demo mode it's ${DEMO_OTP}.`);
    const isNew = !d.seenLogin;
    d.seenLogin = true;
    const value = ch.type === 'PHONE' ? ch.identifier : ch.identifier.toLowerCase();
    d.me = initialMe({ type: ch.type, value }, isNew);
    delete d.challenges[body.challengeId];
    save();
    return json(200, tokens(isNew));
  }
  if (method === 'POST' && path === '/v1/auth/refresh') return json(200, tokens());
  if (method === 'POST' && path === '/v1/auth/logout') return json(204);

  // ---- me
  if (path === '/v1/me') {
    if (!d.me) return err(401, 'UNAUTHENTICATED', 'Sign in again');
    if (method === 'PATCH') {
      d.me = { ...d.me, ...body };
      save();
    }
    return json(200, d.me);
  }
  if (path.startsWith('/v1/me/push-devices')) return json(204);
  // ---- privacy (account deletion / export / consents) — in-memory, resets with the app
  if (path === '/v1/me/deletion-request' && method === 'GET')
    return json(200, { request: mockDeletion, graceDays: 30, blockers: [] });
  if (path === '/v1/me/deletion-request' && method === 'POST') {
    const at = Date.now();
    mockDeletion = {
      id: `del_${at}`,
      status: 'REQUESTED',
      reason: body?.reason ?? null,
      requestedAt: new Date(at).toISOString(),
      scheduledFor: new Date(at + 30 * 86_400_000).toISOString(),
      cancelledAt: null,
      completedAt: null,
      error: null,
    };
    return json(201, { request: mockDeletion, graceDays: 30, blockers: [] });
  }
  if (path === '/v1/me/deletion-request/cancel' && method === 'POST') {
    if (!mockDeletion) return err(404, 'NOT_FOUND', 'No pending deletion request');
    mockDeletion = { ...mockDeletion, status: 'CANCELLED', cancelledAt: now() };
    return json(200, { request: mockDeletion, graceDays: 30, blockers: [] });
  }
  // Demo mode has no file storage, so exports stay "being prepared".
  if (path === '/v1/me/export' && method === 'POST') {
    mockExport = {
      id: `exp_${Date.now()}`,
      status: 'QUEUED',
      createdAt: now(),
      completedAt: null,
      expiresAt: null,
      sizeBytes: null,
      downloadUrl: null,
      error: null,
    };
    return json(202, mockExport);
  }
  if (path === '/v1/me/export' && method === 'GET') return json(200, { export: mockExport });
  if (path.startsWith('/v1/me/export/'))
    return mockExport ? json(200, mockExport) : err(404, 'NOT_FOUND', 'Export not found');
  if (path === '/v1/me/notification-preferences') {
    const phone = d.me?.identifiers.find((i) => i.type === 'PHONE' && i.verified)?.value ?? null;
    const prefs = (d.notifPrefs ??= { push: true, email: true, whatsapp: false });
    if (method === 'PUT') {
      if (body?.whatsapp === true && !phone)
        return err(
          422,
          'VALIDATION_FAILED',
          'Add and verify a mobile number to get WhatsApp updates',
        );
      for (const k of ['push', 'email', 'whatsapp'] as const)
        if (typeof body?.[k] === 'boolean') prefs[k] = body[k];
      save();
    }
    return json(200, {
      ...prefs,
      whatsapp: prefs.whatsapp && !!phone,
      whatsappAvailable: !!phone,
      whatsappPhone: phone ? maskPhone(phone) : null,
      whatsappBlockedReason: phone
        ? null
        : 'Add and verify a mobile number to get WhatsApp updates.',
    });
  }
  if (path === '/v1/me/consents') {
    if (method === 'POST')
      for (const c of body?.consents ?? [])
        mockConsents[c.kind] = {
          kind: c.kind,
          version: c.version ?? null,
          granted: !!c.granted,
          at: now(),
        };
    return json(200, {
      current: Object.values(mockConsents),
      required: { terms: '2026-12-01', privacy: '2026-12-01' },
      needsAcceptance: !mockConsents.TERMS || !mockConsents.PRIVACY,
    });
  }

  // ---- orgs
  if (path === '/v1/orgs' && method === 'GET') {
    const ids = new Set(d.me?.memberships.map((x) => x.organizationId));
    return json(
      200,
      d.orgs.filter((o) => ids.has(o.id)),
    );
  }
  if (path === '/v1/orgs' && method === 'POST') {
    const b = body as CreateOrganizationRequest;
    const org: Organization = {
      id: `org_${Date.now()}`,
      typeCode: b.typeCode,
      displayName: b.displayName,
      legalName: b.legalName ?? null,
      countryCode: b.countryCode,
      billingCurrency: b.billingCurrency,
      taxId: b.taxId ?? null,
      status: 'ACTIVE',
      preferences: {},
      createdAt: now(),
    };
    d.orgs.unshift(org);
    // The demo case history belongs to whichever org the user just created.
    d.cases.forEach((c) => (c.organizationId = org.id));
    if (org.billingCurrency === 'INR') {
      d.cases.forEach((c) => {
        const p = unitPrice(c.caseTypeCode, c.tierCode, 'INR');
        if (p != null) {
          c.currency = 'INR';
          c.amountMinor = p * Math.max(1, c.caseTypeCode === 'NIGHT_GUARD' ? 1 : c.teeth.length);
        }
      });
    }
    if (d.me) {
      d.me.memberships = [
        {
          organizationId: org.id,
          organizationName: org.displayName,
          roleCode: 'ORG_OWNER',
          permissions: ['cases.create', 'cases.approve', 'billing.pay'],
        },
      ];
      d.me.countryCode = org.countryCode;
      d.me.preferredCurrency = org.billingCurrency;
    }
    save();
    return json(201, org);
  }
  if ((m = path.match(/^\/v1\/orgs\/([^/]+)$/))) {
    const org = d.orgs.find((o) => o.id === decodeURIComponent(m![1]!));
    return org ? json(200, org) : err(404, 'NOT_FOUND', 'Organisation not found');
  }

  // ---- catalogue / quotes
  if (path === '/v1/case-types') return json(200, caseTypes);
  if (path === '/v1/tiers') {
    const ct = caseTypes.find((c) => c.code === query.get('caseTypeCode'));
    return json(200, ct ? tiers.filter((t) => ct.eligibleTierCodes.includes(t.code)) : tiers);
  }
  if (path === '/v1/quotes' && method === 'POST') return json(200, quoteFor(d, body));

  // ---- Phase 4: connected scanners + scan pre-check
  if (path.startsWith('/v1/integrations/') || /^\/v1\/cases\/[^/]+\/scan-quality/.test(path)) {
    const orgId = d.orgs[0]?.id ?? 'org_demo';
    const r = await scannerRoute(
      {
        db: (d.scanners ??= freshScanners()),
        orgId,
        cases: d.cases,
        createDraft: async ({ caseTypeCode, teeth, patientReference }) => {
          const res = await route('POST', '/v1/cases', parseQuery(''), {
            organizationId: orgId,
            caseTypeCode,
            tierCode: 'STANDARD',
            teeth: teeth.map((fdi) => ({ fdi, role: 'PREP' })),
            rx: { notes: 'Imported from a connected scanner' },
            ...(patientReference ? { patientReference } : {}),
          } satisfies CreateCaseRequest);
          const created = (await res.json()) as { id: string };
          return d.cases.find((c) => c.id === created.id)!;
        },
        save,
      },
      method,
      path,
      query,
      body,
    );
    if (r) return r;
  }

  // ---- cases
  if (path === '/v1/cases' && method === 'GET') {
    const status = query.get('status');
    const q = query.get('q')?.toLowerCase();
    const items = d.cases
      .filter((c) => c.status !== 'DRAFT')
      .filter((c) => !status || c.status === status)
      .filter((c) => !q || c.reference.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(summary);
    return json(200, { items, nextCursor: null, total: items.length });
  }
  if (path === '/v1/cases' && method === 'POST') {
    const b = body as CreateCaseRequest;
    d.seq += 1;
    const ref = `DF-${d.seq}`;
    const org = d.orgs.find((o) => o.id === b.organizationId) ?? d.orgs[0];
    const quote = quoteFor(d, {
      organizationId: b.organizationId,
      caseTypeCode: b.caseTypeCode,
      tierCode: b.tierCode,
      teeth: b.teeth.map((t) => t.fdi),
    });
    const c: MockCase = {
      ...detailDefaults({
        id: `case_${ref}`,
        caseTypeCode: b.caseTypeCode,
        tierCode: b.tierCode,
        status: 'DRAFT',
      }),
      id: `case_${ref}`,
      reference: ref,
      organizationId: org?.id ?? 'org_demo',
      caseTypeCode: b.caseTypeCode,
      tierCode: b.tierCode,
      status: 'DRAFT',
      statusLabel: statusLabel('DRAFT'),
      teeth: b.teeth.map((t) => t.fdi),
      slaDueAt: null,
      amountMinor: quote.totalMinor,
      currency: quote.currency,
      patientReference: b.patientReference ?? null,
      createdAt: now(),
      updatedAt: now(),
      rx: b.rx ?? {},
      rxFormVersionId: null,
      files: [],
      timeline: [],
      designVersions: [],
      allowedActions: ['submit', 'upload', 'edit', 'cancel'],
      designerNotes: [],
      coveredByCredits: null,
    };
    d.cases.unshift(c);
    save();
    return json(201, c);
  }
  // Upload-first intake: a draft with no case type yet (set later with PATCH).
  if (path === '/v1/cases/intake' && method === 'POST') {
    const b = (body ?? {}) as { organizationId?: string; intakeNote?: string };
    d.seq += 1;
    const ref = `DF-${d.seq}`;
    const org = d.orgs.find((o) => o.id === b.organizationId) ?? d.orgs[0];
    const c: MockCase = {
      ...detailDefaults({
        id: `case_${ref}`,
        caseTypeCode: 'UNSPECIFIED',
        tierCode: 'STANDARD',
        status: 'DRAFT',
      }),
      id: `case_${ref}`,
      reference: ref,
      organizationId: org?.id ?? 'org_demo',
      caseTypeCode: 'UNSPECIFIED',
      caseTypeName: 'Not chosen yet',
      tierCode: 'STANDARD',
      status: 'DRAFT',
      statusLabel: statusLabel('DRAFT'),
      teeth: [],
      slaDueAt: null,
      amountMinor: null,
      currency: null,
      patientReference: null,
      intakeNote: b.intakeNote?.trim() || null,
      createdAt: now(),
      updatedAt: now(),
      rx: {},
      rxFormVersionId: null,
      files: [],
      timeline: [],
      designVersions: [],
      allowedActions: ['upload', 'edit', 'cancel'],
      designerNotes: [],
      coveredByCredits: null,
    };
    d.cases.unshift(c);
    save();
    return json(201, c);
  }
  // Review loop: Draft 1…N timeline + the HTML 3D file per draft.
  if ((m = path.match(/^\/v1\/cases\/([^/]+)\/drafts$/))) {
    const found = caseOr404(d, decodeURIComponent(m[1]!));
    if (found instanceof Response) return found;
    return json(200, mockDraftHistory(found));
  }
  if ((m = path.match(/^\/v1\/cases\/([^/]+)\/design-versions\/([^/]+)\/html$/))) {
    const found = caseOr404(d, decodeURIComponent(m[1]!));
    if (found instanceof Response) return found;
    const v = found.designVersions.find((x) => x.id === decodeURIComponent(m![2]!));
    if (!v) return err(404, 'NOT_FOUND', 'Design version not found');
    return json(200, {
      fileId: `html_${v.id}`,
      url: `https://mock.invalid/${found.reference}_draft${v.number}.html`,
      expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
      fileName: `${found.reference}_draft${v.number}.html`,
      source: 'GENERATED',
    });
  }
  if ((m = path.match(/^\/v1\/cases\/([^/]+)\/design-versions\/([^/]+)$/))) {
    const found = caseOr404(d, decodeURIComponent(m[1]!));
    if (found instanceof Response) return found;
    const v = found.designVersions.find((x) => x.id === decodeURIComponent(m![2]!));
    if (!v) return err(404, 'NOT_FOUND', 'Design version not found');
    return json(200, {
      id: v.id,
      caseId: found.id,
      number: v.number,
      status: v.status,
      notes: null,
      submittedAt: v.submittedAt,
      preview: null, // the viewer shows its built-in sample crown in demo mode
      outputs: [],
      comments: found.designerNotes.map((n, i) => ({
        id: `cmt_${v.id}_${i}`,
        body: n.body,
        anchor: null,
        designVersionId: v.id,
        revisionId: null,
        authorName: n.authorName,
        fromCustomer: n.fromCustomer,
        createdAt: n.createdAt,
      })),
      canApprove: found.status === 'PREVIEW_READY',
      canRequestChanges: found.status === 'PREVIEW_READY',
    });
  }
  if ((m = path.match(/^\/v1\/cases\/([^/]+)(?:\/([a-z-]+))?$/))) {
    const id = decodeURIComponent(m[1]!);
    const action = m[2];
    const found = caseOr404(d, id);
    if (found instanceof Response) return found;
    const c = found;
    const openPaymentOf = () => {
      const op = billing(d).payments.find(
        (x) =>
          x.caseIds.includes(c.id) &&
          (x.status === 'CREATED' || x.status === 'PENDING' || x.status === 'VERIFYING'),
      );
      return op
        ? {
            id: op.id,
            provider: op.provider,
            status: op.status as 'CREATED' | 'PENDING' | 'VERIFYING',
            amountMinor: op.amountMinor,
            currency: op.currency,
          }
        : null;
    };
    if (!action && method === 'GET') return json(200, { ...c, openPayment: openPaymentOf() });
    if (action === 'payment' && method === 'GET')
      return json(200, { openPayment: openPaymentOf() });
    if (!action && method === 'PATCH') {
      const patch = { ...(body as Record<string, unknown>) };
      if (Array.isArray(patch.teeth))
        patch.teeth = (patch.teeth as ({ fdi: number } | number)[]).map((t) =>
          typeof t === 'number' ? t : t.fdi,
        );
      if (typeof patch.caseTypeCode === 'string')
        patch.caseTypeName =
          caseTypes.find((t) => t.code === patch.caseTypeCode)?.name ?? patch.caseTypeCode;
      Object.assign(c, patch, { updatedAt: now() });
      save();
      return json(200, c);
    }
    if (action === 'submit') {
      const tier = tiers.find((t) => t.code === c.tierCode);
      setStatus(c, 'SUBMITTED');
      c.slaDueAt = new Date(Date.now() + (tier?.durationMinutes ?? 1440) * 60_000).toISOString();
      c.nextStepAt = Date.now() + 15_000;
      c.allowedActions = ['cancel'];
      notify(
        d,
        'case.submitted',
        'Order received',
        `${c.reference} is in. We'll alert you the moment the preview is ready.`,
        c.id,
      );
      save();
      return json(200, c);
    }
    if (action === 'approve') {
      setStatus(c, 'APPROVED');
      c.approvedAt = now();
      const weight =
        (caseTypes.find((t) => t.code === c.caseTypeCode)?.creditWeightCenti ?? 100) *
        Math.max(1, c.teeth.length);
      if (consumeCredits(billing(d), c, weight)) {
        // Fully covered by plan credits: nothing to pay, files release.
        c.coveredByCredits = true;
        c.creditsCenti = weight;
        c.amountMinor = 0;
        setStatus(c, 'PAID');
        c.paid = true;
        c.nextStepAt = Date.now() + 2_500;
        c.allowedActions = [];
      } else {
        c.coveredByCredits = false;
        setStatus(c, 'AWAITING_PAYMENT');
        c.allowedActions = ['pay'];
      }
      save();
      return json(200, c);
    }
    if (action === 'request-changes') {
      setStatus(c, 'REVISION_REQUESTED', (body?.categories?.[0] as string) ?? null);
      c.designerNotes.push(note('You', String(body?.comment ?? ''), now(), { fromCustomer: true }));
      c.allowedActions = [];
      c.nextStepAt = Date.now() + 30_000;
      save();
      return json(200, c);
    }
    if (action === 'test-payment') {
      setStatus(c, 'PAID');
      c.paid = true;
      c.nextStepAt = Date.now() + 2_500;
      c.allowedActions = [];
      notify(
        d,
        'payment.received',
        'Payment received',
        `Test payment for ${c.reference} confirmed.`,
        c.id,
      );
      save();
      return json(200, c);
    }
    if (action === 'cancel') {
      setStatus(c, 'CANCELLED');
      save();
      return json(200, c);
    }
  }

  // ---- files
  if (path === '/v1/files/uploads' && method === 'POST') {
    const c = d.cases.find((x) => x.id === body.caseId);
    const fileId = `fil_${Date.now()}`;
    c?.files.push({
      id: fileId,
      kind: body.kind,
      slot: body.slot ?? null,
      displayName: body.fileName,
      sizeBytes: body.sizeBytes,
      contentType: body.contentType ?? null,
      uploadStatus: 'UPLOADING',
      processingStatus: 'PENDING',
      designVersionId: null,
      locked: false,
      sha256: null,
      createdAt: now(),
    });
    save();
    return json(201, {
      fileId,
      uploadId: `upl_${fileId}`,
      partSize: 8 * 1024 * 1024,
      parts: [{ partNumber: 1, url: `https://mock.storage.invalid/${fileId}?part=1` }],
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
  }
  if ((m = path.match(/^\/v1\/files\/uploads\/([^/]+)\/complete$/))) {
    let done: MockCase['files'][number] | undefined;
    for (const c of d.cases) {
      const f = c.files.find((x) => x.id === m![1]);
      if (f) {
        f.uploadStatus = 'COMPLETED';
        f.processingStatus = 'READY';
        done = f;
      }
    }
    save();
    return done ? json(200, done) : err(404, 'NOT_FOUND', 'Upload not found');
  }
  if ((m = path.match(/^\/v1\/files\/uploads\/([^/]+)$/)) && method === 'DELETE') {
    for (const c of d.cases) c.files = c.files.filter((x) => x.id !== m![1]);
    save();
    return json(204);
  }
  if ((m = path.match(/^\/v1\/files\/([^/]+)\/download-link$/))) {
    return json(200, {
      url: `https://mock.storage.invalid/download/${m[1]}`,
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
    });
  }

  // ---- payments (Phase 2)
  const b = billing(d);
  if (path === '/v1/payments' && method === 'POST') {
    const cases = d.cases.filter((c) => (body?.caseIds ?? []).includes(c.id));
    if (!cases.length) return err(404, 'NOT_FOUND', 'One or more cases were not found');
    const notDue = cases.find((c) => c.status !== 'AWAITING_PAYMENT');
    if (notDue)
      return err(
        412,
        'PRECONDITION_FAILED',
        `Case ${notDue.reference} is not awaiting payment (${notDue.status})`,
      );
    const p = createPayment(b, { cases, provider: body?.provider });
    save();
    return json(201, paymentDto(p));
  }
  if (path === '/v1/payments/route' && method === 'GET')
    return json(200, mockRoute(query.get('currency') ?? 'USD'));
  if ((m = path.match(/^\/v1\/payments\/([^/]+)(?:\/([a-z-]+))?$/))) {
    const p = b.payments.find((x) => x.id === decodeURIComponent(m![1]!));
    if (!p) return err(404, 'NOT_FOUND', 'Payment not found');
    const action = m[2];
    if (!action && method === 'GET') return json(200, paymentDto(p));
    if (action === 'confirm') {
      if (p.provider === 'TEST') capture(d, p);
      save();
      return json(200, paymentDto(p));
    }
    if (action === 'bank-details') {
      return json(200, {
        currency: p.currency,
        accountName: 'DentaCarve (sample)',
        accountNumber: '000000000000',
        bankName: 'Sample Bank',
        ...(p.currency === 'INR'
          ? { ifsc: 'SMPL0000001', upiId: 'dentacarve@sample' }
          : { swift: 'SMPLINBB' }),
        notes: 'SAMPLE DETAILS — demo mode.',
        reference: p.id,
        amountMinor: p.amountMinor,
      });
    }
    if (action === 'proof-upload') {
      return json(200, {
        uploadUrl: `https://mock.storage.invalid/proof/${p.id}`,
        proofKey: `org/demo/payments/${p.id}/proof/demo`,
        expiresAt: new Date(Date.now() + 900_000).toISOString(),
        headers: { 'content-type': body?.contentType ?? 'image/png' },
      });
    }
    if (action === 'bank-transfer') {
      const ref = String(body?.reference ?? '')
        .trim()
        .toUpperCase();
      if (b.payments.some((x) => x.id !== p.id && x.reference === ref))
        return err(409, 'CONFLICT', 'This reference was already used');
      p.status = 'VERIFYING';
      p.reference = ref;
      p.verifyAt = Date.now() + 20_000; // demo: finance "verifies" after ~20 s
      d.cases
        .filter((c) => p.caseIds.includes(c.id))
        .forEach((c) => setStatus(c, 'PAYMENT_VERIFICATION'));
      save();
      return json(200, paymentDto(p));
    }
    if (action === 'receipt') {
      return new Response(
        demoPdf('DentaCarve payment receipt', [
          `Receipt for payment ${p.id}`,
          `Amount: ${(p.amountMinor / 100).toFixed(2)} ${p.currency}`,
          `Status: ${p.status}`,
          'Demo mode - not a tax document.',
        ]) as unknown as ConstructorParameters<typeof Response>[0],
        {
          status: 200,
          headers: { 'content-type': 'application/pdf' },
        },
      );
    }
  }

  // ---- plans, subscription, credits, invoices (Phase 2)
  if (path === '/v1/plans') return json(200, mockPlans());
  if (path === '/v1/subscription' && method === 'GET') return json(200, b.sub);
  if (path === '/v1/subscription' && method === 'POST') {
    const plan = mockPlans().find((x) => x.code === body?.planCode);
    if (!plan) return err(404, 'NOT_FOUND', 'Plan not found');
    b.sub = freshBilling(d.orgs[0]?.id).sub;
    applyPlan(b, plan.code);
    save();
    return json(201, b.sub);
  }
  if (path === '/v1/subscription/change' && method === 'POST') {
    if (!b.sub) return err(412, 'PRECONDITION_FAILED', 'No active plan');
    const plan = mockPlans().find((x) => x.code === body?.planCode);
    if (!plan) return err(404, 'NOT_FOUND', 'Plan not found');
    const kind =
      plan.priceMinor > b.sub.plan.priceMinor
        ? 'UPGRADE'
        : plan.priceMinor < b.sub.plan.priceMinor
          ? 'DOWNGRADE'
          : 'SAME';
    const before = balanceOf(b);
    if (kind === 'UPGRADE') applyPlan(b, plan.code);
    else if (kind === 'DOWNGRADE') b.sub.pendingPlanCode = plan.code;
    save();
    return json(200, {
      subscription: b.sub,
      kind,
      effective: kind === 'DOWNGRADE' ? 'PERIOD_END' : 'NOW',
      creditsGrantedCenti: balanceOf(b) - before,
      chargeMinor: 0,
    });
  }
  if (path === '/v1/subscription/cancel' && method === 'POST') {
    if (!b.sub) return err(412, 'PRECONDITION_FAILED', 'No active plan');
    b.sub.cancelAtPeriodEnd = true;
    save();
    return json(200, b.sub);
  }
  // ---- credit top-ups (Phase 4)
  if (path === '/v1/credits/top-ups' && method === 'GET')
    return json(200, mockTopUpOptions(query.get('currency') ?? b.sub?.currency ?? 'USD'));
  if (path === '/v1/credits/top-ups' && method === 'POST') {
    const opts = mockTopUpOptions(String(body?.currency ?? b.sub?.currency ?? 'USD'));
    const pack = opts.packs.find((x) => x.code === body?.packCode);
    if (!pack) return err(404, 'NOT_FOUND', 'Credit pack not found');
    const p = createPayment(b, {
      cases: [],
      provider: body?.provider,
      purpose: 'CREDITS_TOPUP',
      amountMinor: pack.priceMinor,
      currency: pack.currency,
      topUp: { packCode: pack.code, name: pack.name, creditsCenti: pack.creditsCenti },
    });
    save();
    return json(201, paymentDto(p));
  }
  if (path === '/v1/credits') {
    return json(200, {
      organizationId: d.orgs[0]?.id ?? 'org_demo',
      balanceCenti: b.sub ? balanceOf(b) : null,
      nextExpiryAt: b.ledger.find((e) => e.expiresAt)?.expiresAt ?? null,
      expiringCenti: b.ledger.find((e) => e.expiresAt)?.amountCenti ?? 0,
      planCode: b.sub?.plan.code ?? null,
      periodEnd: b.sub?.currentPeriodEnd ?? null,
      entries: b.ledger,
      nextCursor: null,
    });
  }
  if (path === '/v1/invoices' && method === 'GET')
    return json(200, { items: b.invoices, nextCursor: null, total: b.invoices.length });
  // Phase 4 (reports-infra): monthly statement + PDF (demo data from the mock cases/ledger/invoices).
  if ((m = path.match(/^\/v1\/statements\/monthly(\/pdf)?$/)) && method === 'GET') {
    const month = query.get('month') ?? new Date().toISOString().slice(0, 7);
    const inMonth = (at: string | null | undefined) => !!at && at.slice(0, 7) === month;
    const cases = d.cases.filter((c) => c.status !== 'DRAFT' && inMonth(c.createdAt));
    const ledger = b.ledger.filter((e) => inMonth(e.createdAt));
    const opening = b.ledger
      .filter((e) => e.createdAt.slice(0, 7) < month)
      .reduce((a, e) => a + e.amountCenti, 0);
    const sum = (f: (e: (typeof ledger)[number]) => boolean, sign = 1) =>
      ledger.filter(f).reduce((a, e) => a + sign * e.amountCenti, 0);
    const invoices = b.invoices.filter((i) => inMonth(i.issuedAt));
    const paid = new Map<string, number>();
    for (const i of invoices)
      if (i.status === 'PAID') paid.set(i.currency, (paid.get(i.currency) ?? 0) + i.totalMinor);
    const st = {
      organizationId: 'org_demo',
      organizationName: 'Demo Dental Clinic',
      month,
      from: `${month}-01`,
      to: `${month}-28`,
      generatedAt: new Date().toISOString(),
      summary: {
        casesSubmitted: cases.length,
        casesCompleted: cases.filter(
          (c) => c.status === 'COMPLETED' || c.status === 'FILES_RELEASED',
        ).length,
        casesCancelled: cases.filter((c) => c.status === 'CANCELLED').length,
      },
      cases: cases.map((c) => ({
        id: c.id,
        reference: c.reference,
        caseType: c.caseTypeCode,
        tier: c.tierCode,
        status: c.status,
        submittedAt: c.createdAt,
        amountMinor: c.amountMinor,
        currency: c.currency,
        creditsCenti: c.creditsCenti ?? null,
      })),
      spend: [...paid.entries()].map(([currency, v]) => ({
        currency,
        payments: invoices.filter((i) => i.currency === currency && i.status === 'PAID').length,
        paidMinor: v,
        refundedMinor: 0,
        netMinor: v,
      })),
      credits: {
        openingCenti: opening,
        grantedCenti: sum((e) => e.type === 'GRANT' || e.type === 'ROLLOVER'),
        usedCenti: sum((e) => e.type === 'DEBIT', -1),
        refundedCenti: sum((e) => e.type === 'REFUND'),
        expiredCenti: sum((e) => e.type === 'EXPIRY', -1),
        adjustedCenti: sum((e) => e.type === 'ADJUSTMENT'),
        closingCenti: opening + ledger.reduce((a, e) => a + e.amountCenti, 0),
      },
      invoices: invoices.map((i) => ({
        id: i.id,
        number: i.number,
        kind: i.kind,
        status: i.status,
        issuedAt: i.issuedAt,
        dueAt: null,
        totalMinor: i.totalMinor,
        currency: i.currency,
      })),
      outstanding: [],
    };
    if (!m[1]) return json(200, st);
    return new Response(
      demoPdf(`Monthly statement ${month}`, [
        `Cases sent: ${st.summary.casesSubmitted}`,
        ...st.spend.map((x) => `Paid: ${(x.netMinor / 100).toFixed(2)} ${x.currency}`),
        `Credit balance: ${(st.credits.closingCenti / 100).toFixed(2)}`,
        'Demo mode.',
      ]) as unknown as ConstructorParameters<typeof Response>[0],
      { status: 200, headers: { 'content-type': 'application/pdf' } },
    );
  }
  if ((m = path.match(/^\/v1\/invoices\/([^/]+)(\/pdf)?$/))) {
    const inv = b.invoices.find((x) => x.id === decodeURIComponent(m![1]!));
    if (!inv) return err(404, 'NOT_FOUND', 'Invoice not found');
    if (!m[2]) return json(200, inv);
    return new Response(
      demoPdf(`Tax invoice ${inv.number}`, [
        ...inv.lines.map(
          (l) => `${l.description}: ${(l.amountMinor / 100).toFixed(2)} ${inv.currency}`,
        ),
        `Total: ${(inv.totalMinor / 100).toFixed(2)} ${inv.currency}`,
        'Demo mode - not a tax document.',
      ]) as unknown as ConstructorParameters<typeof Response>[0],
      { status: 200, headers: { 'content-type': 'application/pdf' } },
    );
  }

  // ---- notifications
  if (path === '/v1/notifications' && method === 'GET') {
    const unread = query.get('unreadOnly') === 'true';
    const items = d.notifications.filter((n) => !unread || !n.readAt);
    return json(200, { items, nextCursor: null, total: items.length });
  }
  if (path === '/v1/notifications/unread-count') {
    return json(200, { count: d.notifications.filter((n) => !n.readAt).length });
  }
  if (path === '/v1/notifications/read' && method === 'POST') {
    const ids = new Set<string>(body?.ids ?? []);
    d.notifications.forEach((n) => {
      if (!n.readAt && (body?.all || ids.has(n.id))) n.readAt = now();
    });
    save();
    return json(204);
  }

  return err(404, 'NOT_FOUND', `Mock has no route for ${method} ${path}`);
}

/** `fetch`-compatible entry point handed to @dd/api-client in mock mode. */
export async function mockFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url =
    typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const method = (init?.method ?? 'GET').toUpperCase();
  const pathAndQuery = url.replace(/^https?:\/\/[^/]+/, '');
  const [path = '/', qs = ''] = pathAndQuery.split('?');
  const body = typeof init?.body === 'string' && init.body ? JSON.parse(init.body) : undefined;
  await new Promise<void>((r) => setTimeout(r, 180 + Math.random() * 220));
  return route(method, path, parseQuery(qs), body);
}

export type { CaseDetail };
