import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Expenses } from './expenses';

export const metadata: Metadata = { title: 'Expenses' };

export default async function Page() {
  const { allowed } = await guard('/admin/expenses');
  return allowed ? <Expenses /> : <Forbidden />;
}
