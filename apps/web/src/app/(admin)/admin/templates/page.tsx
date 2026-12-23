import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Templates } from './templates';

export const metadata: Metadata = { title: 'Notification templates' };

export default async function Page() {
  const { allowed } = await guard('/admin/templates');
  return allowed ? <Templates /> : <Forbidden />;
}
