/** API surface (Phase 1 + Phase 2 groups from endpoints-phase2). Paths are versioned under /v1. */
import {
  type AddIdentifierRequest,
  type AddIdentifierResponse,
  AddIdentifierResponseSchema,
  type ApproveRequest,
  type AuditLogDto,
  AuditLogDtoSchema,
  type AuditLogQuery,
  type AuthChannelsResponse,
  AuthChannelsResponseSchema,
  type CaseBundleResponse,
  CaseBundleResponseSchema,
  type DesignHtmlLinkResponse,
  DesignHtmlLinkResponseSchema,
  type DraftHistory,
  DraftHistorySchema,
  type CaseDetail,
  CaseDetailSchema,
  type CaseFileDto,
  CaseFileDtoSchema,
  type CaseListQuery,
  type CaseSummary,
  CaseSummarySchema,
  type CaseTransitionRequest,
  type CaseTypeDto,
  CaseTypeDtoSchema,
  type CompleteUploadRequest,
  type ConfirmPaymentRequest,
  type CreateCaseRequest,
  type CreateIntakeRequest,
  type CreateDesignVersionRequest,
  type CreateOrderRequest,
  type CreateOrderResponse,
  CreateOrderResponseSchema,
  type CreateOrganizationRequest,
  type CreatePaymentRequest,
  type DesignVersionDetail,
  DesignVersionDetailSchema,
  type DownloadLinkResponse,
  DownloadLinkResponseSchema,
  type HealthResponse,
  HealthResponseSchema,
  type InviteMemberRequest,
  type InviteMemberResponse,
  InviteMemberResponseSchema,
  type LogoutRequest,
  type MarkReadRequest,
  type Me,
  type MemberDto,
  MemberDtoSchema,
  type MembersResponse,
  MembersResponseSchema,
  MeSchema,
  type ModuleDto,
  ModuleDtoSchema,
  type NotificationDto,
  NotificationDtoSchema,
  type NotificationListQuery,
  type NotificationTemplateDto,
  NotificationTemplateDtoSchema,
  type Organization,
  OrganizationSchema,
  type OtpSendRequest,
  type OtpSendResponse,
  OtpSendResponseSchema,
  type OtpVerifyRequest,
  type OtpVerifyResponse,
  OtpVerifyResponseSchema,
  type Paginated,
  paginated,
  type PaymentDto,
  PaymentDtoSchema,
  type PresignPartsRequest,
  type PresignUploadRequest,
  type PresignUploadResponse,
  PresignUploadResponseSchema,
  type IntakeLimits,
  IntakeLimitsSchema,
  type PutNotificationTemplateRequest,
  type PutSettingRequest,
  type QuoteRequest,
  type QuoteResponse,
  QuoteResponseSchema,
  type ReferenceItemDto,
  ReferenceItemDtoSchema,
  type RefreshRequest,
  type RegisterPushDeviceRequest,
  type RequestChangesRequest,
  type RoleDto,
  RoleDtoSchema,
  type ScopeType,
  type SettingDto,
  SettingDtoSchema,
  type SettingsQuery,
  type SubmitCaseRequest,
  type TierDto,
  TierDtoSchema,
  type TokenPair,
  TokenPairSchema,
  type UpdateCaseRequest,
  type UpdateMeRequest,
  type UpdateOrganizationRequest,
  type VerifyIdentifierRequest,
} from '@dd/shared';
import {
  type AlertEvaluation,
  AlertEvaluationSchema,
  type AlertEventDto,
  AlertEventDtoSchema,
  type AlertRuleDto,
  AlertRuleDtoSchema,
  type ConsentsResponse,
  ConsentsResponseSchema,
  type CreateDeletionRequest,
  type DataExportDto,
  DataExportDtoSchema,
  type DeletionStatus,
  DeletionStatusSchema,
  type LatestDataExportResponse,
  LatestDataExportResponseSchema,
  type RecordConsentsRequest,
  type UpdateAlertRuleRequest,
} from '@dd/shared';
import { z } from 'zod';
import type { HttpClient } from './client';
import { createPhase2Endpoints } from './endpoints-phase2';
import { createPaymentsMessagingEndpoints } from './endpoints-phase4-payments-messaging';
import { createIntegrationsAiEndpoints } from './endpoints-phase4-integrations-ai';
import { createReportsEndpoints } from './endpoints-phase4-reports';
import { createAnalyticsEndpoints } from './endpoints-analytics';
import { createChatEndpoints } from './endpoints-chat';
import { createTrustedDeviceEndpoints } from './endpoints-trusted-devices';

const enc = encodeURIComponent;

export interface ClientErrorEvent {
  message: string;
  stack?: string;
  fatal?: boolean;
  at?: string;
  platform?: string;
  appVersion?: string;
  context?: Record<string, unknown>;
}

export interface PresignedPartsResponse {
  parts: PresignUploadResponse['parts'];
  expiresAt: string;
}

export function createEndpoints(http: HttpClient) {
  const p2 = createPhase2Endpoints(http);
  const p4pm = createPaymentsMessagingEndpoints(http);
  const p4ai = createIntegrationsAiEndpoints(http);
  const p4rep = createReportsEndpoints(http);
  const ev = createAnalyticsEndpoints(http);
  const chat = createChatEndpoints(http);
  const devices = createTrustedDeviceEndpoints(http);
  return {
    events: ev.events,
    analytics: ev.analytics,
    chat: chat.chat,
    adminChats: chat.adminChats,
    reports: p4rep.reports,
    statements: p4rep.statements,
    designer: { ...p2.designer, ...p4ai.designer },
    integrations: p4ai.integrations,
    scanQuality: p4ai.scanQuality,
    qc: p2.qc,
    billing: { ...p2.billing, ...p4pm.billing },
    devTools: p4pm.devTools,
    publicApi: p2.publicApi,
    app: { ...p2.app, ...devices.app },

    health: () =>
      http.request<HealthResponse>('GET', '/v1/health', {
        anonymous: true,
        schema: HealthResponseSchema,
      }),

    auth: {
      /** Login channels for a country (IN: SMS + email; elsewhere email). */
      channels: (countryCode?: string) =>
        http.request<AuthChannelsResponse>('GET', '/v1/auth/channels', {
          query: { countryCode },
          anonymous: true,
          schema: AuthChannelsResponseSchema,
        }),
      /** In local development the response carries `devCode`. */
      sendOtp: (body: OtpSendRequest) =>
        http.request<OtpSendResponse>('POST', '/v1/auth/otp/send', {
          body,
          anonymous: true,
          schema: OtpSendResponseSchema,
        }),
      resendOtp: (challengeId: string) =>
        http.request<OtpSendResponse>('POST', '/v1/auth/otp/resend', {
          body: { challengeId },
          anonymous: true,
          schema: OtpSendResponseSchema,
        }),
      verifyOtp: (body: OtpVerifyRequest) =>
        http.request<OtpVerifyResponse>('POST', '/v1/auth/otp/verify', {
          body,
          anonymous: true,
          schema: OtpVerifyResponseSchema,
        }),
      refresh: (body: RefreshRequest) =>
        http.request<TokenPair>('POST', '/v1/auth/refresh', {
          body,
          anonymous: true,
          schema: TokenPairSchema,
        }),
      logout: (body: LogoutRequest = { allDevices: false }) =>
        http.request<void>('POST', '/v1/auth/logout', { body }),
    },

    me: {
      get: () => http.request<Me>('GET', '/v1/me', { schema: MeSchema }),
      update: (body: UpdateMeRequest) =>
        http.request<Me>('PATCH', '/v1/me', { body, schema: MeSchema }),
      /** Step 1 of adding/changing a phone or email: OTPs go to the new AND the current identifier. */
      addIdentifier: (body: AddIdentifierRequest) =>
        http.request<AddIdentifierResponse>('POST', '/v1/me/identifiers', {
          body,
          schema: AddIdentifierResponseSchema,
        }),
      /** Step 2: both codes. 409 IDENTIFIER_TAKEN when verified on another account. */
      verifyIdentifier: (body: VerifyIdentifierRequest) =>
        http.request<Me>('POST', '/v1/me/identifiers/verify', { body, schema: MeSchema }),
      registerPushDevice: (body: RegisterPushDeviceRequest) =>
        http.request<void>('POST', '/v1/me/push-devices', { body }),
      unregisterPushDevice: (token: string) =>
        http.request<void>('DELETE', `/v1/me/push-devices/${enc(token)}`),

      // ── Data rights (Phase 3) ──
      /** Schedule account deletion after the grace period. 409 CONFLICT (details.code LAST_OWNER) unless ownership is transferred. */
      requestDeletion: (body: CreateDeletionRequest = {}) =>
        http.request<DeletionStatus>('POST', '/v1/me/deletion-request', {
          body,
          schema: DeletionStatusSchema,
        }),
      /** Cancel a pending deletion (404 when there is none). */
      cancelDeletion: () =>
        http.request<DeletionStatus>('POST', '/v1/me/deletion-request/cancel', {
          schema: DeletionStatusSchema,
        }),
      deletionStatus: () =>
        http.request<DeletionStatus>('GET', '/v1/me/deletion-request', {
          schema: DeletionStatusSchema,
        }),
      /** Start an async personal-data export (ZIP). Poll exportStatus(id) until READY → downloadUrl. */
      exportData: () =>
        http.request<DataExportDto>('POST', '/v1/me/export', { schema: DataExportDtoSchema }),
      /** One export by id, or the latest ({ export: null } when none) without an id. */
      exportStatus: (id: string) =>
        http.request<DataExportDto>('GET', `/v1/me/export/${enc(id)}`, {
          schema: DataExportDtoSchema,
        }),
      latestExport: () =>
        http.request<LatestDataExportResponse>('GET', '/v1/me/export', {
          schema: LatestDataExportResponseSchema,
        }),
      /** Record consents (append-only): terms/privacy version accepted, marketing opt-in/out. */
      consents: (body: RecordConsentsRequest) =>
        http.request<ConsentsResponse>('POST', '/v1/me/consents', {
          body,
          schema: ConsentsResponseSchema,
        }),
      /** Current consent state + required policy versions (needsAcceptance). */
      getConsents: () =>
        http.request<ConsentsResponse>('GET', '/v1/me/consents', {
          schema: ConsentsResponseSchema,
        }),
      ...p4pm.me,
    },

    orgs: {
      list: () =>
        http.request<Organization[]>('GET', '/v1/orgs', { schema: z.array(OrganizationSchema) }),
      get: (id: string) =>
        http.request<Organization>('GET', `/v1/orgs/${enc(id)}`, { schema: OrganizationSchema }),
      create: (body: CreateOrganizationRequest) =>
        http.request<Organization>('POST', '/v1/orgs', { body, schema: OrganizationSchema }),
      update: (id: string, body: UpdateOrganizationRequest) =>
        http.request<Organization>('PATCH', `/v1/orgs/${enc(id)}`, {
          body,
          schema: OrganizationSchema,
        }),
      members: (id: string) =>
        http.request<MembersResponse>('GET', `/v1/orgs/${enc(id)}/members`, {
          schema: MembersResponseSchema,
        }),
      /** Invite by phone or email; an existing account is linked immediately (result LINKED). */
      invite: (id: string, body: InviteMemberRequest) =>
        http.request<InviteMemberResponse>('POST', `/v1/orgs/${enc(id)}/invitations`, {
          body,
          schema: InviteMemberResponseSchema,
        }),
      revokeInvitation: (id: string, invitationId: string) =>
        http.request<void>('DELETE', `/v1/orgs/${enc(id)}/invitations/${enc(invitationId)}`),
      updateMember: (id: string, userId: string, roleCode: string) =>
        http.request<MemberDto>('PATCH', `/v1/orgs/${enc(id)}/members/${enc(userId)}`, {
          body: { roleCode },
          schema: MemberDtoSchema,
        }),
      removeMember: (id: string, userId: string) =>
        http.request<void>('DELETE', `/v1/orgs/${enc(id)}/members/${enc(userId)}`),
      roles: (scope: 'ORGANIZATION' | 'PLATFORM' = 'ORGANIZATION') =>
        http.request<RoleDto[]>('GET', '/v1/roles', {
          query: { scope },
          schema: z.array(RoleDtoSchema),
        }),
      /** ORG_TYPE, MATERIAL, MANUFACTURING_METHOD, TOOTH_ROLE, HOLD_REASON, … */
      referenceList: (listCode: string) =>
        http.request<ReferenceItemDto[]>('GET', `/v1/reference-lists/${enc(listCode)}`, {
          schema: z.array(ReferenceItemDtoSchema),
        }),
    },

    catalog: {
      /** Enabled case types with Rx form, file slots and allowed tiers. organizationId is accepted for compatibility (catalogue is global). */
      caseTypes: (organizationId?: string) =>
        http.request<CaseTypeDto[]>('GET', '/v1/case-types', {
          query: { organizationId },
          schema: z.array(CaseTypeDtoSchema),
        }),
      tiers: (organizationId?: string, caseTypeCode?: string) =>
        http.request<TierDto[]>('GET', '/v1/tiers', {
          query: { organizationId, caseTypeCode },
          schema: z.array(TierDtoSchema),
        }),
    },

    quotes: {
      create: (body: QuoteRequest) =>
        http.request<QuoteResponse>('POST', '/v1/quotes', { body, schema: QuoteResponseSchema }),
    },

    orders: {
      /** 1..20 draft cases in one order. Same idempotencyKey => same order back. */
      create: (body: CreateOrderRequest, idempotencyKey?: string) =>
        http.request<CreateOrderResponse>('POST', '/v1/orders', {
          body,
          schema: CreateOrderResponseSchema,
          ...(idempotencyKey ? { idempotencyKey } : {}),
        }),
    },

    cases: {
      /** status may be a comma list, e.g. "PREVIEW_READY,AWAITING_PAYMENT". */
      list: (query: Partial<CaseListQuery> = {}) =>
        http.request<Paginated<CaseSummary>>('GET', '/v1/cases', {
          query,
          schema: paginated(CaseSummarySchema),
        }),
      get: (id: string) =>
        http.request<CaseDetail>('GET', `/v1/cases/${enc(id)}`, { schema: CaseDetailSchema }),
      create: (body: CreateCaseRequest, idempotencyKey?: string) =>
        http.request<CaseDetail>('POST', '/v1/cases', {
          body,
          schema: CaseDetailSchema,
          ...(idempotencyKey ? { idempotencyKey } : {}),
        }),
      /** Upload-first draft (no case type yet); set it later with `update`. */
      intake: (body: CreateIntakeRequest = {}, idempotencyKey?: string) =>
        http.request<CaseDetail>('POST', '/v1/cases/intake', {
          body,
          schema: CaseDetailSchema,
          ...(idempotencyKey ? { idempotencyKey } : {}),
        }),
      update: (id: string, body: UpdateCaseRequest) =>
        http.request<CaseDetail>('PATCH', `/v1/cases/${enc(id)}`, {
          body,
          schema: CaseDetailSchema,
        }),
      remove: (id: string) => http.request<void>('DELETE', `/v1/cases/${enc(id)}`),
      /** 422 if required files are missing; 412 if the price changed since the quote. */
      submit: (id: string, body: SubmitCaseRequest) =>
        http.request<CaseDetail>('POST', `/v1/cases/${enc(id)}/submit`, {
          body,
          schema: CaseDetailSchema,
        }),
      /** Send an ON_HOLD case back for checking after fixing it. */
      resubmit: (id: string) =>
        http.request<CaseDetail>('POST', `/v1/cases/${enc(id)}/resubmit`, {
          schema: CaseDetailSchema,
        }),
      cancel: (id: string, reason?: string) =>
        http.request<CaseDetail>('POST', `/v1/cases/${enc(id)}/cancel`, {
          body: { reason },
          schema: CaseDetailSchema,
        }),
      approve: (id: string, body: ApproveRequest) =>
        http.request<CaseDetail>('POST', `/v1/cases/${enc(id)}/approve`, {
          body,
          schema: CaseDetailSchema,
        }),
      requestChanges: (id: string, body: RequestChangesRequest) =>
        http.request<CaseDetail>('POST', `/v1/cases/${enc(id)}/request-changes`, {
          body,
          schema: CaseDetailSchema,
        }),
      /** Staff/designer status change along the workflow. */
      transition: (id: string, body: CaseTransitionRequest) =>
        http.request<CaseDetail>('POST', `/v1/cases/${enc(id)}/transition`, {
          body,
          schema: CaseDetailSchema,
        }),
      /** Protected preview mesh URL + outputs (locked until paid) + comments. */
      designVersion: (id: string, versionId: string) =>
        http.request<DesignVersionDetail>(
          'GET',
          `/v1/cases/${enc(id)}/design-versions/${enc(versionId)}`,
          { schema: DesignVersionDetailSchema },
        ),
      createDesignVersion: (id: string, body: CreateDesignVersionRequest) =>
        http.request<DesignVersionDetail>('POST', `/v1/cases/${enc(id)}/design-versions`, {
          body,
          schema: DesignVersionDetailSchema,
        }),
      /** LOCAL DEV ONLY (404 in production): pay with the Test provider and get the updated case. */
      testPayment: (id: string, method?: string) =>
        http.request<CaseDetail>('POST', `/v1/cases/${enc(id)}/test-payment`, {
          body: { method },
          schema: CaseDetailSchema,
        }),
      /** Final files with short-lived links; ApiError 402 PAYMENT_REQUIRED until paid. */
      bundle: (id: string) =>
        http.request<CaseBundleResponse>('GET', `/v1/cases/${enc(id)}/bundle`, {
          schema: CaseBundleResponseSchema,
        }),
      /** Review loop: Draft 1…N timeline (files, notes, change requests, approval). */
      drafts: (id: string) =>
        http.request<DraftHistory>('GET', `/v1/cases/${enc(id)}/drafts`, {
          schema: DraftHistorySchema,
        }),
      /** Review loop: signed link to the draft's HTML 3D file (allowed before approval). */
      designHtml: (id: string, versionId: string) =>
        http.request<DesignHtmlLinkResponse>(
          'POST',
          `/v1/cases/${enc(id)}/design-versions/${enc(versionId)}/html`,
          { schema: DesignHtmlLinkResponseSchema },
        ),
      ...p2.cases,
    },

    files: {
      /** New-case upload limits (admin setting files.intake); fall back to DEFAULT_INTAKE_LIMITS offline. */
      intakeLimits: () =>
        http.request<IntakeLimits>('GET', '/v1/files/intake-limits', {
          schema: IntakeLimitsSchema,
        }),
      /** Returns part URLs: PUT each part's bytes, keep the `ETag` response header, then complete(). */
      presign: (body: PresignUploadRequest) =>
        http.request<PresignUploadResponse>('POST', '/v1/files/uploads', {
          body,
          schema: PresignUploadResponseSchema,
        }),
      presignParts: (body: PresignPartsRequest) =>
        http.request<PresignedPartsResponse>(
          'POST',
          `/v1/files/uploads/${enc(body.fileId)}/parts`,
          { body },
        ),
      /** Verifies size + SHA-256 and returns the case file. */
      complete: (body: CompleteUploadRequest) =>
        http.request<CaseFileDto>('POST', `/v1/files/uploads/${enc(body.fileId)}/complete`, {
          body,
          schema: CaseFileDtoSchema,
        }),
      abort: (fileId: string) => http.request<void>('DELETE', `/v1/files/uploads/${enc(fileId)}`),
      /** Remove an input file from a draft / on-hold case. */
      remove: (fileId: string) => http.request<void>('DELETE', `/v1/files/${enc(fileId)}`),
      /** Final design files: ApiError 402 until the case is paid. */
      downloadLink: (fileId: string) =>
        http.request<DownloadLinkResponse>('POST', `/v1/files/${enc(fileId)}/download-link`, {
          schema: DownloadLinkResponseSchema,
        }),
    },

    payments: {
      /** Pay AWAITING_PAYMENT cases; provider defaults to Razorpay when configured, else TEST locally. */
      create: (body: CreatePaymentRequest) =>
        http.request<PaymentDto>('POST', '/v1/payments', { body, schema: PaymentDtoSchema }),
      get: (id: string) =>
        http.request<PaymentDto>('GET', `/v1/payments/${enc(id)}`, { schema: PaymentDtoSchema }),
      /** TEST: marks paid. RAZORPAY: checkout handler fields. BANK_TRANSFER: reference. */
      confirm: (id: string, body: ConfirmPaymentRequest = {}) =>
        http.request<PaymentDto>('POST', `/v1/payments/${enc(id)}/confirm`, {
          body,
          schema: PaymentDtoSchema,
        }),
      ...p2.payments,
      ...p4pm.payments,
    },

    notifications: {
      list: (query: Partial<NotificationListQuery> = {}) =>
        http.request<Paginated<NotificationDto>>('GET', '/v1/notifications', {
          query,
          schema: paginated(NotificationDtoSchema),
        }),
      markRead: (body: MarkReadRequest) =>
        http.request<void>('POST', '/v1/notifications/read', { body }),
      unreadCount: () => http.request<{ count: number }>('GET', '/v1/notifications/unread-count'),
    },

    monitoring: {
      /** Batched client error reports (max 20 per call). Never throws on the server side. */
      reportClientErrors: (events: ClientErrorEvent[]) =>
        http.request<void>('POST', '/v1/client-errors', { body: { events } }),
    },

    admin: {
      settings: (query: Partial<SettingsQuery> = {}) =>
        http.request<SettingDto[]>('GET', '/v1/admin/settings', {
          query,
          schema: z.array(SettingDtoSchema),
        }),
      setting: (key: string, query: Partial<SettingsQuery> = {}) =>
        http.request<SettingDto>('GET', `/v1/admin/settings/${enc(key)}`, {
          query,
          schema: SettingDtoSchema,
        }),
      putSetting: (key: string, body: PutSettingRequest) =>
        http.request<SettingDto>('PUT', `/v1/admin/settings/${enc(key)}`, {
          body,
          schema: SettingDtoSchema,
        }),
      resetSetting: (
        key: string,
        scopeType: ScopeType = 'GLOBAL',
        scopeId = '*',
        reason?: string,
      ) =>
        http.request<void>('DELETE', `/v1/admin/settings/${enc(key)}`, {
          query: { scopeType, scopeId },
          body: reason ? { reason } : undefined,
        }),
      modules: () =>
        http.request<ModuleDto[]>('GET', '/v1/admin/modules', { schema: z.array(ModuleDtoSchema) }),
      toggleModule: (code: string, enabled: boolean, reason?: string) =>
        http.request<ModuleDto>('PUT', `/v1/admin/modules/${enc(code)}`, {
          body: { enabled, reason },
          schema: ModuleDtoSchema,
        }),
      auditLogs: (query: Partial<AuditLogQuery> = {}) =>
        http.request<Paginated<AuditLogDto>>('GET', '/v1/admin/audit-logs', {
          query: {
            ...query,
            from: query.from?.toISOString(),
            to: query.to?.toISOString(),
          },
          schema: paginated(AuditLogDtoSchema),
        }),
      notificationTemplates: () =>
        http.request<NotificationTemplateDto[]>('GET', '/v1/admin/notification-templates', {
          schema: z.array(NotificationTemplateDtoSchema),
        }),
      putNotificationTemplate: (eventCode: string, body: PutNotificationTemplateRequest) =>
        http.request<NotificationTemplateDto>(
          'PUT',
          `/v1/admin/notification-templates/${enc(eventCode)}`,
          { body, schema: NotificationTemplateDtoSchema },
        ),
      alertRules: () =>
        http.request<AlertRuleDto[]>('GET', '/v1/admin/alert-rules', {
          schema: z.array(AlertRuleDtoSchema),
        }),
      updateAlertRule: (code: string, body: UpdateAlertRuleRequest) =>
        http.request<AlertRuleDto>('PUT', `/v1/admin/alert-rules/${enc(code)}`, {
          body,
          schema: AlertRuleDtoSchema,
        }),
      alerts: (limit = 100) =>
        http.request<AlertEventDto[]>('GET', '/v1/admin/alerts', {
          query: { limit },
          schema: z.array(AlertEventDtoSchema),
        }),
      evaluateAlerts: () =>
        http.request<AlertEvaluation>('POST', '/v1/admin/alert-rules/evaluate', {
          schema: AlertEvaluationSchema,
        }),
      ...p2.admin,
      ...devices.admin,
      ...p4ai.admin,
      ...p4pm.admin,
    },
  };
}

export type Endpoints = ReturnType<typeof createEndpoints>;
