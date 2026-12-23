import type { Me, MembershipSummary } from '@dd/shared';

/** Any of these makes the user staff with access to the admin console. */
export const ADMIN_PERMISSIONS = [
  'config.view',
  'case.view.all',
  'monitoring.view',
  'audit.view',
  'payment.verify',
  'user.view',
  'price.edit',
] as const;
export const DESIGNER_PERMISSIONS = ['case.design', 'case.qc'] as const;
const STAFF = new Set<string>([...ADMIN_PERMISSIONS, ...DESIGNER_PERMISSIONS]);

/** The platform (staff) membership, if any: the one carrying staff permissions. */
export function staffMembership(me: Me): MembershipSummary | undefined {
  return me.memberships.find((m) => m.permissions.some((p) => STAFF.has(p)));
}

export function activeMembership(me: Me, orgId?: string | null): MembershipSummary | undefined {
  return (
    (orgId ? me.memberships.find((m) => m.organizationId === orgId) : undefined) ??
    staffMembership(me) ??
    me.memberships[0]
  );
}

export function hasAny(perms: readonly string[], wanted: readonly string[] | string | undefined) {
  if (!wanted || wanted.length === 0) return true;
  const list = typeof wanted === 'string' ? [wanted] : wanted;
  return list.some((p) => perms.includes(p));
}

/** Public account-deletion page (Play Data-safety URL); OTP sign-in there returns to it. */
export const DELETE_ACCOUNT_PATH = '/delete-account';

/** Customer portal root (dentists, labs). */
export const CUSTOMER_HOME = '/app';

export function isStaff(perms: readonly string[]) {
  return hasAny(perms, [...ADMIN_PERMISSIONS, ...DESIGNER_PERMISSIONS]);
}

export type Area = 'admin' | 'designer' | 'customer';

export function homeFor(perms: readonly string[]): string {
  if (hasAny(perms, ADMIN_PERMISSIONS)) return '/admin';
  if (hasAny(perms, DESIGNER_PERMISSIONS)) return '/designer';
  return CUSTOMER_HOME;
}

/** Only same-site relative paths (blocks `//evil.com` — the earlier app's callbackUrl check let that through). */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\'))
    return null;
  if (next.startsWith('/api/') || next.startsWith('/login')) return null;
  if (next.startsWith('/portal')) return CUSTOMER_HOME + next.slice('/portal'.length);
  return next;
}
