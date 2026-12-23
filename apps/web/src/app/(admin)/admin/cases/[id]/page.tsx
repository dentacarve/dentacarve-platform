import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { CaseAdmin } from './case-admin';

export const metadata: Metadata = { title: 'Case' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { allowed } = await guard('/admin/cases');
  return allowed ? <CaseAdmin id={id} /> : <Forbidden />;
}
