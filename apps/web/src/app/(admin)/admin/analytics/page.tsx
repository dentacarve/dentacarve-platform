import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Analytics } from './analytics';

export const metadata: Metadata = { title: 'Analytics' };

export default async function Page() {
  const { allowed } = await guard('/admin/analytics');
  return allowed ? <Analytics /> : <Forbidden />;
}
