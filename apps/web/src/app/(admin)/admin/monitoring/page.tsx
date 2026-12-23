import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Monitoring } from './monitoring';

export const metadata: Metadata = { title: 'Monitoring' };

export default async function Page() {
  const { allowed } = await guard('/admin/monitoring');
  return allowed ? <Monitoring /> : <Forbidden />;
}
