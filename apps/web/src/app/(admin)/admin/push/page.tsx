import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { PushDashboard } from './push-dashboard';

export const metadata: Metadata = { title: 'Push notifications' };

export default async function Page() {
  const { allowed } = await guard('/admin/push');
  return allowed ? <PushDashboard /> : <Forbidden />;
}
