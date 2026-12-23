/**
 * Route decorators for the single auth + permission gate (the earlier app lesson: one
 * guard, no "skipAuth" parameter anywhere — a route is either @Public() or
 * protected; there is no third option a caller can influence).
 */
import {
  applyDecorators,
  createParamDecorator,
  type ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { ORG_ID_HEADER } from '@dd/shared';
import type { Request } from 'express';

export const IS_PUBLIC = 'dd:isPublic';
export const PERMISSION = 'dd:permission';

/** No authentication (OTP send/verify, refresh, local-storage signed URLs, webhooks, health). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * Where the organisation for a permission check comes from:
 *  - 'org'      : x-org-id header, else :orgId route param, else organizationId in query/body;
 *  - 'case'     : the case in route param :id (or :caseId);
 *  - 'file'     : the case owning file :id / :fileId;
 *  - 'payment'  : the organisation of payment :id;
 *  - 'platform' : platform staff permission (internal organisation membership) only.
 */
export type PermissionScope = 'org' | 'case' | 'file' | 'payment' | 'platform';

export interface PermissionRequirement {
  /** Any of these permission codes passes. */
  anyOf: string[];
  scope: PermissionScope;
}

/** `@RequirePermission('case.create')` — enforced server-side by PermissionGuard (live DB roles). */
export function RequirePermission(
  permission: string | string[],
  scope: PermissionScope = 'org',
): MethodDecorator & ClassDecorator {
  const anyOf = Array.isArray(permission) ? permission : [permission];
  const decorators: Array<MethodDecorator & ClassDecorator> = [
    SetMetadata(PERMISSION, { anyOf, scope } satisfies PermissionRequirement),
  ];
  if (scope === 'org')
    decorators.push(
      ApiHeader({
        name: ORG_ID_HEADER,
        required: false,
        description: 'Active organisation (validated against your membership)',
      }),
    );
  return applyDecorators(...decorators);
}

export const RELEASE_TOKEN_ALLOWED = 'dd:releaseToken';
/** User id recorded for actions taken by the release pipeline (GitHub Actions). */
export const RELEASE_ACTOR = 'release-pipeline';
/**
 * Also accept `Authorization: Bearer <RELEASE_TOKEN>` on this route. For the few
 * calls the release pipeline makes (upload an app update, record a store build);
 * every other route refuses that token.
 */
export const AllowReleaseToken = () => SetMetadata(RELEASE_TOKEN_ALLOWED, true);

/** Authenticated caller (set by AuthGuard). */
export interface AuthContext {
  userId: string;
  sessionId: string;
  platform: string;
}

/** Result of the permission check (set by PermissionGuard). */
export interface AccessContext {
  /** Organisation the action applies to (null for platform-scoped routes). */
  orgId: string | null;
  /** Effective permissions in that organisation (org role ∪ platform role). */
  permissions: Set<string>;
  /** Caller acts as platform staff (not a member of orgId). */
  isStaff: boolean;
  /** Case resolved for 'case' / 'file' scoped routes (PHI access audit). */
  caseId?: string;
}

export type AuthedRequest = Request & {
  auth?: AuthContext;
  access?: AccessContext;
  /** Set only by AuthGuard, for a valid release token on an @AllowReleaseToken() route. */
  viaReleaseToken?: true;
};

export const CurrentAuth = createParamDecorator(
  (_d: unknown, ctx: ExecutionContext): AuthContext => {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (!req.auth) throw new Error('CurrentAuth used on a public route');
    return req.auth;
  },
);

export const CurrentAccess = createParamDecorator(
  (_d: unknown, ctx: ExecutionContext): AccessContext => {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (!req.access) throw new Error('CurrentAccess used on a route without @RequirePermission');
    return req.access;
  },
);

export const PHI_ACCESS = 'dd:phiAccess';
export type PhiAction = 'CASE_VIEW' | 'PREVIEW_VIEW' | 'FILE_LINK' | 'BUNDLE' | 'EXPORT';
/**
 * Record a PhiAccessLog row (who viewed which patient data) after the route
 * succeeds (HIPAA §164.312(b), FR-216). Needs a 'case' or 'file' scoped
 * @RequirePermission so the case is known.
 */
export const PhiAccess = (action: PhiAction) => SetMetadata(PHI_ACCESS, action);

/** Bearer auth in OpenAPI for protected controllers. */
export const ApiAuth = () => ApiBearerAuth();
