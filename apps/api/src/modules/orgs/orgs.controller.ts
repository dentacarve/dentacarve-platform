import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  CreateOrganizationRequestSchema,
  type CreateOrganizationRequest,
  InviteMemberRequestSchema,
  type InviteMemberRequest,
  InviteMemberResponseSchema,
  MemberDtoSchema,
  MembersResponseSchema,
  OrganizationSchema,
  ReferenceItemDtoSchema,
  RoleDtoSchema,
  UpdateMemberRequestSchema,
  type UpdateMemberRequest,
  UpdateOrganizationRequestSchema,
  type UpdateOrganizationRequest,
} from '@dd/shared';
import { z } from 'zod';
import {
  ApiAuth,
  type AuthContext,
  CurrentAuth,
  RequirePermission,
} from '../../common/auth.decorators';
import { ApiZodBody, ApiZodResponse } from '../../common/openapi';
import { ZodPipe } from '../../common/zod-validation.pipe';
import { OrgsService } from './orgs.service';

@ApiTags('orgs')
@ApiAuth()
@Controller()
export class OrgsController {
  constructor(private readonly orgs: OrgsService) {}

  @Get('orgs')
  @ApiOperation({ summary: 'Organisations I belong to' })
  @ApiZodResponse(z.array(OrganizationSchema))
  list(@CurrentAuth() auth: AuthContext) {
    return this.orgs.listMine(auth.userId);
  }

  @Post('orgs')
  @ApiOperation({ summary: 'Create an organisation (onboarding) — you become its owner' })
  @ApiZodBody(CreateOrganizationRequestSchema)
  @ApiZodResponse(OrganizationSchema)
  create(
    @CurrentAuth() auth: AuthContext,
    @Body(new ZodPipe(CreateOrganizationRequestSchema)) body: CreateOrganizationRequest,
  ) {
    return this.orgs.create(auth.userId, body);
  }

  @Get('orgs/:orgId')
  @ApiOperation({ summary: 'Organisation profile' })
  @RequirePermission(['org.view', 'org.view.all'])
  @ApiZodResponse(OrganizationSchema)
  get(@Param('orgId') orgId: string) {
    return this.orgs.get(orgId);
  }

  @Patch('orgs/:orgId')
  @RequirePermission('org.manage')
  @ApiOperation({ summary: 'Edit organisation details and preferences' })
  @ApiZodBody(UpdateOrganizationRequestSchema)
  @ApiZodResponse(OrganizationSchema)
  update(
    @CurrentAuth() auth: AuthContext,
    @Param('orgId') orgId: string,
    @Body(new ZodPipe(UpdateOrganizationRequestSchema)) body: UpdateOrganizationRequest,
  ) {
    return this.orgs.update(auth.userId, orgId, body);
  }

  @Get('orgs/:orgId/members')
  @ApiOperation({ summary: 'Members and pending invitations' })
  @RequirePermission(['org.view', 'org.view.all'])
  @ApiZodResponse(MembersResponseSchema)
  members(@Param('orgId') orgId: string) {
    return this.orgs.members(orgId);
  }

  @Post('orgs/:orgId/invitations')
  @RequirePermission('org.members.manage')
  @ApiOperation({ summary: 'Invite by phone or email (existing accounts are linked immediately)' })
  @ApiZodBody(InviteMemberRequestSchema)
  @ApiZodResponse(InviteMemberResponseSchema)
  invite(
    @CurrentAuth() auth: AuthContext,
    @Param('orgId') orgId: string,
    @Body(new ZodPipe(InviteMemberRequestSchema)) body: InviteMemberRequest,
  ) {
    return this.orgs.invite(auth.userId, orgId, body);
  }

  @Delete('orgs/:orgId/invitations/:invitationId')
  @ApiOperation({ summary: 'Revoke an invitation' })
  @HttpCode(204)
  @RequirePermission('org.members.manage')
  async revokeInvitation(
    @CurrentAuth() auth: AuthContext,
    @Param('orgId') orgId: string,
    @Param('invitationId') invitationId: string,
  ): Promise<void> {
    await this.orgs.revokeInvitation(auth.userId, orgId, invitationId);
  }

  @Patch('orgs/:orgId/members/:userId')
  @ApiOperation({ summary: "Change a member's role" })
  @RequirePermission('org.members.manage')
  @ApiZodBody(UpdateMemberRequestSchema)
  @ApiZodResponse(MemberDtoSchema)
  updateMember(
    @CurrentAuth() auth: AuthContext,
    @Param('orgId') orgId: string,
    @Param('userId') userId: string,
    @Body(new ZodPipe(UpdateMemberRequestSchema)) body: UpdateMemberRequest,
  ) {
    return this.orgs.updateMember(auth.userId, orgId, userId, body.roleCode);
  }

  @Delete('orgs/:orgId/members/:userId')
  @HttpCode(204)
  @RequirePermission('org.members.manage')
  @ApiOperation({ summary: 'Remove a member (access ends immediately)' })
  async removeMember(
    @CurrentAuth() auth: AuthContext,
    @Param('orgId') orgId: string,
    @Param('userId') userId: string,
  ): Promise<void> {
    await this.orgs.removeMember(auth.userId, orgId, userId);
  }

  @Get('roles')
  @ApiOperation({ summary: 'Roles (scope=ORGANIZATION for the invite picker)' })
  @ApiZodResponse(z.array(RoleDtoSchema))
  roles(@Query('scope') scope?: string) {
    return this.orgs.roles(scope === 'ORGANIZATION' || scope === 'PLATFORM' ? scope : undefined);
  }

  @Get('reference-lists/:listCode')
  @ApiOperation({
    summary: 'Reference list items (ORG_TYPE, MATERIAL, MANUFACTURING_METHOD, TOOTH_ROLE, …)',
  })
  @ApiZodResponse(z.array(ReferenceItemDtoSchema))
  referenceList(@Param('listCode') listCode: string) {
    return this.orgs.referenceList(listCode.toUpperCase());
  }
}
