import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { TrustedDevices } from './trusted-devices';

export const metadata: Metadata = { title: 'Admin phones' };

export default async function Page() {
  const { allowed } = await guard('/admin/trusted-devices');
  return allowed ? <TrustedDevices /> : <Forbidden />;
}
