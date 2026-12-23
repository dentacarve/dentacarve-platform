import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Designers } from './designers';

export const metadata: Metadata = { title: 'Designers' };

export default async function Page() {
  const { allowed } = await guard('/admin/designers');
  return allowed ? <Designers /> : <Forbidden />;
}
