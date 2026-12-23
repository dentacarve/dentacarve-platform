import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { getI18n } from '@/lib/i18n/server';
import { guard } from '@/lib/server/guard';
import { Earnings } from './earnings';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).m.designer.meta.earnings };
}

export default async function Page() {
  const { allowed } = await guard('/designer/earnings');
  return allowed ? <Earnings /> : <Forbidden />;
}
