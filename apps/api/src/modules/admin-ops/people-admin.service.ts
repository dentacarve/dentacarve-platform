/**
 * Admin users / organisations / memberships / roles / permissions (FR-140..FR-146).
 * Identifiers are masked in lists. Every change is audited with a reason.
 */
import { Inject, Injectable } from '@nestjs/common';
import { type Prisma } from '@prisma/client';
import {
  type AdminRoleDto,
  type AdminOrgDto,
  type AdminUserDto,
  type Paginated,
  type PermissionDto,
  type RoleDto,
} from '@dd/shared';
import { AppError } from '../../common/app-error';
import { PRISMA, type Db } from '../../db/prisma.module';
import { AuditService } from '../audit/audit.service';
import { CreditsService } from '../billing/credits.service';

export function maskIdentifier(type: string, value: string): string {
  if (type === 'EMAIL') {
    const [u, d] = value.split('@');
    return `${(u ?? '').slice(0, 2)}***@${d ?? ''}`;
  }
  return value.length > 4
    ? `${value.slice(0, 3)}${'*'.repeat(Math.max(0, value.length - 5))}${value.slice(-2)}`
    : '****';
}

const userInclude = {
  identifiers: true,
  memberships: {
    include: {
      organization: { select: { displayName: true, isInternal: true } },
      role: { select: { code: true } },
    },
  },
  sessions: { orderBy: { createdAt: 'desc' as const }, take: 1, select: { createdAt: true } },
} satisfies Prisma.UserInclude;

type UserRow = Prisma.UserGetPayload<{ include: typeof userInclude }>;

@Injectable()
export class PeopleAdminService {
  constructor(
    @Inject(PRISMA) private readonly prisma: Db,
    private readonly audit: AuditService,
    private readonly credits: CreditsService,
  ) {}

  private userDto(u: UserRow): AdminUserDto {
    return {
      id: u.id,
      name: u.name,
      identifiers: u.identifiers.map((i) => ({
        type: i.type,
        value: maskIdentifier(i.type, i.value),
        verified: Boolean(i.verifiedAt),
      })),
      status: u.status,
      memberships: u.memberships.map((m) => ({
        organizationId: m.organizationId,
        organizationName: m.organization.displayName,
        isInternal: m.organization.isInternal,
        roleCode: m.role.code,
        status: m.status,
      })),
      createdAt: u.createdAt.toISOString(),
      lastLoginAt: u.sessions[0]?.createdAt.toISOString() ?? null,
    };
  }

  async users(q: {
    q?: string;
    roleCode?: string;
    staffOnly?: boolean;
    cursor?: string;
    limit: number;
  }): Promise<Paginated<AdminUserDto>> {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(q.q
        ? {
            OR: [
              { name: { contains: q.q, mode: 'insensitive' } },
              { identifiers: { some: { value: { contains: q.q.toLowerCase() } } } },
              { id: q.q },
            ],
          }
        : {}),
      ...(q.roleCode || q.staffOnly
        ? {
            memberships: {
              some: {
                status: 'ACTIVE',
                ...(q.roleCode ? { role: { code: q.roleCode } } : {}),
                ...(q.staffOnly ? { organization: { isInternal: true } } : {}),
              },
            },
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        include: userInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: q.limit + 1,
        ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
      }),
      this.prisma.user.count({ where }),
    ]);
    const page = rows.slice(0, q.limit);
    return {
      items: page.map((u) => this.userDto(u)),
      nextCursor: rows.length > q.limit ? page[page.length - 1]!.id : null,
      total,
    };
  }

  async user(id: string): Promise<AdminUserDto> {
    const u = await this.prisma.user.findUnique({ where: { id }, include: userInclude });
    if (!u) throw new AppError('NOT_FOUND', 'User not found');
    return this.userDto(u);
  }

  async updateUser(
    actorId: string,
    id: string,
    body: { name?: string; status?: 'ACTIVE' | 'SUSPENDED'; reason?: string },
  ): Promise<AdminUserDto> {
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u) throw new AppError('NOT_FOUND', 'User not found');
    if (id === actorId && body.status === 'SUSPENDED')
      throw new AppError('PRECONDITION_FAILED', 'You cannot suspend yourself');
    if (body.status === 'SUSPENDED' && !body.reason)
      throw new AppError('VALIDATION_FAILED', 'A reason is required to suspend');
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id },
        data: {
          ...(body.name ? { name: body.name } : {}),
          ...(body.status ? { status: body.status } : {}),
        },
      });
      // Suspension signs the user out everywhere.
      if (body.status === 'SUSPENDED')
        await tx.session.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: 'SUSPENDED' },
        });
    });
    await this.audit.record({
      action: 'admin.user.updated',
      entityType: 'User',
      entityId: id,
      actorUserId: actorId,
      before: { name: u.name, status: u.status },
      after: { name: body.name ?? u.name, status: body.status ?? u.status },
      reason: body.reason ?? null,
    });
    return this.user(id);
  }

  /** Add / change / remove a membership (role) for a user in any organisation. */
  async putMembership(
    actorId: string,
    actorPerms: Set<string>,
    userId: string,
    body: {
      organizationId: string;
      roleCode: string;
      status: 'ACTIVE' | 'SUSPENDED' | 'REMOVED';
      reason?: string;
    },
  ): Promise<AdminUserDto> {
    const [user, org, role] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId } }),
      this.prisma.organization.findUnique({ where: { id: body.organizationId } }),
      this.prisma.role.findUnique({ where: { code: body.roleCode } }),
    ]);
    if (!user) throw new AppError('NOT_FOUND', 'User not found');
    if (!org) throw new AppError('NOT_FOUND', 'Organisation not found');
    if (!role || !role.active)
      throw new AppError('VALIDATION_FAILED', 'Unknown role', [
        { path: 'roleCode', message: 'Unknown role' },
      ]);
    if ((role.scope === 'PLATFORM') !== org.isInternal)
      throw new AppError(
        'VALIDATION_FAILED',
        role.scope === 'PLATFORM'
          ? 'Platform roles belong to the internal organisation'
          : 'Organisation roles cannot be given in the internal organisation',
      );
    if (role.code === 'SUPER_ADMIN' && !actorPerms.has('role.edit'))
      throw new AppError('FORBIDDEN', 'Only a super admin can grant super admin');
    if (userId === actorId && org.isInternal)
      throw new AppError('PRECONDITION_FAILED', 'You cannot change your own platform role');
    const before = await this.prisma.membership.findUnique({
      where: { userId_organizationId: { userId, organizationId: org.id } },
      include: { role: true },
    });
    await this.prisma.membership.upsert({
      where: { userId_organizationId: { userId, organizationId: org.id } },
      create: {
        userId,
        organizationId: org.id,
        roleId: role.id,
        status: body.status,
        joinedAt: new Date(),
        invitedById: actorId,
      },
      update: { roleId: role.id, status: body.status },
    });
    await this.audit.record({
      action: 'admin.membership.changed',
      entityType: 'Membership',
      entityId: `${userId}:${org.id}`,
      actorUserId: actorId,
      onBehalfOfOrgId: org.isInternal ? null : org.id,
      before: before ? { role: before.role.code, status: before.status } : null,
      after: { role: role.code, status: body.status },
      reason: body.reason ?? null,
    });
    return this.user(userId);
  }

  // ── organisations ─────────────────────────────────────────────────

  async orgs(q: {
    q?: string;
    countryCode?: string;
    cursor?: string;
    limit: number;
  }): Promise<Paginated<AdminOrgDto>> {
    const where: Prisma.OrganizationWhereInput = {
      deletedAt: null,
      ...(q.q
        ? {
            OR: [
              { displayName: { contains: q.q, mode: 'insensitive' } },
              { legalName: { contains: q.q, mode: 'insensitive' } },
              { id: q.q },
            ],
          }
        : {}),
      ...(q.countryCode ? { countryCode: q.countryCode.toUpperCase() } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.organization.findMany({
        where,
        include: {
          _count: { select: { memberships: true, cases: true } },
          subscriptions: {
            where: { status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } },
            include: { plan: { select: { code: true } } },
            take: 1,
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: q.limit + 1,
        ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
      }),
      this.prisma.organization.count({ where }),
    ]);
    const page = rows.slice(0, q.limit);
    const items = await Promise.all(
      page.map(async (o) => ({
        id: o.id,
        displayName: o.displayName,
        typeCode: o.typeCode,
        countryCode: o.countryCode,
        billingCurrency: o.billingCurrency,
        status: o.status,
        isInternal: o.isInternal,
        memberCount: o._count.memberships,
        caseCount: o._count.cases,
        planCode: o.subscriptions[0]?.plan.code ?? null,
        creditsBalanceCenti: o.isInternal ? null : await this.credits.balanceIfPlan(o.id),
        createdAt: o.createdAt.toISOString(),
      })),
    );
    return { items, nextCursor: rows.length > q.limit ? page[page.length - 1]!.id : null, total };
  }

  async updateOrg(
    actorId: string,
    id: string,
    body: { status?: 'ACTIVE' | 'SUSPENDED'; billingCurrency?: string; reason?: string },
  ): Promise<AdminOrgDto> {
    const o = await this.prisma.organization.findUnique({ where: { id } });
    if (!o) throw new AppError('NOT_FOUND', 'Organisation not found');
    if (o.isInternal && body.status === 'SUSPENDED')
      throw new AppError('PRECONDITION_FAILED', 'The internal organisation cannot be suspended');
    if ((body.status || body.billingCurrency) && !body.reason)
      throw new AppError('VALIDATION_FAILED', 'A reason is required');
    await this.prisma.organization.update({
      where: { id },
      data: {
        ...(body.status ? { status: body.status } : {}),
        ...(body.billingCurrency ? { billingCurrency: body.billingCurrency } : {}),
      },
    });
    await this.audit.record({
      action: 'admin.org.updated',
      entityType: 'Organization',
      entityId: id,
      actorUserId: actorId,
      onBehalfOfOrgId: id,
      before: { status: o.status, billingCurrency: o.billingCurrency },
      after: body,
      reason: body.reason ?? null,
    });
    const page = await this.orgs({ q: id, limit: 1 });
    return page.items[0]!;
  }

  // ── roles & permissions ───────────────────────────────────────────

  async permissions(): Promise<PermissionDto[]> {
    return (
      await this.prisma.permission.findMany({ orderBy: [{ moduleCode: 'asc' }, { code: 'asc' }] })
    ).map((p) => ({
      code: p.code,
      description: p.description,
      moduleCode: p.moduleCode,
    }));
  }

  async roles(q: {
    scope?: 'ORGANIZATION' | 'PLATFORM';
    includeInactive?: boolean;
  }): Promise<AdminRoleDto[]> {
    const rows = await this.prisma.role.findMany({
      where: {
        ...(q.scope ? { scope: q.scope } : {}),
        ...(q.includeInactive ? {} : { active: true }),
      },
      include: {
        permissions: { include: { permission: { select: { code: true } } } },
        _count: { select: { memberships: { where: { status: 'ACTIVE' } } } },
      },
      orderBy: [{ scope: 'asc' }, { code: 'asc' }],
    });
    return rows.map((r) => ({
      code: r.code,
      name: r.name,
      description: r.description,
      scope: r.scope,
      permissions: r.permissions.map((p) => p.permission.code).sort(),
      isSystem: r.isSystem,
      active: r.active,
      limits: (r.limits as Record<string, number> | null) ?? null,
      memberCount: r._count.memberships,
    }));
  }

  private async roleDto(id: string): Promise<RoleDto> {
    const r = await this.prisma.role.findUniqueOrThrow({
      where: { id },
      include: { permissions: { include: { permission: true } } },
    });
    return {
      code: r.code,
      name: r.name,
      description: r.description,
      scope: r.scope,
      permissions: r.permissions.map((p) => p.permission.code).sort(),
    };
  }

  async upsertRole(
    actorId: string,
    code: string,
    body: {
      name: string;
      description: string | null;
      scope: 'PLATFORM' | 'ORGANIZATION';
      permissions: string[];
      create?: boolean;
      reason?: string;
    },
  ): Promise<RoleDto> {
    if (!/^[A-Z][A-Z0-9_]{1,40}$/.test(code))
      throw new AppError('VALIDATION_FAILED', 'Role codes are UPPER_SNAKE');
    if (code === 'SUPER_ADMIN')
      throw new AppError('PRECONDITION_FAILED', 'SUPER_ADMIN always has every permission');
    const perms = await this.prisma.permission.findMany({
      where: { code: { in: body.permissions } },
    });
    const unknown = body.permissions.filter((p) => !perms.some((x) => x.code === p));
    if (unknown.length)
      throw new AppError('VALIDATION_FAILED', `Unknown permission(s): ${unknown.join(', ')}`);
    const before = await this.prisma.role.findUnique({
      where: { code },
      include: { permissions: { include: { permission: true } } },
    });
    if (before && body.create)
      throw new AppError('CONFLICT', `A role called ${before.name} already exists`);
    if (before && before.scope !== body.scope)
      throw new AppError('PRECONDITION_FAILED', 'A role cannot change scope');
    const role = await this.prisma.$transaction(async (tx) => {
      const r = before
        ? await tx.role.update({
            where: { id: before.id },
            data: { name: body.name, description: body.description },
          })
        : await tx.role.create({
            data: {
              code,
              name: body.name,
              description: body.description,
              scope: body.scope,
              isSystem: false,
            },
          });
      await tx.rolePermission.deleteMany({ where: { roleId: r.id } });
      if (perms.length)
        await tx.rolePermission.createMany({
          data: perms.map((p) => ({ roleId: r.id, permissionId: p.id })),
        });
      return r;
    });
    await this.audit.record({
      action: before ? 'admin.role.updated' : 'admin.role.created',
      entityType: 'Role',
      entityId: role.id,
      actorUserId: actorId,
      before: before
        ? { permissions: before.permissions.map((p) => p.permission.code).sort() }
        : null,
      after: { permissions: [...body.permissions].sort() },
      reason: body.reason ?? null,
    });
    return this.roleDto(role.id);
  }
}
