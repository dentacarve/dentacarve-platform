/**
 * Organisations (clinic / lab / individual), memberships and invitations
 * (FR-015..FR-018). Org types and roles are DATA (reference list ORG_TYPE,
 * Role rows with scope ORGANIZATION).
 */
import { Inject, Injectable } from '@nestjs/common';
import {
  type Membership,
  type Organization as OrgRow,
  type Prisma,
  type Role,
} from '@prisma/client';
import {
  type CreateOrganizationRequest,
  type InvitationDto,
  type InviteMemberRequest,
  type InviteMemberResponse,
  type MemberDto,
  type MembersResponse,
  type Organization,
  type ReferenceItemDto,
  type RoleDto,
  translateText,
  type UpdateOrganizationRequest,
} from '@dd/shared';
import { contentLocale, currentLocale } from '../../common/request-context';
import { AppError } from '../../common/app-error';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AuditService } from '../audit/audit.service';
import { SettingsService } from '../config-centre/settings.service';
import { maskIdentifier, parseIdentifier } from '../identity/identifier';
import { NotificationsService } from '../notifications/notifications.service';
import { AccessService } from './access.service';
import { AnalyticsService } from '../analytics/analytics.service';

const INVITE_DAYS = 14;

export function toOrgDto(o: OrgRow): Organization {
  return {
    id: o.id,
    typeCode: o.typeCode,
    displayName: o.displayName,
    legalName: o.legalName,
    countryCode: o.countryCode,
    billingCurrency: o.billingCurrency,
    taxId: o.taxId,
    status: o.status,
    preferences: (o.preferences ?? {}) as Record<string, unknown>,
    createdAt: o.createdAt.toISOString(),
  };
}

type MemberRow = Membership & {
  role: Role;
  user: { name: string | null; identifiers: { type: 'PHONE' | 'EMAIL'; value: string }[] };
};

function toMemberDto(m: MemberRow): MemberDto {
  return {
    userId: m.userId,
    name: m.user.name,
    identifiers: m.user.identifiers.map((i) => ({
      type: i.type,
      value: maskIdentifier(i.type, i.value),
    })),
    roleCode: m.role.code,
    roleName: m.role.name,
    status: m.status,
    joinedAt: m.joinedAt?.toISOString() ?? null,
  };
}

const memberInclude = {
  role: true,
  user: {
    select: {
      name: true,
      identifiers: { where: { verifiedAt: { not: null } }, select: { type: true, value: true } },
    },
  },
} satisfies Prisma.MembershipInclude;

@Injectable()
export class OrgsService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly access: AccessService,
    private readonly notifications: NotificationsService,
    private readonly analytics: AnalyticsService,
  ) {}

  async listMine(userId: string): Promise<Organization[]> {
    const rows = await this.prisma.membership.findMany({
      where: { userId, status: 'ACTIVE', organization: { deletedAt: null, isInternal: false } },
      include: { organization: true },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((r) => toOrgDto(r.organization));
  }

  async get(orgId: string): Promise<Organization> {
    const o = await this.prisma.organization.findFirst({ where: { id: orgId, deletedAt: null } });
    if (!o) throw new AppError('NOT_FOUND', 'Organisation not found');
    return toOrgDto(o);
  }

  async create(userId: string, body: CreateOrganizationRequest): Promise<Organization> {
    const type = await this.prisma.referenceListItem.findUnique({
      where: { listCode_code: { listCode: 'ORG_TYPE', code: body.typeCode } },
    });
    if (!type || !type.active || body.typeCode === 'INTERNAL')
      throw new AppError('VALIDATION_FAILED', 'Unknown organisation type', [
        { path: 'typeCode', message: 'Unknown type' },
      ]);
    const currencies = await this.settings.get('currencies.enabled', { COUNTRY: body.countryCode });
    if (!currencies.includes(body.billingCurrency))
      throw new AppError(
        'VALIDATION_FAILED',
        `Billing currency must be one of ${currencies.join(', ')}`,
        [{ path: 'billingCurrency', message: 'Not enabled' }],
      );
    const owner = await this.prisma.role.findUnique({ where: { code: 'ORG_OWNER' } });
    if (!owner) throw new AppError('INTERNAL', 'Owner role missing — run the seed');
    const org = await this.prisma.$transaction(async (tx) => {
      const o = await tx.organization.create({
        data: {
          typeCode: body.typeCode,
          displayName: body.displayName,
          legalName: body.legalName ?? null,
          countryCode: body.countryCode,
          billingCurrency: body.billingCurrency,
          taxId: body.taxId ?? null,
          address: (body.address ?? undefined) as Prisma.InputJsonValue | undefined,
          createdById: userId,
          memberships: {
            create: { userId, roleId: owner.id, status: 'ACTIVE', joinedAt: new Date() },
          },
        },
      });
      await this.audit.record(
        {
          action: 'org.created',
          entityType: 'Organization',
          entityId: o.id,
          actorUserId: userId,
          onBehalfOfOrgId: o.id,
          after: toOrgDto(o),
        },
        tx,
      );
      return o;
    });
    await this.analytics.linkOrg(userId, org.id); // first org inherits sign-up attribution
    return toOrgDto(org);
  }

  async update(
    userId: string,
    orgId: string,
    body: UpdateOrganizationRequest,
  ): Promise<Organization> {
    const before = await this.prisma.organization.findFirstOrThrow({
      where: { id: orgId, deletedAt: null },
    });
    const after = await this.prisma.organization.update({
      where: { id: orgId },
      data: {
        displayName: body.displayName,
        legalName: body.legalName,
        taxId: body.taxId,
        address: body.address as Prisma.InputJsonValue | undefined,
        preferences: body.preferences
          ? ({ ...(before.preferences as object), ...body.preferences } as Prisma.InputJsonValue)
          : undefined,
      },
    });
    await this.audit.record({
      action: 'org.updated',
      entityType: 'Organization',
      entityId: orgId,
      actorUserId: userId,
      onBehalfOfOrgId: orgId,
      before: toOrgDto(before),
      after: toOrgDto(after),
    });
    return toOrgDto(after);
  }

  async members(orgId: string): Promise<MembersResponse> {
    const [members, invites] = await Promise.all([
      this.prisma.membership.findMany({
        where: { organizationId: orgId, status: { not: 'REMOVED' } },
        include: memberInclude,
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.invitation.findMany({
        where: {
          organizationId: orgId,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const roles = new Map((await this.prisma.role.findMany()).map((r) => [r.id, r.code]));
    return {
      members: members.map(toMemberDto),
      invitations: invites.map((i): InvitationDto => ({
        id: i.id,
        identifierType: i.identifierType,
        identifier: maskIdentifier(i.identifierType, i.identifierValue),
        roleCode: roles.get(i.roleId) ?? 'UNKNOWN',
        expiresAt: i.expiresAt.toISOString(),
        createdAt: i.createdAt.toISOString(),
      })),
    };
  }

  private async assignableRole(actorId: string, orgId: string, roleCode: string): Promise<Role> {
    const role = await this.prisma.role.findUnique({ where: { code: roleCode } });
    if (!role || !role.active || role.scope !== 'ORGANIZATION')
      throw new AppError('VALIDATION_FAILED', 'Unknown organisation role', [
        { path: 'roleCode', message: 'Unknown role' },
      ]);
    if (role.code === 'ORG_OWNER') {
      const me = await this.access.orgAccess(actorId, orgId);
      const staff = await this.access.platformPermissions(actorId);
      if (me?.roleCode !== 'ORG_OWNER' && !staff.has('org.view.all'))
        throw new AppError('FORBIDDEN', 'Only an owner can make someone an owner');
    }
    return role;
  }

  async invite(
    actorId: string,
    orgId: string,
    body: InviteMemberRequest,
  ): Promise<InviteMemberResponse> {
    const role = await this.assignableRole(actorId, orgId, body.roleCode);
    const id = parseIdentifier(body.identifier, body.type, body.countryCode);
    const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
    const owner = await this.prisma.userIdentifier.findFirst({
      where: { type: id.type, value: id.value, verifiedAt: { not: null } },
      select: { userId: true },
    });
    if (owner) {
      // FR-016: an invite to an identifier that already has an account links to that account.
      const m = await this.prisma.membership.upsert({
        where: { userId_organizationId: { userId: owner.userId, organizationId: orgId } },
        create: {
          userId: owner.userId,
          organizationId: orgId,
          roleId: role.id,
          status: 'ACTIVE',
          invitedById: actorId,
          invitedAt: new Date(),
          joinedAt: new Date(),
        },
        update: {
          status: 'ACTIVE',
          roleId: role.id,
          invitedById: actorId,
          invitedAt: new Date(),
          joinedAt: new Date(),
        },
        include: memberInclude,
      });
      await this.audit.record({
        action: 'org.member.linked',
        entityType: 'Membership',
        entityId: m.id,
        actorUserId: actorId,
        onBehalfOfOrgId: orgId,
        after: { userId: owner.userId, roleCode: role.code },
      });
      await this.notifications.notifyUsers(
        [owner.userId],
        'ORG_MEMBER_ADDED',
        {
          orgName: org.displayName,
          roleName: role.name,
        },
        { organizationId: orgId },
      );
      return { result: 'LINKED', member: toMemberDto(m) };
    }
    const inv = await this.prisma.invitation.create({
      data: {
        organizationId: orgId,
        identifierType: id.type,
        identifierValue: id.value,
        roleId: role.id,
        invitedById: actorId,
        expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000),
      },
    });
    await this.audit.record({
      action: 'org.member.invited',
      entityType: 'Invitation',
      entityId: inv.id,
      actorUserId: actorId,
      onBehalfOfOrgId: orgId,
      after: { identifier: maskIdentifier(id.type, id.value), roleCode: role.code },
    });
    if (id.type === 'EMAIL')
      // The invitee has no account (no language yet): use the inviter's language.
      await this.notifications.sendDirectEmail(
        id.value,
        'ORG_INVITE',
        { orgName: org.displayName, roleName: role.name },
        currentLocale(),
      );
    return {
      result: 'INVITED',
      invitation: {
        id: inv.id,
        identifierType: inv.identifierType,
        identifier: maskIdentifier(inv.identifierType, inv.identifierValue),
        roleCode: role.code,
        expiresAt: inv.expiresAt.toISOString(),
        createdAt: inv.createdAt.toISOString(),
      },
    };
  }

  async revokeInvitation(actorId: string, orgId: string, invitationId: string): Promise<void> {
    const r = await this.prisma.invitation.updateMany({
      where: { id: invitationId, organizationId: orgId, acceptedAt: null, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (r.count === 0) throw new AppError('NOT_FOUND', 'Invitation not found');
    await this.audit.record({
      action: 'org.invitation.revoked',
      entityType: 'Invitation',
      entityId: invitationId,
      actorUserId: actorId,
      onBehalfOfOrgId: orgId,
    });
  }

  private async ownersLeft(orgId: string, excludingUserId: string): Promise<number> {
    return this.prisma.membership.count({
      where: {
        organizationId: orgId,
        status: 'ACTIVE',
        role: { code: 'ORG_OWNER' },
        userId: { not: excludingUserId },
      },
    });
  }

  async updateMember(
    actorId: string,
    orgId: string,
    userId: string,
    roleCode: string,
  ): Promise<MemberDto> {
    const role = await this.assignableRole(actorId, orgId, roleCode);
    const m = await this.prisma.membership.findUnique({
      where: { userId_organizationId: { userId, organizationId: orgId } },
      include: { role: true },
    });
    if (!m || m.status === 'REMOVED') throw new AppError('NOT_FOUND', 'Member not found');
    if (
      m.role.code === 'ORG_OWNER' &&
      role.code !== 'ORG_OWNER' &&
      (await this.ownersLeft(orgId, userId)) === 0
    )
      throw new AppError('PRECONDITION_FAILED', 'An organisation needs at least one owner');
    const updated = await this.prisma.membership.update({
      where: { id: m.id },
      data: { roleId: role.id },
      include: memberInclude,
    });
    await this.audit.record({
      action: 'org.member.role_changed',
      entityType: 'Membership',
      entityId: m.id,
      actorUserId: actorId,
      onBehalfOfOrgId: orgId,
      before: { roleCode: m.role.code },
      after: { roleCode: role.code },
    });
    return toMemberDto(updated);
  }

  async removeMember(actorId: string, orgId: string, userId: string): Promise<void> {
    const m = await this.prisma.membership.findUnique({
      where: { userId_organizationId: { userId, organizationId: orgId } },
      include: { role: true },
    });
    if (!m || m.status === 'REMOVED') throw new AppError('NOT_FOUND', 'Member not found');
    if (m.role.code === 'ORG_OWNER' && (await this.ownersLeft(orgId, userId)) === 0)
      throw new AppError('PRECONDITION_FAILED', 'An organisation needs at least one owner');
    // Removed members lose access immediately: permissions are read live on every request.
    await this.prisma.membership.update({ where: { id: m.id }, data: { status: 'REMOVED' } });
    await this.audit.record({
      action: 'org.member.removed',
      entityType: 'Membership',
      entityId: m.id,
      actorUserId: actorId,
      onBehalfOfOrgId: orgId,
      before: { userId, roleCode: m.role.code },
    });
  }

  async roles(scope?: string): Promise<RoleDto[]> {
    const rows = await this.prisma.role.findMany({
      where: { active: true, ...(scope ? { scope } : {}) },
      include: { permissions: { include: { permission: { select: { code: true } } } } },
      orderBy: { code: 'asc' },
    });
    return rows.map((r) => ({
      code: r.code,
      name: r.name,
      description: r.description,
      scope: r.scope,
      permissions: r.permissions.map((p) => p.permission.code).sort(),
    }));
  }

  async referenceList(listCode: string): Promise<ReferenceItemDto[]> {
    const rows = await this.prisma.referenceListItem.findMany({
      where: {
        listCode,
        active: true,
        ...(listCode === 'ORG_TYPE' ? { code: { not: 'INTERNAL' } } : {}),
      },
      orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
    });
    const locale = contentLocale();
    return rows.map((r) => ({
      code: r.code,
      label: translateText(r.translations, locale, 'label', r.label),
      sortOrder: r.sortOrder,
    }));
  }
}
