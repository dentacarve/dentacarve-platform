import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Orgs } from './orgs';

export const metadata: Metadata = { title: 'Customers' };

export default async function Page() {
  const { allowed } = await guard('/admin/orgs');
  return allowed ? <Orgs /> : <Forbidden />;
}
