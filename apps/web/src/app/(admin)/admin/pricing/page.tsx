import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Pricing } from './pricing';

export const metadata: Metadata = { title: 'Pricing' };

export default async function Page() {
  const { allowed } = await guard('/admin/pricing');
  return allowed ? <Pricing /> : <Forbidden />;
}
