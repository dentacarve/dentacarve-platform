import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { SocialDashboard } from './social-dashboard';

export const metadata: Metadata = { title: 'Social media' };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { allowed } = await guard('/admin/social');
  if (!allowed) return <Forbidden />;
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : null);
  return <SocialDashboard connected={one(q.connected)} error={one(q.error)} />;
}
