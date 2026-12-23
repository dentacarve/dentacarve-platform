import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { Invoices } from './invoices';

export const metadata: Metadata = { title: 'Invoices' };

export default async function Page() {
  const { allowed } = await guard('/admin/invoices');
  return allowed ? <Invoices /> : <Forbidden />;
}
