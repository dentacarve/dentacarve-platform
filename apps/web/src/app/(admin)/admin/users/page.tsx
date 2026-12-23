import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Users } from './users';

export const metadata: Metadata = { title: 'Users' };

export default async function Page() {
  const { allowed } = await guard('/admin/users');
  return allowed ? <Users /> : <Forbidden />;
}
