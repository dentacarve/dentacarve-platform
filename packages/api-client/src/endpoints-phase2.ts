/** Phase 2 API surface: designer/QC, billing (plans, subscriptions, credits, invoices), bank transfer, admin, OTA gate. */
import {
  type AccountDeletionPolicy,
  AccountDeletionPolicySchema,
  type AdminRoleDto,
  AdminRoleDtoSchema,
  type AdminRoleListQuery,
  type CaseOpenPaymentResponse,
  CaseOpenPaymentResponseSchema,
  type JobDto,
  JobDtoSchema,
  type RetryJobRequest,
  type AdminCaseTypeDto,
  AdminCaseTypeDtoSchema,
  type AdminOrgDto,
  AdminOrgDtoSchema,
  type AdminOrgListQuery,
  type AdminPaymentDto,
  AdminPaymentDtoSchema,
  type AdminPaymentListQuery,
  type AdminTierDto,
  AdminTierDtoSchema,
  type AdminUserDto,
  AdminUserDtoSchema,
  type AdminUserListQuery,
  type AppVersionGateDto,
  AppVersionGateDtoSchema,
  type AssignCaseRequest,
  type AssignmentResult,
  AssignmentResultSchema,
  type BankDetailsResponse,
  BankDetailsResponseSchema,
  type CancelSubscriptionRequest,
  type CaseNoteDto,
  CaseNoteDtoSchema,
  type ChangePlanRequest,
  type ChangePlanResult,
  ChangePlanResultSchema,
  type CreateCaseNoteRequest,
  type CreateOtaReleaseRequest,
  type CreatePricingDraftRequest,
  type CreateWorkflowDraftRequest,
  type CreditAdjustRequest,
  type CreditLedgerEntryDto,
  CreditLedgerEntryDtoSchema,
  type CreditsSummary,
  CreditsSummarySchema,
  type DashboardKpis,
  DashboardKpisSchema,
  type DashboardQuery,
  type DesignerEarningDto,
  DesignerEarningDtoSchema,
  type DesignerProfileDto,
  DesignerProfileDtoSchema,
  type EarningAdjustmentRequest,
  type EarningsQuery,
  type EarningsSummary,
  EarningsSummarySchema,
  type ErrorEventDto,
  ErrorEventDtoSchema,
  type ErrorGroupDto,
  ErrorGroupDtoSchema,
  type ErrorGroupQuery,
  type HealthSummary,
  HealthSummarySchema,
  type InvoiceDto,
  InvoiceDtoSchema,
  type InvoiceListQuery,
  type JobRunDto,
  JobRunDtoSchema,
  type JobRunQuery,
  type OtaAssetPresignRequest,
  type OtaAssetPresignResponse,
  OtaAssetPresignResponseSchema,
  type OtaReleaseDto,
  OtaReleaseDtoSchema,
  type OtaReleaseListQuery,
  type OtaRollbackRequest,
  type Paginated,
  type PaginationQuery,
  paginated,
  type PaymentDto,
  PaymentDtoSchema,
  type PermissionDto,
  PermissionDtoSchema,
  type PlanDto,
  PlanDtoSchema,
  type PublicCatalogDto,
  PublicCatalogDtoSchema,
  type PublicPlanDto,
  PublicPlanDtoSchema,
  type PricingPreviewRequest,
  type PricingPreviewResponse,
  PricingPreviewResponseSchema,
  type PricingRuleSetDto,
  PricingRuleSetDtoSchema,
  type ProofUploadRequest,
  type ProofUploadResponse,
  ProofUploadResponseSchema,
  type PutAppVersionGateRequest,
  type PutMembershipRequest,
  type QcCaseView,
  QcCaseViewSchema,
  type QcChecklistItem,
  QcChecklistSchema,
  type QcReviewRequest,
  type QueueItem,
  QueueItemSchema,
  type QueueQuery,
  type RefundDto,
  RefundDtoSchema,
  type RefundRequest,
  type RoleDto,
  RoleDtoSchema,
  type SubmitBankTransferRequest,
  type SubscribeRequest,
  type SubscriptionDto,
  SubscriptionDtoSchema,
  type ToggleRequest,
  type UnassignCaseRequest,
  type UpdateAdminOrgRequest,
  type UpdateAdminUserRequest,
  type UpdatePricingDraftRequest,
  type UpdateWorkflowDraftRequest,
  type UpsertCaseTypeRequest,
  type UpsertDesignerProfileRequest,
  type UpsertPlanRequest,
  type UpsertRoleRequest,
  type UpsertTierRequest,
  type VerifyBankTransferRequest,
  type VersionCheckQuery,
  type VersionCheckResult,
  VersionCheckResultSchema,
  type WorkflowDto,
  WorkflowDtoSchema,
  type WorkflowValidation,
  WorkflowValidationSchema,
} from '@dd/shared';
import { z } from 'zod';
import type { HttpClient, RequestOptions } from './client';

const enc = encodeURIComponent;
type Query = NonNullable<RequestOptions<unknown>['query']>;

/** Arrays -> comma lists (the API's csv params), Dates -> ISO. */
function qs(input: object = {}): Query {
  const out: Query = {};
  for (const [k, v] of Object.entries(input)) {
    if (v === undefined || v === null) continue;
    out[k] = Array.isArray(v)
      ? v.join(',')
      : v instanceof Date
        ? v.toISOString()
        : (v as string | number | boolean);
  }
  return out;
}

const pdf = { responseType: 'arrayBuffer' as const };

export interface RuleSetQuery {
  code?: string;
  currency?: string;
  status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
}

export function createPhase2Endpoints(http: HttpClient) {
  return {
    /** Case-level designer actions (merged into `cases`). */
    cases: {
      /** Case note; INTERNAL needs case.note.internal (staff). Returns the case's visible notes. */
      addNote: (id: string, body: CreateCaseNoteRequest) =>
        http.request<CaseNoteDto[]>('POST', `/v1/cases/${enc(id)}/notes`, {
          body,
          schema: z.array(CaseNoteDtoSchema),
        }),
      /** Staff assign/reassign; omit designerUserId to auto-assign by the configured strategy. */
      /** The unfinished payment for the case (resume a bank transfer); openPayment null when none. */
      payment: (id: string) =>
        http.request<CaseOpenPaymentResponse>('GET', `/v1/cases/${enc(id)}/payment`, {
          schema: CaseOpenPaymentResponseSchema,
        }),
      assign: (id: string, body: AssignCaseRequest = {}) =>
        http.request<AssignmentResult>('POST', `/v1/cases/${enc(id)}/assign`, {
          body,
          schema: AssignmentResultSchema,
        }),
      unassign: (id: string, body: UnassignCaseRequest) =>
        http.request<AssignmentResult>('POST', `/v1/cases/${enc(id)}/unassign`, {
          body,
          schema: AssignmentResultSchema,
        }),
    },

    designer: {
      /** The case type's QC checklist, for the assigned designer's self-check. */
      selfCheck: (caseId: string) =>
        http.request<QcChecklistItem[]>('GET', `/v1/designer/cases/${enc(caseId)}/self-check`, {
          schema: QcChecklistSchema,
        }),
      /** SLA-risk ordered, de-identified. scope: mine | unassigned | all (staff). */
      queue: (query: QueueQuery = {}) =>
        http.request<Paginated<QueueItem>>('GET', '/v1/designer/queue', {
          query: qs(query),
          schema: paginated(QueueItemSchema),
        }),
      me: () =>
        http.request<DesignerProfileDto>('GET', '/v1/designer/me', {
          schema: DesignerProfileDtoSchema,
        }),
      earnings: (query: EarningsQuery = {}) =>
        http.request<EarningsSummary>('GET', '/v1/designer/earnings', {
          query: qs(query),
          schema: EarningsSummarySchema,
        }),
      /** 409 if someone else took it first; 412 when over capacity / missing skill. */
      /** Assign me the next best case (skill + capacity + SLA risk). null when nothing is claimable (204). */
      next: async (): Promise<AssignmentResult | null> =>
        (await http.request<AssignmentResult | undefined>('POST', '/v1/designer/queue/next', {
          schema: AssignmentResultSchema.optional(),
        })) ?? null,
      claim: (caseId: string) =>
        http.request<AssignmentResult>('POST', `/v1/designer/cases/${enc(caseId)}/claim`, {
          schema: AssignmentResultSchema,
        }),
    },

    qc: {
      queue: (query: QueueQuery = {}) =>
        http.request<Paginated<QueueItem>>('GET', '/v1/qc/queue', {
          query: qs(query),
          schema: paginated(QueueItemSchema),
        }),
      get: (caseId: string) =>
        http.request<QcCaseView>('GET', `/v1/qc/cases/${enc(caseId)}`, {
          schema: QcCaseViewSchema,
        }),
      claim: (caseId: string) =>
        http.request<QcCaseView>('POST', `/v1/qc/cases/${enc(caseId)}/claim`, {
          schema: QcCaseViewSchema,
        }),
      /** PASS -> preview; FAIL -> back to IN_DESIGN with an INTERNAL note + reasons. */
      review: (caseId: string, body: QcReviewRequest) =>
        http.request<QcCaseView>('POST', `/v1/qc/cases/${enc(caseId)}/review`, {
          body,
          schema: QcCaseViewSchema,
        }),
    },

    /** Unauthenticated endpoints (no bearer, no refresh) for marketing pages. */
    publicApi: {
      /** Active public plans, priced in `currency` when the plan offers it. Rate-limited per IP. */
      plans: (currency?: string) =>
        http.request<PublicPlanDto[]>('GET', '/v1/public/plans', {
          anonymous: true,
          query: { currency },
          schema: z.array(PublicPlanDtoSchema),
        }),
      /** Enabled case types + tiers with list prices in `currency` (public pricing / service pages). */
      catalog: (currency?: string) =>
        http.request<PublicCatalogDto>('GET', '/v1/public/catalog', {
          anonymous: true,
          query: { currency },
          schema: PublicCatalogDtoSchema,
        }),
      /** Grace period + retention facts for the public /delete-account page. */
      accountDeletionPolicy: () =>
        http.request<AccountDeletionPolicy>('GET', '/v1/public/account-deletion', {
          anonymous: true,
          schema: AccountDeletionPolicySchema,
        }),
    },

    billing: {
      plans: () => http.request<PlanDto[]>('GET', '/v1/plans', { schema: z.array(PlanDtoSchema) }),
      /** JSON `null` when the org has no subscription (an empty body from older servers also maps to null). */
      subscription: async (): Promise<SubscriptionDto | null> =>
        (await http.request<SubscriptionDto | null | undefined>('GET', '/v1/subscription', {
          schema: SubscriptionDtoSchema.nullable(),
        })) ?? null,
      /** Starts PENDING with `pendingPayment` (free plans activate at once). */
      subscribe: (body: SubscribeRequest) =>
        http.request<SubscriptionDto>('POST', '/v1/subscription', {
          body,
          schema: SubscriptionDtoSchema,
        }),
      changePlan: (body: ChangePlanRequest) =>
        http.request<ChangePlanResult>('POST', '/v1/subscription/change', {
          body,
          schema: ChangePlanResultSchema,
        }),
      cancel: (body: CancelSubscriptionRequest = {}) =>
        http.request<SubscriptionDto>('POST', '/v1/subscription/cancel', {
          body,
          schema: SubscriptionDtoSchema,
        }),
      credits: (query: Partial<PaginationQuery> = {}) =>
        http.request<CreditsSummary>('GET', '/v1/credits', {
          query: qs(query),
          schema: CreditsSummarySchema,
        }),
      invoices: (query: Partial<PaginationQuery> = {}) =>
        http.request<Paginated<InvoiceDto>>('GET', '/v1/invoices', {
          query: qs(query),
          schema: paginated(InvoiceDtoSchema),
        }),
      invoice: (id: string) =>
        http.request<InvoiceDto>('GET', `/v1/invoices/${enc(id)}`, { schema: InvoiceDtoSchema }),
      /** application/pdf bytes. */
      invoicePdf: (id: string) =>
        http.request<ArrayBuffer>('GET', `/v1/invoices/${enc(id)}/pdf`, pdf),
      /** application/pdf bytes. */
      receiptPdf: (paymentId: string) =>
        http.request<ArrayBuffer>('GET', `/v1/payments/${enc(paymentId)}/receipt`, pdf),
    },

    /** Bank transfer steps (merged into `payments`). */
    payments: {
      bankDetails: (id: string) =>
        http.request<BankDetailsResponse>('GET', `/v1/payments/${enc(id)}/bank-details`, {
          schema: BankDetailsResponseSchema,
        }),
      /** PUT the file to uploadUrl with `headers`, then pass proofKey to submitBankTransfer. */
      proofUpload: (id: string, body: ProofUploadRequest) =>
        http.request<ProofUploadResponse>('POST', `/v1/payments/${enc(id)}/proof-upload`, {
          body,
          schema: ProofUploadResponseSchema,
        }),
      /** UTR + optional proof -> VERIFYING; 409 when the UTR was used before. */
      submitBankTransfer: (id: string, body: SubmitBankTransferRequest) =>
        http.request<PaymentDto>('POST', `/v1/payments/${enc(id)}/bank-transfer`, {
          body,
          schema: PaymentDtoSchema,
        }),
    },

    app: {
      /** Public native version gate (status ok | soft | force) + OTA info. */
      versionCheck: (query: VersionCheckQuery) =>
        http.request<VersionCheckResult>('GET', '/v1/app/version-check', {
          query: qs(query),
          anonymous: true,
          schema: VersionCheckResultSchema,
        }),
    },

    /** Merged into `admin`. */
    admin: {
      // designers + earnings
      designers: () =>
        http.request<DesignerProfileDto[]>('GET', '/v1/admin/designers', {
          schema: z.array(DesignerProfileDtoSchema),
        }),
      designer: (userId: string) =>
        http.request<DesignerProfileDto>('GET', `/v1/admin/designers/${enc(userId)}`, {
          schema: DesignerProfileDtoSchema,
        }),
      putDesigner: (userId: string, body: UpsertDesignerProfileRequest) =>
        http.request<DesignerProfileDto>('PUT', `/v1/admin/designers/${enc(userId)}`, {
          body,
          schema: DesignerProfileDtoSchema,
        }),
      designerEarnings: (query: EarningsQuery = {}) =>
        http.request<EarningsSummary>('GET', '/v1/admin/designer-earnings', {
          query: qs(query),
          schema: EarningsSummarySchema,
        }),
      adjustEarnings: (body: EarningAdjustmentRequest) =>
        http.request<DesignerEarningDto>('POST', '/v1/admin/designer-earnings/adjustments', {
          body,
          schema: DesignerEarningDtoSchema,
        }),
      markEarningsPaid: (ids: string[]) =>
        http.request<{ updated: number }>('POST', '/v1/admin/designer-earnings/mark-paid', {
          body: { ids },
        }),

      // payments
      payments: (query: AdminPaymentListQuery = {}) =>
        http.request<Paginated<AdminPaymentDto>>('GET', '/v1/admin/payments', {
          query: qs(query),
          schema: paginated(AdminPaymentDtoSchema),
        }),
      payment: (id: string) =>
        http.request<AdminPaymentDto>('GET', `/v1/admin/payments/${enc(id)}`, {
          schema: AdminPaymentDtoSchema,
        }),
      /** VERIFY (amount must match unless force + reason) or REJECT (reason required). */
      verifyPayment: (id: string, body: VerifyBankTransferRequest) =>
        http.request<AdminPaymentDto>('POST', `/v1/admin/payments/${enc(id)}/verify`, {
          body,
          schema: AdminPaymentDtoSchema,
        }),
      refund: (paymentId: string, body: RefundRequest) =>
        http.request<RefundDto>('POST', `/v1/admin/payments/${enc(paymentId)}/refunds`, {
          body,
          schema: RefundDtoSchema,
        }),
      recoverOrphans: () =>
        http.request<Record<string, unknown>>('POST', '/v1/admin/payments/recover-orphans'),
      receiptPdf: (paymentId: string) =>
        http.request<ArrayBuffer>('GET', `/v1/admin/payments/${enc(paymentId)}/receipt`, pdf),

      // plans, subscriptions, credits, invoices
      plans: () =>
        http.request<PlanDto[]>('GET', '/v1/admin/plans', { schema: z.array(PlanDtoSchema) }),
      createPlan: (body: UpsertPlanRequest) =>
        http.request<PlanDto>('POST', '/v1/admin/plans', { body, schema: PlanDtoSchema }),
      /** Versioned when the plan has subscribers. */
      updatePlan: (code: string, body: UpsertPlanRequest) =>
        http.request<PlanDto>('PUT', `/v1/admin/plans/${enc(code)}`, {
          body,
          schema: PlanDtoSchema,
        }),
      subscriptions: (organizationId?: string) =>
        http.request<SubscriptionDto[]>('GET', '/v1/admin/subscriptions', {
          query: qs({ organizationId }),
          schema: z.array(SubscriptionDtoSchema),
        }),
      renewDue: () =>
        http.request<Record<string, number>>('POST', '/v1/admin/subscriptions/renew-due'),
      orgCredits: (orgId: string, query: Partial<PaginationQuery> = {}) =>
        http.request<CreditsSummary>('GET', `/v1/admin/orgs/${enc(orgId)}/credits`, {
          query: qs(query),
          schema: CreditsSummarySchema,
        }),
      adjustCredits: (orgId: string, body: CreditAdjustRequest) =>
        http.request<CreditLedgerEntryDto>('POST', `/v1/admin/orgs/${enc(orgId)}/credits/adjust`, {
          body,
          schema: CreditLedgerEntryDtoSchema,
        }),
      invoices: (query: InvoiceListQuery = {}) =>
        http.request<Paginated<InvoiceDto>>('GET', '/v1/admin/invoices', {
          query: qs(query),
          schema: paginated(InvoiceDtoSchema),
        }),
      invoice: (id: string) =>
        http.request<InvoiceDto>('GET', `/v1/admin/invoices/${enc(id)}`, {
          schema: InvoiceDtoSchema,
        }),
      invoicePdf: (id: string) =>
        http.request<ArrayBuffer>('GET', `/v1/admin/invoices/${enc(id)}/pdf`, pdf),

      // catalogue
      caseTypes: () =>
        http.request<AdminCaseTypeDto[]>('GET', '/v1/admin/case-types', {
          schema: z.array(AdminCaseTypeDtoSchema),
        }),
      caseType: (code: string) =>
        http.request<AdminCaseTypeDto>('GET', `/v1/admin/case-types/${enc(code)}`, {
          schema: AdminCaseTypeDtoSchema,
        }),
      createCaseType: (body: UpsertCaseTypeRequest) =>
        http.request<AdminCaseTypeDto>('POST', '/v1/admin/case-types', {
          body,
          schema: AdminCaseTypeDtoSchema,
        }),
      updateCaseType: (code: string, body: UpsertCaseTypeRequest) =>
        http.request<AdminCaseTypeDto>('PUT', `/v1/admin/case-types/${enc(code)}`, {
          body,
          schema: AdminCaseTypeDtoSchema,
        }),
      toggleCaseType: (code: string, body: ToggleRequest) =>
        http.request<AdminCaseTypeDto>('POST', `/v1/admin/case-types/${enc(code)}/toggle`, {
          body,
          schema: AdminCaseTypeDtoSchema,
        }),
      tiers: () =>
        http.request<AdminTierDto[]>('GET', '/v1/admin/tiers', {
          schema: z.array(AdminTierDtoSchema),
        }),
      createTier: (body: UpsertTierRequest) =>
        http.request<AdminTierDto>('POST', '/v1/admin/tiers', { body, schema: AdminTierDtoSchema }),
      updateTier: (code: string, body: UpsertTierRequest) =>
        http.request<AdminTierDto>('PUT', `/v1/admin/tiers/${enc(code)}`, {
          body,
          schema: AdminTierDtoSchema,
        }),
      toggleTier: (code: string, body: ToggleRequest) =>
        http.request<AdminTierDto>('POST', `/v1/admin/tiers/${enc(code)}/toggle`, {
          body,
          schema: AdminTierDtoSchema,
        }),

      // pricing rule sets
      ruleSets: (query: RuleSetQuery = {}) =>
        http.request<PricingRuleSetDto[]>('GET', '/v1/admin/pricing/rule-sets', {
          query: qs(query),
          schema: z.array(PricingRuleSetDtoSchema),
        }),
      ruleSet: (id: string) =>
        http.request<PricingRuleSetDto>('GET', `/v1/admin/pricing/rule-sets/${enc(id)}`, {
          schema: PricingRuleSetDtoSchema,
        }),
      createRuleSetDraft: (body: CreatePricingDraftRequest) =>
        http.request<PricingRuleSetDto>('POST', '/v1/admin/pricing/rule-sets', {
          body,
          schema: PricingRuleSetDtoSchema,
        }),
      updateRuleSetDraft: (id: string, body: UpdatePricingDraftRequest) =>
        http.request<PricingRuleSetDto>('PUT', `/v1/admin/pricing/rule-sets/${enc(id)}`, {
          body,
          schema: PricingRuleSetDtoSchema,
        }),
      previewRuleSet: (id: string, body: PricingPreviewRequest) =>
        http.request<PricingPreviewResponse>(
          'POST',
          `/v1/admin/pricing/rule-sets/${enc(id)}/preview`,
          { body, schema: PricingPreviewResponseSchema },
        ),
      publishRuleSet: (id: string, reason?: string) =>
        http.request<PricingRuleSetDto>('POST', `/v1/admin/pricing/rule-sets/${enc(id)}/publish`, {
          body: { reason },
          schema: PricingRuleSetDtoSchema,
        }),
      archiveRuleSet: (id: string, reason?: string) =>
        http.request<PricingRuleSetDto>('POST', `/v1/admin/pricing/rule-sets/${enc(id)}/archive`, {
          body: { reason },
          schema: PricingRuleSetDtoSchema,
        }),

      // workflows
      workflows: () =>
        http.request<WorkflowDto[]>('GET', '/v1/admin/workflows', {
          schema: z.array(WorkflowDtoSchema),
        }),
      workflow: (id: string) =>
        http.request<WorkflowDto>('GET', `/v1/admin/workflows/${enc(id)}`, {
          schema: WorkflowDtoSchema,
        }),
      createWorkflowDraft: (body: CreateWorkflowDraftRequest) =>
        http.request<WorkflowDto>('POST', '/v1/admin/workflows', {
          body,
          schema: WorkflowDtoSchema,
        }),
      updateWorkflowDraft: (id: string, body: UpdateWorkflowDraftRequest) =>
        http.request<WorkflowDto>('PUT', `/v1/admin/workflows/${enc(id)}`, {
          body,
          schema: WorkflowDtoSchema,
        }),
      validateWorkflow: (id: string) =>
        http.request<WorkflowValidation>('POST', `/v1/admin/workflows/${enc(id)}/validate`, {
          schema: WorkflowValidationSchema,
        }),
      /** 422 with the validation errors when invalid. */
      publishWorkflow: (id: string, reason?: string) =>
        http.request<WorkflowDto>('POST', `/v1/admin/workflows/${enc(id)}/publish`, {
          body: { reason },
          schema: WorkflowDtoSchema,
        }),

      // people + roles
      users: (query: AdminUserListQuery = {}) =>
        http.request<Paginated<AdminUserDto>>('GET', '/v1/admin/users', {
          query: qs(query),
          schema: paginated(AdminUserDtoSchema),
        }),
      user: (id: string) =>
        http.request<AdminUserDto>('GET', `/v1/admin/users/${enc(id)}`, {
          schema: AdminUserDtoSchema,
        }),
      updateUser: (id: string, body: UpdateAdminUserRequest) =>
        http.request<AdminUserDto>('PATCH', `/v1/admin/users/${enc(id)}`, {
          body,
          schema: AdminUserDtoSchema,
        }),
      putMembership: (userId: string, body: PutMembershipRequest) =>
        http.request<AdminUserDto>('PUT', `/v1/admin/users/${enc(userId)}/memberships`, {
          body,
          schema: AdminUserDtoSchema,
        }),
      orgs: (query: AdminOrgListQuery = {}) =>
        http.request<Paginated<AdminOrgDto>>('GET', '/v1/admin/orgs', {
          query: qs(query),
          schema: paginated(AdminOrgDtoSchema),
        }),
      updateOrg: (orgId: string, body: UpdateAdminOrgRequest) =>
        http.request<AdminOrgDto>('PATCH', `/v1/admin/orgs/${enc(orgId)}`, {
          body,
          schema: AdminOrgDtoSchema,
        }),
      /** All roles with permission codes, limits and member counts. */
      roles: (query: AdminRoleListQuery = {}) =>
        http.request<AdminRoleDto[]>('GET', '/v1/admin/roles', {
          query: qs(query),
          schema: z.array(AdminRoleDtoSchema),
        }),
      permissions: () =>
        http.request<PermissionDto[]>('GET', '/v1/admin/permissions', {
          schema: z.array(PermissionDtoSchema),
        }),
      putRole: (code: string, body: UpsertRoleRequest) =>
        http.request<RoleDto>('PUT', `/v1/admin/roles/${enc(code)}`, {
          body,
          schema: RoleDtoSchema,
        }),

      // monitoring + dashboard
      errorGroups: (query: ErrorGroupQuery = {}) =>
        http.request<ErrorGroupDto[]>('GET', '/v1/admin/monitoring/errors', {
          query: qs(query),
          schema: z.array(ErrorGroupDtoSchema),
        }),
      errorEvents: (fingerprint: string) =>
        http.request<ErrorEventDto[]>('GET', `/v1/admin/monitoring/errors/${enc(fingerprint)}`, {
          schema: z.array(ErrorEventDtoSchema),
        }),
      jobRuns: (query: JobRunQuery = {}) =>
        http.request<Paginated<JobRunDto>>('GET', '/v1/admin/monitoring/job-runs', {
          query: qs(query),
          schema: paginated(JobRunDtoSchema),
        }),
      /** Requeue a FAILED / DEAD job now (monitoring.manage; audited with the reason). */
      retryJob: (id: string, body: RetryJobRequest) =>
        http.request<JobDto>('POST', `/v1/admin/monitoring/jobs/${enc(id)}/retry`, {
          body,
          schema: JobDtoSchema,
        }),
      health: () =>
        http.request<HealthSummary>('GET', '/v1/admin/monitoring/health', {
          schema: HealthSummarySchema,
        }),
      dashboard: (query: DashboardQuery = {}) =>
        http.request<DashboardKpis>('GET', '/v1/admin/dashboard', {
          query: qs(query),
          schema: DashboardKpisSchema,
        }),

      // native version gate + OTA
      appVersions: () =>
        http.request<AppVersionGateDto[]>('GET', '/v1/admin/app-versions', {
          schema: z.array(AppVersionGateDtoSchema),
        }),
      putAppVersion: (platform: 'ios' | 'android', body: PutAppVersionGateRequest) =>
        http.request<AppVersionGateDto>('PUT', `/v1/admin/app-versions/${enc(platform)}`, {
          body,
          schema: AppVersionGateDtoSchema,
        }),
      otaReleases: (query: OtaReleaseListQuery = {}) =>
        http.request<OtaReleaseDto[]>('GET', '/v1/admin/ota/releases', {
          query: qs(query),
          schema: z.array(OtaReleaseDtoSchema),
        }),
      presignOtaAssets: (body: OtaAssetPresignRequest) =>
        http.request<OtaAssetPresignResponse>('POST', '/v1/admin/ota/assets/presign', {
          body,
          schema: OtaAssetPresignResponseSchema,
        }),
      createOtaRelease: (body: CreateOtaReleaseRequest) =>
        http.request<OtaReleaseDto>('POST', '/v1/admin/ota/releases', {
          body,
          schema: OtaReleaseDtoSchema,
        }),
      /** Publish a draft at rolloutPercent. */
      rolloutOtaRelease: (id: string, rolloutPercent: number, reason?: string) =>
        http.request<OtaReleaseDto>('POST', `/v1/admin/ota/releases/${enc(id)}/rollout`, {
          body: { rolloutPercent, reason },
          schema: OtaReleaseDtoSchema,
        }),
      /** Change the percent of a published release. */
      setOtaPercent: (id: string, rolloutPercent: number, reason?: string) =>
        http.request<OtaReleaseDto>('POST', `/v1/admin/ota/releases/${enc(id)}/percent`, {
          body: { rolloutPercent, reason },
          schema: OtaReleaseDtoSchema,
        }),
      /** null when there was no earlier update to restore. */
      rollbackOta: (body: OtaRollbackRequest) =>
        http.request<OtaReleaseDto | null>('POST', '/v1/admin/ota/rollback', {
          body,
          schema: OtaReleaseDtoSchema.nullable(),
        }),
    },
  };
}
