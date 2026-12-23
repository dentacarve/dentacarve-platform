import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Overview } from './overview';

export const metadata: Metadata = { title: 'Overview' };

export default async function Page() {
  const { allowed } = await guard('/admin');
  return allowed ? <Overview /> : <Forbidden />;
}
