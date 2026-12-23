import { isApiError } from '@dd/api-client';
import type { Me } from '@dd/shared';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { COOKIE } from '../config';
import { activeMembership, homeFor } from '../roles';
import { serverApi } from './api';

export interface Session {
  me: Me;
  orgId: string | null;
  orgName: string | null;
  roleCode: string | null;
  permissions: string[];
  home: string;
}

/** Current user for server components (null when signed out). One API call per request. */
export const getSession = cache(async (): Promise<Session | null> => {
  const jar = await cookies();
  const token = jar.get(COOKIE.access)?.value;
  if (!token) return null;
  const orgId = jar.get(COOKIE.org)?.value ?? null;
  try {
    const me = await serverApi({ token, orgId }).me.get();
    const m = activeMembership(me, orgId);
    const permissions = m?.permissions ?? [];
    return {
      me,
      orgId: m?.organizationId ?? null,
      orgName: m?.organizationName ?? null,
      roleCode: m?.roleCode ?? null,
      permissions,
      home: homeFor(permissions),
    };
  } catch (e) {
    // Signed out / revoked session → login. Anything else (API down) surfaces in error.tsx.
    if (isApiError(e) && (e.status === 401 || e.status === 403)) return null;
    throw e;
  }
});
