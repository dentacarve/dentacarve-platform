import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Reports } from './reports';

export const metadata: Metadata = { title: 'Reports' };

export default async function Page() {
  const { allowed } = await guard('/admin/reports');
  return allowed ? <Reports /> : <Forbidden />;
}
