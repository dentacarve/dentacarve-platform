'use client';
/**
 * Phase 2 adapter. Every call goes through @dd/api-client: the typed `api.*`
 * methods (incl. endpoints-phase2.ts, zod-validated) wherever the client exposes
 * them, otherwise `api.http.request` against the route with the @dd/shared Phase 2 contract types. When the API
 * answers "Cannot <METHOD> <route>" (route not deployed yet) reads fall back to
 * preview data from ./stubs and mutations report `source: 'stub'`, so the UI
 * keeps working and shows a "Preview data" badge. Real errors (401/403/409/422…)
 * are never swallowed.
 *
 * Markers: WIRED = real endpoint (verified against apps/api). Stub ids (preview rows) still
 * return source "stub" and the UI says "Preview only".
 */
import { fetchAllPages, isApiError, type HttpMethod } from '@dd/api-client';
import {
  DEFAULT_WORKFLOW,
  WorkflowDefinitionSchema,
  type AdminCaseTypeDto,
  type AdminRoleDto,
  type AdminTierDto,
  type AssignCaseRequest,
  type AuditLogQuery,
  type CaseDetail,
  type CaseNoteDto,
  type CaseTransitionRequest,
  type CreateCaseNoteRequest,
  type CreditAdjustRequest,
  type DesignerProfileDto,
  type DesignVersionDetail,
  type OtaReleaseDto,
  type Paginated,
  type PlanDto,
  type PricingPreviewRequest,
  type PricingRuleInput,
  type PricingRuleSetDto,
  type PutAppVersionGateRequest,
  type NotificationTemplateDto,
  type PutMembershipRequest,
  type PutNotificationTemplateRequest,
  type PutSettingRequest,
  type QcCaseView,
  type QcReviewRequest,
  type QueueItem,
  type QueueQuery,
  type RefundRequest,
  type RoleDto,
  type ScopeType,
  type UpdateAdminUserRequest,
  type UpsertCaseTypeRequest,
  type UpsertDesignerProfileRequest,
  type UpsertPlanRequest,
  type UpsertRoleRequest,
  type UpsertTierRequest,
  type VerifyBankTransferRequest,
  type WorkflowDto,
  type WorkflowValidation,
} from '@dd/shared';
import { BFF_BASE } from '../config';
import { api } from './client';
import * as stub from './stubs';

export type Source = 'api' | 'stub';
export interface Loaded<D> {
  data: D;
  source: Source;
}

export function isMissingEndpoint(e: unknown): boolean {
  return (
    isApiError(e) &&
    (e.status === 404 || e.status === 405) &&
    /^Cannot (GET|POST|PUT|PATCH|DELETE) /.test(e.message)
  );
}

export const isStubId = (id: string | null | undefined) => !!id && id.startsWith('stub-');

async function load<D>(real: () => Promise<D>, fallback: () => D | Promise<D>): Promise<Loaded<D>> {
  try {
    return { data: await real(), source: 'api' };
  } catch (e) {
    if (isMissingEndpoint(e)) return { data: await fallback(), source: 'stub' };
    throw e;
  }
}

type Query = Record<string, string | number | boolean | undefined | null>;
function raw<D>(
  method: HttpMethod,
  path: string,
  opts: { query?: Query; body?: unknown; idempotencyKey?: string } = {},
) {
  return api.http.request<D>(method, path, opts);
}

/** Mutation helper: stub ids and not-yet-deployed routes resolve as "preview only". */
async function act<D>(
  id: string | null,
  real: () => Promise<D>,
  fallback?: () => Promise<D>,
): Promise<Loaded<D | null>> {
  if (isStubId(id)) return { data: null, source: 'stub' };
  try {
    return { data: await real(), source: 'api' };
  } catch (e) {
    if (!isMissingEndpoint(e)) throw e;
    if (fallback) return { data: await fallback(), source: 'api' };
    return { data: null, source: 'stub' };
  }
}

const enc = encodeURIComponent;
const items = <D>(p: Paginated<D> | D[]): D[] => (Array.isArray(p) ? p : p.items);
const csv = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(',') : v);
const queueQuery = (f: QueueQuery): Query => ({
  scope: f.scope,
  status: csv(f.status as string | undefined),
  caseTypeCode: csv(f.caseTypeCode as string | undefined),
  tierCode: csv(f.tierCode as string | undefined),
  skill: f.skill,
  risk: csv(f.risk as string | undefined),
  designerId: f.designerId,
  q: f.q,
  limit: 100,
});

function filterQueue(rows: QueueItem[], f: QueueQuery, me?: string): QueueItem[] {
  return rows.filter((c) => {
    if (f.scope === 'mine' && c.assignedDesignerId !== (me ?? stub.STUB_ME)) return false;
    if (f.scope === 'unassigned' && c.assignedDesignerId) return false;
    if (f.tierCode && c.tierCode !== f.tierCode) return false;
    if (f.caseTypeCode && c.caseTypeCode !== f.caseTypeCode) return false;
    if (f.status && !String(f.status).split(',').includes(c.status)) return false;
    if (f.q && !c.reference.toLowerCase().includes(f.q.toLowerCase())) return false;
    if (f.risk && !String(f.risk).split(',').includes(c.slaRisk)) return false;
    return true;
  });
}

// ------------------------------------------------------------------ designer

export const designer = {
  /** WIRED GET /v1/designer/queue?scope=mine|unassigned|all → Paginated<QueueItem> */
  queue: (f: QueueQuery) =>
    load(
      () => fetchAllPages((cursor) => api.designer.queue({ ...queueQuery(f), cursor })).then(items),
      () => filterQueue(stub.stubQueue(), f),
    ),
  /** WIRED GET /v1/designer/me → DesignerProfileDto */
  profile: (userId: string, name: string | null) =>
    load(
      () => api.designer.me(),
      () => stub.stubProfile(userId, name),
    ),
  /** POST /v1/designer/cases/:id/claim — falls back to the workflow transition → ASSIGNED (self). */
  claim: (id: string) =>
    act<unknown>(
      id,
      () => api.designer.claim(id),
      () => api.cases.transition(id, { to: 'ASSIGNED' }),
    ),
  /**
   * WIRED POST /v1/designer/queue/next — assigns the most urgent eligible case to me.
   * null (204) = nothing available; throws 412 (at limit / off shift) or 403 (self-claim off).
   */
  nextCase: () => api.designer.next(),
  /** WIRED GET /v1/designer/earnings → EarningsSummary */
  earnings: (q: { status?: string; from?: string; to?: string } = {}) =>
    load(
      () =>
        api.designer.earnings({
          status: q.status as 'PENDING' | 'APPROVED' | 'PAID' | 'VOID' | undefined,
          from: q.from ? new Date(q.from) : undefined,
          to: q.to ? new Date(q.to) : undefined,
          limit: 100,
        }),
      stub.stubEarnings,
    ),
};

export const caseWork = {
  /** WIRED GET /v1/cases/:id (stub ids render a preview case). */
  get: async (id: string): Promise<Loaded<CaseDetail>> =>
    isStubId(id)
      ? { data: stubCaseDetail(id), source: 'stub' }
      : { data: await api.cases.get(id), source: 'api' },
  /** WIRED GET /v1/cases/:id/design-versions/:versionId */
  designVersion: (id: string, versionId: string): Promise<DesignVersionDetail> =>
    api.cases.designVersion(id, versionId),
  /** WIRED POST /v1/cases/:id/notes (INTERNAL for staff only, CUSTOMER goes to the clinic). */
  addNote: (id: string, body: CreateCaseNoteRequest) =>
    act(id, () => raw<CaseNoteDto>('POST', `/v1/cases/${enc(id)}/notes`, { body })),
  /** Self-check list = the case type's QC checklist. WIRED GET /v1/designer/cases/:id/self-check */
  checklist: async (id: string): Promise<Loaded<QcCaseView['checklist']>> => {
    if (isStubId(id)) return { data: stub.stubChecklist(), source: 'stub' };
    try {
      const list = await api.designer.selfCheck(id);
      return { data: list.length ? list : stub.stubChecklist(), source: 'api' };
    } catch (e) {
      if (isMissingEndpoint(e)) return { data: stub.stubChecklist(), source: 'stub' };
      throw e;
    }
  },
  /** WIRED POST /v1/cases/:id/transition (→ IN_QC once the self-check is complete). */
  submitToQc: (id: string, note: string) =>
    act(id, () => api.cases.transition(id, { to: 'IN_QC', note })),
  /** WIRED transition → ON_HOLD (clarification): the dentist's answer returns it to the same designer. */
  askClarification: (id: string, note: string) =>
    act(id, () => api.cases.transition(id, { to: 'ON_HOLD', reasonCode: 'CLARIFICATION', note })),
  transition: (id: string, body: CaseTransitionRequest) =>
    act(id, () => api.cases.transition(id, body)),
  /** WIRED POST /v1/files/:id/download-link */
  downloadLink: (fileId: string) => api.files.downloadLink(fileId),
};

export const qc = {
  /** WIRED GET /v1/qc/queue → Paginated<QueueItem> */
  queue: () =>
    load(
      () => fetchAllPages((cursor) => api.qc.queue({ limit: 100, cursor })).then(items),
      stub.stubQcQueue,
    ),
  /** WIRED GET /v1/qc/queue?scope=unassigned — in QC, not yet taken by a reviewer. */
  pool: () =>
    load(
      () =>
        fetchAllPages((cursor) => api.qc.queue({ scope: 'unassigned', limit: 100, cursor })).then(
          items,
        ),
      () => [],
    ),
  /** WIRED POST /v1/qc/cases/:id/claim */
  claim: (id: string) => api.qc.claim(id),
  /** WIRED GET /v1/qc/cases/:id → QcCaseView */
  view: (id: string) =>
    isStubId(id)
      ? Promise.resolve<Loaded<QcCaseView>>({ data: stubQcView(id), source: 'stub' })
      : load(
          () => api.qc.get(id),
          () => stubQcView(id),
        ),
  /**
   * WIRED POST /v1/qc/cases/:id/review (QcReviewRequest). Falls back to the
   * WIRED transition (pass → PREVIEW_PROCESSING, fail → IN_DESIGN with reason).
   */
  review: (caseId: string, body: QcReviewRequest) =>
    act<unknown>(
      caseId,
      () => api.qc.review(caseId, body),
      () =>
        api.cases.transition(caseId, {
          to: body.result === 'PASS' ? 'PREVIEW_PROCESSING' : 'IN_DESIGN',
          reasonCode: body.reasonCodes?.[0],
          note: body.notes,
        }),
    ),
};

// ------------------------------------------------------------------ admin

export const admin = {
  /** WIRED GET /v1/admin/dashboard?days= → DashboardKpis */
  kpis: (days = 14) => load(() => api.admin.dashboard({ days }), stub.stubKpis),
  /** WIRED GET /v1/designer/queue?scope=all (staff with case.view.all). */
  cases: (f: QueueQuery) =>
    load(
      () =>
        fetchAllPages((cursor) =>
          api.designer.queue({ ...queueQuery({ ...f, scope: 'all' }), cursor }),
        ).then(items),
      () => filterQueue(stub.stubAdminQueue(), { ...f, scope: 'all' }),
    ),
  /** WIRED POST /v1/cases/:id/assign (documented in @dd/shared) — falls back to the WIRED transition. */
  assign: (id: string, body: AssignCaseRequest) =>
    act<unknown>(
      id,
      () => api.cases.assign(id, body),
      () =>
        api.cases.transition(id, {
          to: 'ASSIGNED',
          assigneeUserId: body.designerUserId ?? undefined,
          note: body.note,
        }),
    ),
  /** WIRED POST /v1/cases/:id/transition with an admin override reason. */
  forceTransition: (id: string, to: string, reason: string, assigneeUserId?: string) =>
    act(id, () =>
      api.cases.transition(id, { to, note: reason, reasonCode: 'ADMIN_OVERRIDE', assigneeUserId }),
    ),

  // Config centre — WIRED (Phase 1)
  settings: (scopeType?: ScopeType, scopeId?: string) => api.admin.settings({ scopeType, scopeId }),
  putSetting: (key: string, body: PutSettingRequest) => api.admin.putSetting(key, body),
  resetSetting: (key: string, scopeType: ScopeType, scopeId: string, reason: string) =>
    api.admin.resetSetting(key, scopeType, scopeId, reason),
  modules: () => api.admin.modules(),
  toggleModule: (code: string, enabled: boolean, reason: string) =>
    api.admin.toggleModule(code, enabled, reason),
  auditLogs: (q: Partial<AuditLogQuery>) => api.admin.auditLogs(q),
  templates: () => api.admin.notificationTemplates(),
  /** WIRED PUT /v1/admin/notification-templates/:event — reason sent alongside for the audit log. */
  putTemplate: (eventCode: string, body: PutNotificationTemplateRequest, reason: string) =>
    raw<NotificationTemplateDto>('PUT', `/v1/admin/notification-templates/${enc(eventCode)}`, {
      body: { ...body, reason },
    }),

  /** WIRED GET /v1/admin/case-types → AdminCaseTypeDto[] (falls back to seeds). */
  caseTypes: () => load(() => api.admin.caseTypes(), stub.stubCaseTypes),
  /** WIRED POST /v1/admin/case-types | PUT /v1/admin/case-types/:code */
  saveCaseType: (code: string | null, body: UpsertCaseTypeRequest, reason: string) =>
    act(null, () =>
      raw<AdminCaseTypeDto>(
        code ? 'PUT' : 'POST',
        code ? `/v1/admin/case-types/${enc(code)}` : '/v1/admin/case-types',
        { body: { ...body, reason } },
      ),
    ),
  /** WIRED POST /v1/admin/case-types/:code/toggle (ToggleRequest). */
  toggleCaseType: (code: string, enabled: boolean, reason: string) =>
    act(null, () =>
      raw<AdminCaseTypeDto>('POST', `/v1/admin/case-types/${enc(code)}/toggle`, {
        body: { enabled, reason },
      }),
    ),
  /** WIRED GET /v1/admin/tiers */
  tiers: () => load(() => api.admin.tiers(), stub.stubTiers),
  saveTier: (code: string | null, body: UpsertTierRequest, reason: string) =>
    act(null, () =>
      raw<AdminTierDto>(
        code ? 'PUT' : 'POST',
        code ? `/v1/admin/tiers/${enc(code)}` : '/v1/admin/tiers',
        { body: { ...body, reason } },
      ),
    ),

  toggleTier: (code: string, enabled: boolean, reason: string) =>
    act(null, () =>
      raw<AdminTierDto>('POST', `/v1/admin/tiers/${enc(code)}/toggle`, {
        body: { enabled, reason },
      }),
    ),

  /** WIRED /v1/admin/pricing/rule-sets */
  ruleSets: () => load(() => api.admin.ruleSets(), stub.stubRuleSets),
  ruleSet: (id: string) =>
    isStubId(id)
      ? Promise.resolve<Loaded<PricingRuleSetDto>>({
          data: stub.stubRuleSets().find((r) => r.id === id)!,
          source: 'stub',
        })
      : load(
          () => api.admin.ruleSet(id),
          () => stub.stubRuleSets()[0]!,
        ),
  createDraft: (code: string, currency: string, effectiveFrom: string, notes: string) =>
    act(null, () =>
      raw<PricingRuleSetDto>('POST', '/v1/admin/pricing/rule-sets', {
        body: { code, currency, effectiveFrom, notes, copyFromLatest: true },
      }),
    ),
  updateDraft: (
    id: string,
    body: { rules?: PricingRuleInput[]; effectiveFrom?: string; notes?: string },
  ) =>
    act(id, () =>
      api.admin.updateRuleSetDraft(id, {
        ...body,
        effectiveFrom: body.effectiveFrom ? new Date(body.effectiveFrom) : undefined,
      }),
    ),
  publishRuleSet: (id: string, reason: string) =>
    act(id, () => api.admin.publishRuleSet(id, reason)),
  /** WIRED POST /v1/admin/pricing/rule-sets/:id/preview; the WIRED /v1/quotes covers the live set. */
  previewPrice: (id: string, body: PricingPreviewRequest) =>
    load(
      () => api.admin.previewRuleSet(id, body),
      async () => {
        const q = await api.quotes.create({
          caseTypeCode: body.caseTypeCode,
          tierCode: body.tierCode,
          teeth: [],
          units: body.units ?? 1,
          organizationId: body.organizationId,
        });
        return {
          ruleSetId: q.snapshot.ruleSetId,
          currency: q.currency,
          totalMinor: q.totalMinor,
          snapshot: q.snapshot,
          publishedTotalMinor: q.totalMinor,
        };
      },
    ),

  /** WIRED /v1/admin/workflows */
  workflows: () => load(() => api.admin.workflows(), stub.stubWorkflows),
  createWorkflowDraft: (code: string) =>
    act(null, () => raw<WorkflowDto>('POST', '/v1/admin/workflows', { body: { code } })),
  updateWorkflowDraft: (id: string, definition: unknown) =>
    act(id, () => api.admin.updateWorkflowDraft(id, { definition })),
  /** WIRED POST /v1/admin/workflows/:id/validate — falls back to the shared zod schema locally. */
  validateWorkflow: async (
    id: string | null,
    definition: unknown,
  ): Promise<Loaded<WorkflowValidation>> => {
    if (!id || isStubId(id)) return { data: localValidate(definition), source: 'stub' };
    return load(
      () =>
        raw<WorkflowValidation>('POST', `/v1/admin/workflows/${enc(id)}/validate`, {
          body: { definition },
        }),
      () => localValidate(definition),
    );
  },
  publishWorkflow: (id: string, reason: string) =>
    act(id, () => api.admin.publishWorkflow(id, reason)),

  /** WIRED /v1/admin/plans */
  plans: () => load(() => api.admin.plans(), stub.stubPlans),
  savePlan: (code: string | null, body: UpsertPlanRequest, reason: string) =>
    act(null, () =>
      raw<PlanDto>(
        code ? 'PUT' : 'POST',
        code ? `/v1/admin/plans/${enc(code)}` : '/v1/admin/plans',
        { body: { ...body, reason } },
      ),
    ),
  /** POST /v1/admin/orgs/:orgId/credits/adjust (CreditAdjustRequest, idempotent). */
  adjustCredits: (orgId: string, body: CreditAdjustRequest) =>
    act(orgId, () =>
      raw<unknown>('POST', `/v1/admin/orgs/${enc(orgId)}/credits/adjust`, {
        body,
        idempotencyKey: body.idempotencyKey,
      }),
    ),

  /** WIRED /v1/admin/orgs, /v1/admin/users, /v1/admin/roles, /v1/admin/permissions */
  orgs: (q?: string) =>
    load(
      () => fetchAllPages((cursor) => api.admin.orgs({ q, limit: 100, cursor })).then(items),
      stub.stubOrgs,
    ),
  updateOrg: (id: string, body: { status?: 'ACTIVE' | 'SUSPENDED'; reason: string }) =>
    act(id, () => api.admin.updateOrg(id, body)),
  users: (q?: string, staffOnly?: boolean) =>
    load(
      () =>
        fetchAllPages((cursor) => api.admin.users({ q, staffOnly, limit: 100, cursor })).then(
          items,
        ),
      stub.stubUsers,
    ),
  updateUser: (id: string, body: UpdateAdminUserRequest) =>
    act(id, () => api.admin.updateUser(id, body)),
  putMembership: (userId: string, body: PutMembershipRequest) =>
    act(userId, () => api.admin.putMembership(userId, body)),
  /** WIRED GET /v1/admin/roles; falls back to the WIRED GET /v1/roles. */
  /** WIRED GET /v1/admin/roles → AdminRoleDto[] (incl. inactive, with member counts). */
  roles: (): Promise<Loaded<AdminRoleDto[]>> =>
    load(
      () => api.admin.roles({ includeInactive: 'true' }),
      () =>
        stub
          .stubRoles()
          .map((r) => ({ ...r, isSystem: true, active: true, limits: null, memberCount: 0 })),
    ),
  permissions: () => load(() => api.admin.permissions(), stub.stubPermissions),
  /** PUT /v1/admin/roles/:code creates or replaces a role; new roles get a code derived from the name. */
  saveRole: (code: string | null, body: UpsertRoleRequest, reason: string) => {
    const c =
      code ??
      body.name
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');
    return act(null, () =>
      raw<RoleDto>('PUT', `/v1/admin/roles/${enc(c)}`, {
        body: { ...body, reason, ...(code ? {} : { create: true }) },
      }),
    );
  },

  /** WIRED /v1/admin/designers */
  designers: () => load(() => api.admin.designers(), stub.stubDesigners),
  saveDesigner: (userId: string, body: UpsertDesignerProfileRequest, reason: string) =>
    act(userId, () =>
      raw<DesignerProfileDto>('PUT', `/v1/admin/designers/${enc(userId)}`, {
        body: { ...body, reason },
      }),
    ),

  /** WIRED /v1/admin/payments (+ /verify, /refunds) */
  payments: (status?: string, q?: string) =>
    load(
      () =>
        fetchAllPages((cursor) => api.admin.payments({ status, q, limit: 100, cursor })).then(
          items,
        ),
      () => stub.stubPayments().filter((p) => !status || status.split(',').includes(p.status)),
    ),
  verifyPayment: (id: string, body: VerifyBankTransferRequest) =>
    act(id, () => api.admin.verifyPayment(id, body)),
  refund: (id: string, body: RefundRequest) => act(id, () => api.admin.refund(id, body)),

  /** WIRED GET /v1/admin/invoices/:id/pdf through the BFF. The customer route gives staff a 404. */
  invoicePdfUrl: (id: string) => `${BFF_BASE}/v1/admin/invoices/${enc(id)}/pdf`,
  /** WIRED GET /v1/admin/invoices */
  invoices: (status?: string) =>
    load(
      () =>
        fetchAllPages((cursor) => api.admin.invoices({ status, limit: 100, cursor })).then(items),
      stub.stubInvoices,
    ),

  /** WIRED GET /v1/health; WIRED /v1/admin/monitoring/* */
  health: () => api.health(),
  healthSummary: () => load(() => api.admin.health(), stub.stubHealthSummary),
  errors: (source?: string) => load(() => api.admin.errorGroups({ source }), stub.stubErrors),
  jobRuns: (status?: string) =>
    load(() => api.admin.jobRuns({ status, limit: 50 }).then(items), stub.stubJobRuns),
  /** WIRED POST /v1/admin/monitoring/jobs/:id/retry (409 unless FAILED/DEAD; needs monitoring.manage). */
  retryJob: (jobId: string, reason: string, resetAttempts = true) =>
    act(jobId, () => api.admin.retryJob(jobId, { reason, resetAttempts })),

  /** WIRED /v1/admin/ota/releases, /v1/admin/app-versions (documented in @dd/shared) */
  otaReleases: () => load(() => api.admin.otaReleases({ limit: 200 }), stub.stubOtaReleases),
  /** Draft → POST .../rollout (make live at a canary %); already live → POST .../percent. */
  setRollout: (r: Pick<OtaReleaseDto, 'id' | 'status'>, rolloutPercent: number, reason: string) =>
    act(r.id, () =>
      raw<OtaReleaseDto>(
        'POST',
        `/v1/admin/ota/releases/${enc(r.id)}/${r.status === 'PUBLISHED' ? 'percent' : 'rollout'}`,
        { body: { rolloutPercent, reason } },
      ),
    ),
  /** POST /v1/admin/ota/rollback — re-activates the previous release in the channel/platform/runtime slot. */
  rollback: (
    r: Pick<OtaReleaseDto, 'id' | 'channel' | 'platform' | 'runtimeVersion'>,
    reason: string,
  ) =>
    act(r.id, () =>
      raw<OtaReleaseDto | null>('POST', '/v1/admin/ota/rollback', {
        body: {
          channel: r.channel,
          platform: r.platform,
          runtimeVersion: r.runtimeVersion,
          reason,
        },
      }),
    ),
  versionGates: () => load(() => api.admin.appVersions(), stub.stubVersionGates),
  saveVersionGate: (platform: 'ios' | 'android', body: PutAppVersionGateRequest) =>
    act(null, () => api.admin.putAppVersion(platform, body)),
};

function localValidate(definition: unknown): WorkflowValidation {
  const r = WorkflowDefinitionSchema.safeParse(definition);
  const errors = r.success
    ? []
    : r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
  const warnings: WorkflowValidation['warnings'] = [];
  if (r.success) {
    const wf = r.data;
    const reachable = new Set([wf.initialStatus]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const t of wf.transitions)
        if (reachable.has(t.from) && !reachable.has(t.to)) {
          reachable.add(t.to);
          grew = true;
        }
    }
    for (const s of wf.statuses)
      if (!reachable.has(s.code))
        warnings.push({
          path: `statuses.${s.code}`,
          message: `${s.label} cannot be reached from ${wf.initialStatus}`,
        });
    for (const s of wf.statuses)
      if (!s.terminal && !wf.transitions.some((t) => t.from === s.code))
        errors.push({
          path: `statuses.${s.code}`,
          message: `${s.label} is not terminal but has no way out`,
        });
    if (!wf.steps.find((s) => s.code === 'PAYMENT')?.enabled)
      errors.push({ path: 'steps.PAYMENT', message: 'Payment before release is locked on' });
  }
  return { valid: errors.length === 0, errors, warnings };
}

function stubQcView(id: string): QcCaseView {
  const row =
    [...stub.stubQcQueue(), ...stub.stubQueue()].find((q) => q.caseId === id) ??
    stub.stubQcQueue()[0]!;
  return {
    caseId: row.caseId,
    reference: row.reference,
    status: row.status,
    caseTypeCode: row.caseTypeCode,
    checklist: stub.stubChecklist(),
    designVersionId: 'stub-v1',
    versionNumber: row.latestVersion || 1,
    reviews: [],
  };
}

/** A preview case for stub queue rows (no API call). */
export function stubCaseDetail(id: string): CaseDetail {
  const all = [...stub.stubQueue(), ...stub.stubQcQueue()];
  const row = all.find((q) => q.caseId === id) ?? all[1]!;
  const now = new Date().toISOString();
  const f = (n: string, kind: CaseDetail['files'][number]['kind'], size: number) => ({
    id: `stub-file-${n}`,
    kind,
    slot: null,
    displayName: n,
    sizeBytes: size,
    contentType: null,
    uploadStatus: 'COMPLETE',
    processingStatus: 'READY',
    designVersionId: null,
    locked: false,
    sha256: null,
    createdAt: now,
  });
  return {
    id: row.caseId,
    reference: row.reference,
    organizationId: 'stub-org',
    orderId: 'stub-order',
    caseTypeCode: row.caseTypeCode,
    caseTypeName: row.caseTypeName,
    tierCode: row.tierCode,
    tierName: row.tierName,
    status: row.status,
    statusLabel: DEFAULT_WORKFLOW.statuses.find((s) => s.code === row.status)?.label ?? row.status,
    statusCategory: 'production',
    teeth:
      row.caseTypeCode === 'BRIDGE_UNIT'
        ? [14, 15, 16]
        : row.caseTypeCode === 'NIGHT_GUARD'
          ? []
          : [36],
    slaDueAt: row.slaDueAt,
    amountMinor: null,
    currency: null,
    createdAt: now,
    updatedAt: now,
    rx: {
      restoration: 'Full-contour crown',
      material: 'Multilayer zirconia',
      shade: 'A2',
      margin: 'Chamfer',
      manufacturing: 'Milled',
      contacts: 'Tight, 0.05 mm',
    },
    rxFormVersionId: null,
    files: [
      f('upper_prep.stl', 'SCAN_PREP', 18_400_000),
      f('lower_opposing.stl', 'SCAN_OPPOSING', 16_100_000),
      f('bite_buccal.stl', 'SCAN_BITE', 3_200_000),
      f('photo_shade.jpg', 'PHOTO', 2_100_000),
    ],
    timeline: [],
    activity: [],
    designVersions: row.latestVersion
      ? [
          {
            id: 'stub-v1',
            number: 1,
            status: 'CHANGES_REQUESTED',
            submittedAt: now,
            previewReady: false,
          },
        ]
      : [],
    allowedActions: ['upload'],
    priceSnapshot: null,
    creditsCenti: row.creditsCenti,
    approvedVersionId: null,
    submittedAt: now,
    approvedAt: null,
    paidAt: null,
    releasedAt: null,
    filesReleased: false,
    designerNotes: [
      {
        id: 'stub-note-1',
        body: 'Distal contact with 37 is too tight on v1. Please open slightly and reduce the distobuccal cusp height.',
        visibility: 'CUSTOMER',
        authorName: 'Clinic (via ops)',
        fromCustomer: true,
        designVersionId: 'stub-v1',
        source: 'NOTE',
        createdAt: now,
      },
      {
        id: 'stub-note-2',
        body: 'Lab preset applied: cement gap 50 µm from 1 mm above margin.',
        visibility: 'INTERNAL',
        authorName: 'Ops',
        fromCustomer: false,
        designVersionId: null,
        source: 'NOTE',
        createdAt: now,
      },
    ],
    coveredByCredits: null,
  };
}

export const QC_REASONS = stub.QC_REASONS;
