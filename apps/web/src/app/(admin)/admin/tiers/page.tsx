import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Tiers } from './tiers';

export const metadata: Metadata = { title: 'Turnaround tiers' };

export default async function Page() {
  const { allowed } = await guard('/admin/tiers');
  return allowed ? <Tiers /> : <Forbidden />;
}
