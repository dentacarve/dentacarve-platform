import { Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AdminRoleDtoSchema,
  AdminRoleListQuerySchema,
  JobDtoSchema,
  RetryJobRequestSchema,
  AdminCaseTypeDtoSchema,
  AdminOrgDtoSchema,
  AdminOrgListQuerySchema,
  AdminTierDtoSchema,
  AdminUserDtoSchema,
  AdminUserListQuerySchema,
  CreatePricingDraftRequestSchema,
  CreateWorkflowDraftRequestSchema,
  DashboardKpisSchema,
  DashboardQuerySchema,
  ErrorEventDtoSchema,
  ErrorGroupDtoSchema,
  ErrorGroupQuerySchema,
  HealthSummarySchema,
  JobRunDtoSchema,
  JobRunQuerySchema,
  paginated,
  PermissionDtoSchema,
  PricingPreviewRequestSchema,
  PricingPreviewResponseSchema,
  PricingRuleSetDtoSchema,
  PublishRequestSchema,
  PutMembershipRequestSchema,
  RoleDtoSchema,
  ToggleRequestSchema,
  UpdateAdminOrgRequestSchema,
  UpdateAdminUserRequestSchema,
  UpdatePricingDraftRequestSchema,
  UpdateWorkflowDraftRequestSchema,
  UpsertCaseTypeRequestSchema,
  UpsertRoleRequestSchema,
  UpsertTierRequestSchema,
  WorkflowDtoSchema,
  WorkflowValidationSchema,
} from '@dd/shared';
import { z } from 'zod';
import {
  type AccessContext,
  ApiAuth,
  type AuthContext,
  CurrentAccess,
  CurrentAuth,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodQuery, ApiZodResponse } from '../../common/openapi';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { CatalogAdminService } from './catalog-admin.service';
import { OpsAdminService } from './ops-admin.service';
import { PeopleAdminService } from './people-admin.service';

type Out<T extends z.ZodTypeAny> = z.output<T>;
const RuleSetQuerySchema = z.object({
  code: z.string().optional(),
  currency: z.string().length(3).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
});

@ApiTags('admin')
@ApiAuth()
@Controller('admin')
export class AdminCatalogController {
  constructor(private readonly catalog: CatalogAdminService) {}

  // case types
  @Get('case-types')
  @ApiOperation({ summary: 'Case types incl. disabled' })
  @RequirePermission(['price.edit', 'price.view', 'config.view'], 'platform')
  @ApiZodResponse(z.array(AdminCaseTypeDtoSchema))
  caseTypes() {
    return this.catalog.caseTypes();
  }

  @Get('case-types/:code')
  @ApiOperation({ summary: 'Case type with Rx form, inputs and QC checklist' })
  @RequirePermission(['price.edit', 'price.view', 'config.view'], 'platform')
  @ApiZodResponse(AdminCaseTypeDtoSchema)
  caseType(@Param('code') code: string) {
    return this.catalog.caseType(code);
  }

  @Post('case-types')
  @RequirePermission('price.edit', 'platform')
  @ApiOperation({
    summary:
      'Create a case type (inputs/required files, tiers, credit weight, QC checklist, Rx form)',
  })
  @ApiZodBody(UpsertCaseTypeRequestSchema)
  @ApiZodResponse(AdminCaseTypeDtoSchema)
  createCaseType(
    @CurrentAuth() a: AuthContext,
    @Body(new ZodPipe(UpsertCaseTypeRequestSchema)) body: Out<typeof UpsertCaseTypeRequestSchema>,
  ) {
    return this.catalog.upsertCaseType(a.userId, null, body);
  }

  @Put('case-types/:code')
  @RequirePermission('price.edit', 'platform')
  @ApiOperation({
    summary:
      'Update a case type; a new rxForm publishes the next Rx form version (old cases keep theirs)',
  })
  @ApiZodBody(UpsertCaseTypeRequestSchema)
  @ApiZodResponse(AdminCaseTypeDtoSchema)
  putCaseType(
    @CurrentAuth() a: AuthContext,
    @Param('code') code: string,
    @Body(new ZodPipe(UpsertCaseTypeRequestSchema)) body: Out<typeof UpsertCaseTypeRequestSchema>,
  ) {
    return this.catalog.upsertCaseType(a.userId, code, body);
  }

  @Post('case-types/:code/toggle')
  @ApiOperation({ summary: 'Enable or disable a case type' })
  @HttpCode(200)
  @RequirePermission('price.edit', 'platform')
  @ApiZodBody(ToggleRequestSchema)
  @ApiZodResponse(AdminCaseTypeDtoSchema)
  toggleCaseType(
    @CurrentAuth() a: AuthContext,
    @Param('code') code: string,
    @Body(new ZodPipe(ToggleRequestSchema)) body: Out<typeof ToggleRequestSchema>,
  ) {
    return this.catalog.toggleCaseType(a.userId, code, body.enabled, body.reason);
  }

  // tiers
  @Get('tiers')
  @ApiOperation({ summary: 'Turnaround tiers incl. disabled' })
  @RequirePermission(['price.edit', 'price.view', 'config.view'], 'platform')
  @ApiZodResponse(z.array(AdminTierDtoSchema))
  tiers() {
    return this.catalog.tiers();
  }

  @Post('tiers')
  @ApiOperation({ summary: 'Create a tier' })
  @RequirePermission('price.edit', 'platform')
  @ApiZodBody(UpsertTierRequestSchema)
  @ApiZodResponse(AdminTierDtoSchema)
  createTier(
    @CurrentAuth() a: AuthContext,
    @Body(new ZodPipe(UpsertTierRequestSchema)) body: Out<typeof UpsertTierRequestSchema>,
  ) {
    return this.catalog.upsertTier(a.userId, null, body);
  }

  @Put('tiers/:code')
  @ApiOperation({ summary: 'Update a tier' })
  @RequirePermission('price.edit', 'platform')
  @ApiZodBody(UpsertTierRequestSchema)
  @ApiZodResponse(AdminTierDtoSchema)
  putTier(
    @CurrentAuth() a: AuthContext,
    @Param('code') code: string,
    @Body(new ZodPipe(UpsertTierRequestSchema)) body: Out<typeof UpsertTierRequestSchema>,
  ) {
    return this.catalog.upsertTier(a.userId, code, body);
  }

  @Post('tiers/:code/toggle')
  @ApiOperation({ summary: 'Enable or disable a tier' })
  @HttpCode(200)
  @RequirePermission('price.edit', 'platform')
  @ApiZodBody(ToggleRequestSchema)
  @ApiZodResponse(AdminTierDtoSchema)
  toggleTier(
    @CurrentAuth() a: AuthContext,
    @Param('code') code: string,
    @Body(new ZodPipe(ToggleRequestSchema)) body: Out<typeof ToggleRequestSchema>,
  ) {
    return this.catalog.toggleTier(a.userId, code, body.enabled, body.reason);
  }

  // pricing
  @Get('pricing/rule-sets')
  @ApiOperation({ summary: 'Price books (filter by code, currency, status)' })
  @RequirePermission(['price.edit', 'price.view'], 'platform')
  @ApiZodQuery(RuleSetQuerySchema)
  @ApiZodResponse(z.array(PricingRuleSetDtoSchema))
  ruleSets(@Query(new ZodPipe(RuleSetQuerySchema)) q: Out<typeof RuleSetQuerySchema>) {
    return this.catalog.ruleSets(q);
  }

  @Get('pricing/rule-sets/:id')
  @ApiOperation({ summary: 'Price book with its rules' })
  @RequirePermission(['price.edit', 'price.view'], 'platform')
  @ApiZodResponse(PricingRuleSetDtoSchema)
  ruleSet(@Param('id') id: string) {
    return this.catalog.ruleSet(id);
  }

  @Post('pricing/rule-sets')
  @RequirePermission('price.edit', 'platform')
  @ApiOperation({
    summary:
      'New DRAFT price book version (copies the latest version of the code unless rules are given)',
  })
  @ApiZodBody(CreatePricingDraftRequestSchema)
  @ApiZodResponse(PricingRuleSetDtoSchema)
  createDraft(
    @CurrentAuth() a: AuthContext,
    @Body(new ZodPipe(CreatePricingDraftRequestSchema))
    body: Out<typeof CreatePricingDraftRequestSchema>,
  ) {
    return this.catalog.createDraft(a.userId, body);
  }

  @Put('pricing/rule-sets/:id')
  @RequirePermission('price.edit', 'platform')
  @ApiOperation({ summary: 'Edit a DRAFT (published sets are immutable)' })
  @ApiZodBody(UpdatePricingDraftRequestSchema)
  @ApiZodResponse(PricingRuleSetDtoSchema)
  updateDraft(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body(new ZodPipe(UpdatePricingDraftRequestSchema))
    body: Out<typeof UpdatePricingDraftRequestSchema>,
  ) {
    return this.catalog.updateDraft(a.userId, id, body);
  }

  @Post('pricing/rule-sets/:id/preview')
  @HttpCode(200)
  @RequirePermission(['price.edit', 'price.view'], 'platform')
  @ApiOperation({
    summary: 'Quote against this rule set (draft or not) and compare with the live price',
  })
  @ApiZodBody(PricingPreviewRequestSchema)
  @ApiZodResponse(PricingPreviewResponseSchema)
  preview(
    @Param('id') id: string,
    @Body(new ZodPipe(PricingPreviewRequestSchema)) body: Out<typeof PricingPreviewRequestSchema>,
  ) {
    return this.catalog.preview(id, body);
  }

  @Post('pricing/rule-sets/:id/publish')
  @HttpCode(200)
  @RequirePermission('price.edit', 'platform')
  @ApiOperation({
    summary:
      'Publish: quotes use it from effectiveFrom (latest effectiveFrom wins; existing cases keep their snapshot)',
  })
  @ApiZodBody(PublishRequestSchema)
  @ApiZodResponse(PricingRuleSetDtoSchema)
  publish(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body(new ZodPipe(PublishRequestSchema)) body: Out<typeof PublishRequestSchema>,
  ) {
    return this.catalog.publishRuleSet(a.userId, id, body.reason);
  }

  @Post('pricing/rule-sets/:id/archive')
  @ApiOperation({ summary: 'Archive a price book' })
  @HttpCode(200)
  @RequirePermission('price.edit', 'platform')
  @ApiZodBody(PublishRequestSchema)
  @ApiZodResponse(PricingRuleSetDtoSchema)
  archive(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body(new ZodPipe(PublishRequestSchema)) body: Out<typeof PublishRequestSchema>,
  ) {
    return this.catalog.archiveRuleSet(a.userId, id, body.reason);
  }

  // workflows
  @Get('workflows')
  @ApiOperation({ summary: 'Workflow versions' })
  @RequirePermission(['config.view', 'config.edit'], 'platform')
  @ApiZodResponse(z.array(WorkflowDtoSchema))
  workflows() {
    return this.catalog.workflows();
  }

  @Get('workflows/:id')
  @ApiOperation({ summary: 'Workflow version with its definition' })
  @RequirePermission(['config.view', 'config.edit'], 'platform')
  @ApiZodResponse(WorkflowDtoSchema)
  workflow(@Param('id') id: string) {
    return this.catalog.workflow(id);
  }

  @Post('workflows')
  @RequirePermission('config.edit', 'platform')
  @ApiOperation({
    summary: 'New DRAFT version (copies the latest of the code when definition is omitted)',
  })
  @ApiZodBody(CreateWorkflowDraftRequestSchema)
  @ApiZodResponse(WorkflowDtoSchema)
  createWorkflow(
    @CurrentAuth() a: AuthContext,
    @Body(new ZodPipe(CreateWorkflowDraftRequestSchema))
    body: Out<typeof CreateWorkflowDraftRequestSchema>,
  ) {
    return this.catalog.createWorkflowDraft(a.userId, body);
  }

  @Put('workflows/:id')
  @ApiOperation({ summary: 'Replace the definition of a draft' })
  @RequirePermission('config.edit', 'platform')
  @ApiZodBody(UpdateWorkflowDraftRequestSchema)
  @ApiZodResponse(WorkflowDtoSchema)
  updateWorkflow(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body(new ZodPipe(UpdateWorkflowDraftRequestSchema))
    body: Out<typeof UpdateWorkflowDraftRequestSchema>,
  ) {
    return this.catalog.updateWorkflowDraft(a.userId, id, body.definition);
  }

  @Post('workflows/:id/validate')
  @ApiOperation({ summary: 'Validate a draft (errors + warnings)' })
  @HttpCode(200)
  @RequirePermission(['config.view', 'config.edit'], 'platform')
  @ApiZodResponse(WorkflowValidationSchema)
  validateWorkflow(@Param('id') id: string) {
    return this.catalog.validateWorkflowDraft(id);
  }

  @Post('workflows/:id/publish')
  @HttpCode(200)
  @RequirePermission('config.edit', 'platform')
  @ApiOperation({
    summary: 'Validate + publish; new cases bind to it, existing cases keep their version',
  })
  @ApiZodBody(PublishRequestSchema)
  @ApiZodResponse(WorkflowDtoSchema)
  publishWorkflow(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body(new ZodPipe(PublishRequestSchema)) body: Out<typeof PublishRequestSchema>,
  ) {
    return this.catalog.publishWorkflow(a.userId, id, body.reason);
  }
}

@ApiTags('admin')
@ApiAuth()
@Controller('admin')
export class AdminPeopleController {
  constructor(private readonly people: PeopleAdminService) {}

  @Get('users')
  @ApiOperation({ summary: 'Users (search, role, status)' })
  @RequirePermission(['user.view', 'user.manage'], 'platform')
  @ApiZodQuery(AdminUserListQuerySchema)
  @ApiZodResponse(paginated(AdminUserDtoSchema))
  users(@Query(new ZodPipe(AdminUserListQuerySchema)) q: Out<typeof AdminUserListQuerySchema>) {
    return this.people.users(q);
  }

  @Get('users/:id')
  @ApiOperation({ summary: 'User with memberships and masked identifiers' })
  @RequirePermission(['user.view', 'user.manage'], 'platform')
  @ApiZodResponse(AdminUserDtoSchema)
  user(@Param('id') id: string) {
    return this.people.user(id);
  }

  @Patch('users/:id')
  @RequirePermission('user.manage', 'platform')
  @ApiOperation({ summary: 'Rename / suspend (signs out everywhere) / reactivate' })
  @ApiZodBody(UpdateAdminUserRequestSchema)
  @ApiZodResponse(AdminUserDtoSchema)
  updateUser(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body(new ZodPipe(UpdateAdminUserRequestSchema)) body: Out<typeof UpdateAdminUserRequestSchema>,
  ) {
    return this.people.updateUser(a.userId, id, body);
  }

  @Put('users/:id/memberships')
  @RequirePermission('user.manage', 'platform')
  @ApiOperation({
    summary:
      'Give / change / remove a role in an organisation (platform roles only in the internal org)',
  })
  @ApiZodBody(PutMembershipRequestSchema)
  @ApiZodResponse(AdminUserDtoSchema)
  putMembership(
    @CurrentAuth() a: AuthContext,
    @CurrentAccess() access: AccessContext,
    @Param('id') id: string,
    @Body(new ZodPipe(PutMembershipRequestSchema)) body: Out<typeof PutMembershipRequestSchema>,
  ) {
    return this.people.putMembership(a.userId, access.permissions, id, body);
  }

  @Get('orgs')
  @ApiOperation({ summary: 'Organisations' })
  @RequirePermission(['org.view.all'], 'platform')
  @ApiZodQuery(AdminOrgListQuerySchema)
  @ApiZodResponse(paginated(AdminOrgDtoSchema))
  orgs(@Query(new ZodPipe(AdminOrgListQuerySchema)) q: Out<typeof AdminOrgListQuerySchema>) {
    return this.people.orgs(q);
  }

  @Patch('orgs/:orgId')
  @ApiOperation({ summary: 'Update or suspend an organisation' })
  @RequirePermission('org.manage', 'platform')
  @ApiZodBody(UpdateAdminOrgRequestSchema)
  @ApiZodResponse(AdminOrgDtoSchema)
  updateOrg(
    @CurrentAuth() a: AuthContext,
    @Param('orgId') id: string,
    @Body(new ZodPipe(UpdateAdminOrgRequestSchema)) body: Out<typeof UpdateAdminOrgRequestSchema>,
  ) {
    return this.people.updateOrg(a.userId, id, body);
  }

  @Get('roles')
  @ApiOperation({ summary: 'All roles with their permission codes, limits and member counts' })
  @RequirePermission(['role.edit', 'user.manage', 'user.view'], 'platform')
  @ApiZodQuery(AdminRoleListQuerySchema)
  @ApiZodResponse(z.array(AdminRoleDtoSchema))
  roles(@Query(new ZodPipe(AdminRoleListQuerySchema)) q: Out<typeof AdminRoleListQuerySchema>) {
    return this.people.roles(q);
  }

  @Get('permissions')
  @ApiOperation({ summary: 'Permission catalogue' })
  @RequirePermission(['role.edit', 'user.manage', 'user.view'], 'platform')
  @ApiZodResponse(z.array(PermissionDtoSchema))
  permissions() {
    return this.people.permissions();
  }

  @Put('roles/:code')
  @RequirePermission('role.edit', 'platform')
  @ApiOperation({
    summary: 'Create / replace a role and its permission set (SUPER_ADMIN is fixed)',
  })
  @ApiZodBody(UpsertRoleRequestSchema)
  @ApiZodResponse(RoleDtoSchema)
  putRole(
    @CurrentAuth() a: AuthContext,
    @Param('code') code: string,
    @Body(new ZodPipe(UpsertRoleRequestSchema)) body: Out<typeof UpsertRoleRequestSchema>,
  ) {
    return this.people.upsertRole(a.userId, code, body);
  }
}

@ApiTags('admin')
@ApiAuth()
@Controller('admin')
export class AdminOpsController {
  constructor(private readonly ops: OpsAdminService) {}

  @Get('monitoring/errors')
  @RequirePermission('monitoring.view', 'platform')
  @ApiOperation({ summary: 'Error groups by fingerprint (default: last 7 days)' })
  @ApiZodQuery(ErrorGroupQuerySchema)
  @ApiZodResponse(z.array(ErrorGroupDtoSchema))
  errors(@Query(new ZodPipe(ErrorGroupQuerySchema)) q: Out<typeof ErrorGroupQuerySchema>) {
    return this.ops.errorGroups(q);
  }

  @Get('monitoring/errors/:fingerprint')
  @ApiOperation({ summary: 'Recent events of one error group' })
  @RequirePermission('monitoring.view', 'platform')
  @ApiZodResponse(z.array(ErrorEventDtoSchema))
  errorEvents(@Param('fingerprint') fp: string) {
    return this.ops.errorEvents(fp);
  }

  @Get('monitoring/job-runs')
  @ApiOperation({ summary: 'Background job runs' })
  @RequirePermission('monitoring.view', 'platform')
  @ApiZodQuery(JobRunQuerySchema)
  @ApiZodResponse(paginated(JobRunDtoSchema))
  jobRuns(@Query(new ZodPipe(JobRunQuerySchema)) q: Out<typeof JobRunQuerySchema>) {
    return this.ops.jobRuns(q);
  }

  @Post('monitoring/jobs/:id/retry')
  @HttpCode(200)
  @RequirePermission('monitoring.manage', 'platform')
  @ApiOperation({
    summary: 'Requeue a FAILED or DEAD background job now (audited, reason required)',
  })
  @ApiZodBody(RetryJobRequestSchema)
  @ApiZodResponse(JobDtoSchema)
  retryJob(
    @CurrentAuth() a: AuthContext,
    @Param('id') id: string,
    @Body(new ZodPipe(RetryJobRequestSchema)) body: Out<typeof RetryJobRequestSchema>,
  ) {
    return this.ops.retryJob(a.userId, id, body);
  }

  @Get('monitoring/health')
  @RequirePermission('monitoring.view', 'platform')
  @ApiOperation({
    summary: 'DB, providers, job queue, errors and per-route latency (this instance)',
  })
  @ApiZodResponse(HealthSummarySchema)
  health() {
    return this.ops.health();
  }

  @Get('dashboard')
  @RequirePermission(['monitoring.view', 'case.view.all', 'payment.view'], 'platform')
  @ApiOperation({
    summary: 'KPIs: cases by status, SLA risk, revenue by day/currency, designer utilisation',
  })
  @ApiZodQuery(DashboardQuerySchema)
  @ApiZodResponse(DashboardKpisSchema)
  dashboard(@Query(new ZodPipe(DashboardQuerySchema)) q: Out<typeof DashboardQuerySchema>) {
    return this.ops.dashboard(q.days);
  }
}
