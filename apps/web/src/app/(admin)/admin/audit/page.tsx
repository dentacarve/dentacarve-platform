import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Audit } from './audit';

export const metadata: Metadata = { title: 'Audit log' };

export default async function Page() {
  const { allowed } = await guard('/admin/audit');
  return allowed ? <Audit /> : <Forbidden />;
}
