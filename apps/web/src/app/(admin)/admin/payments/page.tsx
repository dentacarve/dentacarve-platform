import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Payments } from './payments';

export const metadata: Metadata = { title: 'Payments' };

export default async function Page() {
  const { allowed } = await guard('/admin/payments');
  return allowed ? <Payments /> : <Forbidden />;
}
