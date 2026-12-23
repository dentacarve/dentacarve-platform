import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { getI18n } from '@/lib/i18n/server';
import { guard } from '@/lib/server/guard';
import { QcQueue } from './qc-queue';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).m.designer.meta.qc };
}

export default async function Page() {
  const { allowed } = await guard('/designer/qc');
  return allowed ? <QcQueue /> : <Forbidden />;
}
