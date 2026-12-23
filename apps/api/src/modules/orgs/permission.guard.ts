/**
 * Single permission gate (the earlier app `requireAdmin(permission)` generalised):
 *   @RequirePermission('case.create')            -> org from x-org-id / :orgId / organizationId
 *   @RequirePermission('case.view', 'case')      -> org of case :id
 *   @RequirePermission('config.edit', 'platform') -> platform staff only
 * Also blocks routes of switched-off modules (FR-159) and validates that the
 * x-org-id header names an organisation the caller belongs to.
 */
import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ORG_ID_HEADER } from '@dd/shared';
import { AppError } from '../../common/app-error';
import {
  type AuthedRequest,
  PERMISSION,
  type PermissionRequirement,
} from '../../common/auth.decorators';
import { PRISMA, type Db } from '../../db/prisma.module';
import { ModulesService } from '../config-centre/modules.service';
import { AccessService } from './access.service';

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
}

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly access: AccessService,
    private readonly modules: ModulesService,
    @Inject(PRISMA) private readonly prisma: Db,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const reqd = this.reflector.getAllAndOverride<PermissionRequirement | undefined>(PERMISSION, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!reqd || !req.auth) return true;
    // The release token is its own narrow permission: AuthGuard sets this only on
    // routes marked @AllowReleaseToken().
    if (req.viaReleaseToken) return true;
    const headerOrg = str(req.header(ORG_ID_HEADER));
    const { userId } = req.auth;

    // Module switch (FR-159): all listed permissions belong to the same module in practice.
    for (const p of reqd.anyOf) {
      const m = await this.modules.permissionModule(p);
      if (!m.enabled)
        throw new AppError('MODULE_DISABLED', `The ${m.module} module is switched off`);
    }

    if (reqd.scope === 'platform') {
      const perms = await this.access.platformPermissions(userId);
      if (!reqd.anyOf.some((p) => perms.has(p)))
        throw new AppError('FORBIDDEN', 'You do not have permission to do this');
      req.access = { orgId: null, permissions: perms, isStaff: true };
      return true;
    }

    let orgId: string | undefined;
    let caseId: string | undefined;
    const params = req.params as Record<string, string | undefined>;
    if (reqd.scope === 'org') {
      // A route param (/orgs/:orgId/...) names the target explicitly and wins over the header.
      const candidates = (
        str(params.orgId)
          ? [str(params.orgId)]
          : [
              headerOrg,
              str((req.query as Record<string, unknown>).organizationId),
              str((req.body as Record<string, unknown> | undefined)?.organizationId),
            ]
      ).filter((x): x is string => Boolean(x));
      const distinct = [...new Set(candidates)];
      if (distinct.length > 1)
        throw new AppError('BAD_REQUEST', `${ORG_ID_HEADER} and organizationId disagree`);
      orgId = distinct[0];
      if (!orgId) {
        // Convenience: a user with exactly one organisation doesn't have to send the header.
        const mine = await this.access.customerOrgIds(userId);
        if (mine.length === 1) orgId = mine[0];
        else
          throw new AppError(
            'BAD_REQUEST',
            mine.length === 0
              ? 'Create or join an organisation first'
              : `Choose an organisation (send the ${ORG_ID_HEADER} header)`,
          );
      }
    } else if (reqd.scope === 'case') {
      caseId =
        str(params.caseId) ??
        str(params.id) ??
        str((req.body as Record<string, unknown> | undefined)?.caseId);
      const c = caseId
        ? await this.prisma.case.findUnique({
            where: { id: caseId },
            select: { organizationId: true },
          })
        : null;
      if (!c) throw new AppError('NOT_FOUND', 'Case not found');
      orgId = c.organizationId;
    } else if (reqd.scope === 'file') {
      const fileId = str(params.fileId) ?? str(params.id);
      const f = fileId
        ? await this.prisma.caseFile.findFirst({
            where: { id: fileId, deletedAt: null },
            select: { caseId: true, case: { select: { organizationId: true } } },
          })
        : null;
      if (!f) throw new AppError('NOT_FOUND', 'File not found');
      orgId = f.case.organizationId;
      caseId = f.caseId;
    } else if (reqd.scope === 'payment') {
      const id = str(params.id);
      const p = id
        ? await this.prisma.payment.findUnique({ where: { id }, select: { organizationId: true } })
        : null;
      if (!p) throw new AppError('NOT_FOUND', 'Payment not found');
      orgId = p.organizationId;
    }

    const org = await this.prisma.organization.findFirst({
      where: { id: orgId!, deletedAt: null },
      select: { id: true },
    });
    if (!org) throw new AppError('NOT_FOUND', 'Organisation not found');

    const a = await this.access.forOrg(userId, orgId!);
    if (!a.member && a.platform.size === 0) {
      // Not a member and not staff: don't reveal whether the resource exists.
      throw new AppError(
        reqd.scope === 'org' ? 'FORBIDDEN' : 'NOT_FOUND',
        reqd.scope === 'org' ? 'You are not a member of this organisation' : 'Not found',
      );
    }
    // Staff outside the org: designers/QC only see cases assigned to them (BR-18).
    // Checked first so an unassigned case looks the same as a missing one.
    if (a.isStaff && caseId && !a.permissions.has('case.view.all')) {
      if (!(await this.access.isAssigned(userId, caseId)))
        throw new AppError('NOT_FOUND', 'Not found');
    }
    if (!reqd.anyOf.some((p) => a.permissions.has(p)))
      throw new AppError('FORBIDDEN', 'You do not have permission to do this');
    req.access = { orgId: orgId!, permissions: a.permissions, isStaff: a.isStaff, caseId };
    return true;
  }
}
