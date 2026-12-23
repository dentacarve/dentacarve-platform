import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Releases } from './releases';

export const metadata: Metadata = { title: 'App releases' };

export default async function Page() {
  const { allowed } = await guard('/admin/releases');
  return allowed ? <Releases /> : <Forbidden />;
}
