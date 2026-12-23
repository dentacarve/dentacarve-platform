import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { CaseTypes } from './case-types';

export const metadata: Metadata = { title: 'Case types' };

export default async function Page() {
  const { allowed } = await guard('/admin/case-types');
  return allowed ? <CaseTypes /> : <Forbidden />;
}
