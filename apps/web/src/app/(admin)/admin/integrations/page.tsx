import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Integrations } from './integrations';

export const metadata: Metadata = { title: 'Scanner integrations' };

export default async function Page() {
  const { allowed } = await guard('/admin/integrations');
  return allowed ? <Integrations /> : <Forbidden />;
}
