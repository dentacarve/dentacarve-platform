import { redirect } from 'next/navigation';
import { permissionsFor } from '../nav';
import { hasAny } from '../roles';
import { getSession, type Session } from './session';

/** Page-level guard using the same permission table as the nav. The API re-checks everything. */
export async function guard(href: string): Promise<{ session: Session; allowed: boolean }> {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(href)}`);
  return { session, allowed: hasAny(session.permissions, permissionsFor(href)) };
}
