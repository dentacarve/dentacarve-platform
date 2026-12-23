import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { CreditPacks } from './credit-packs';

export const metadata: Metadata = { title: 'Credit packs' };

export default async function Page() {
  const { allowed } = await guard('/admin/credit-packs');
  return allowed ? <CreditPacks /> : <Forbidden />;
}
