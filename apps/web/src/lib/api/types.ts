/**
 * The web app codes against the Phase 2 contracts in @dd/shared (designers,
 * admin-ops, billing, ota schemas). Only UI-local shapes live here.
 */
export type {
  AdminCaseTypeDto,
  AdminOrgDto,
  AdminPaymentDto,
  AdminTierDto,
  AdminUserDto,
  AppVersionGateDto,
  CaseNoteDto,
  DashboardKpis,
  DesignerEarningDto,
  DesignerProfileDto,
  EarningsSummary,
  ErrorGroupDto,
  HealthSummary,
  InvoiceDto,
  JobRunDto,
  OtaReleaseDto,
  PermissionDto,
  PlanDto,
  PricingPreviewResponse,
  PricingRuleDto,
  PricingRuleInput,
  PricingRuleSetDto,
  QcCaseView,
  QcChecklistItem,
  QcReviewRequest,
  QueueItem,
  RoleDto,
  SlaRisk,
  WorkflowDto,
  WorkflowValidation,
} from '@dd/shared';

/** UI risk bucket (lower case for styling). */
export type Risk = 'on_track' | 'at_risk' | 'breached' | 'paused' | 'none';

/** Health row composed from /v1/health + the admin health summary. */
export interface HealthComponent {
  name: string;
  status: 'ok' | 'degraded' | 'down';
  detail: string;
}
