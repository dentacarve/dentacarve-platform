/**
 * Permission resolution — always from the LIVE database rows (the earlier app lesson:
 * permissions frozen in a 30-day token meant grants/revocations did nothing
 * until re-login). Org permissions come from the caller's ACTIVE membership
 * role; platform permissions from membership of the internal organisation.
 * Super admin = role holding every permission in the DB (no code bypass).
 */
import { Inject, Injectable } from '@nestjs/common';
import { PRISMA, type Db } from '../../db/prisma.module';

export interface OrgMembershipAccess {
  organizationId: string;
  roleCode: string;
  permissions: string[];
}

@Injectable()
export class AccessService {
  constructor(@Inject(PRISMA) private readonly prisma: Db) {}

  private async memberships(
    userId: string,
    where: { isInternal?: boolean; organizationId?: string },
  ) {
    return this.prisma.membership.findMany({
      where: {
        userId,
        status: 'ACTIVE',
        ...(where.organizationId ? { organizationId: where.organizationId } : {}),
        organization: {
          deletedAt: null,
          ...(where.isInternal !== undefined ? { isInternal: where.isInternal } : {}),
        },
        role: { active: true },
      },
      select: {
        organizationId: true,
        role: {
          select: {
            code: true,
            permissions: { select: { permission: { select: { code: true } } } },
          },
        },
      },
    });
  }

  async platformPermissions(userId: string): Promise<Set<string>> {
    const rows = await this.memberships(userId, { isInternal: true });
    return new Set(rows.flatMap((m) => m.role.permissions.map((p) => p.permission.code)));
  }

  async orgAccess(userId: string, organizationId: string): Promise<OrgMembershipAccess | null> {
    const [m] = await this.memberships(userId, { organizationId, isInternal: false });
    if (!m) return null;
    return {
      organizationId,
      roleCode: m.role.code,
      permissions: m.role.permissions.map((p) => p.permission.code),
    };
  }

  /** Customer organisations the user is an active member of. */
  async customerOrgIds(userId: string): Promise<string[]> {
    const rows = await this.memberships(userId, { isInternal: false });
    return rows.map((r) => r.organizationId);
  }

  /** Effective access to one organisation: org role ∪ platform role. */
  async forOrg(userId: string, organizationId: string) {
    const [org, platform] = await Promise.all([
      this.orgAccess(userId, organizationId),
      this.platformPermissions(userId),
    ]);
    const permissions = new Set<string>([...(org?.permissions ?? []), ...platform]);
    return { member: org, platform, permissions, isStaff: !org && platform.size > 0 };
  }

  async isAssigned(userId: string, caseId: string): Promise<boolean> {
    const n = await this.prisma.assignment.count({ where: { caseId, userId, endedAt: null } });
    return n > 0;
  }
}
