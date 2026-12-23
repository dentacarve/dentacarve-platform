import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Roles } from './roles';

export const metadata: Metadata = { title: 'Roles & permissions' };

export default async function Page() {
  const { allowed } = await guard('/admin/roles');
  return allowed ? <Roles /> : <Forbidden />;
}
