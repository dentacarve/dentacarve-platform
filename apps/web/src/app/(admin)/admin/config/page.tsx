import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { ConfigCentre } from './config-centre';

export const metadata: Metadata = { title: 'Config centre' };

export default async function Page() {
  const { allowed } = await guard('/admin/config');
  return allowed ? <ConfigCentre /> : <Forbidden />;
}
