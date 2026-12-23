import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Plans } from './plans';

export const metadata: Metadata = { title: 'Plans & credits' };

export default async function Page() {
  const { allowed } = await guard('/admin/plans');
  return allowed ? <Plans /> : <Forbidden />;
}
