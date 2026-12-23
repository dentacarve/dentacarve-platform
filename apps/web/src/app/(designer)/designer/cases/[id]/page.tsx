import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { getI18n } from '@/lib/i18n/server';
import { guard } from '@/lib/server/guard';
import { Workbench } from './workbench';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).m.designer.meta.workbench };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { allowed } = await guard('/designer');
  return allowed ? <Workbench id={id} /> : <Forbidden />;
}
