'use client';
import { createContext, useContext, type ReactNode } from 'react';

export interface ClientSession {
  userId: string;
  name: string;
  email: string | null;
  orgName: string | null;
  roleCode: string | null;
  permissions: string[];
  /** Areas this user can switch between (super admins see both). */
  areas: { href: string; label: string }[];
  /** Customer portal: the bell links to the inbox and shows the unread count. */
  alertsHref?: string;
}

const Ctx = createContext<ClientSession | null>(null);

export function SessionProvider({
  value,
  children,
}: {
  value: ClientSession;
  children: ReactNode;
}) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): ClientSession {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession outside SessionProvider');
  return s;
}

export function useCan(...perms: string[]): boolean {
  const s = useSession();
  return perms.some((p) => s.permissions.includes(p));
}
