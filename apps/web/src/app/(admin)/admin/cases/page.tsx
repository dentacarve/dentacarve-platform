import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { CasesView } from './cases-view';

export const metadata: Metadata = { title: 'Cases' };

export default async function Page() {
  const { allowed } = await guard('/admin/cases');
  return allowed ? <CasesView /> : <Forbidden />;
}
