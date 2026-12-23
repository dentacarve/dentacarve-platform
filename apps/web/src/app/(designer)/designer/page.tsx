import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Forbidden } from '@/components/shell/app-shell';
import { hasAny } from '@/lib/roles';
import { getI18n } from '@/lib/i18n/server';
import { guard } from '@/lib/server/guard';
import { QueueView } from './queue-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).m.designer.meta.queue };
}

export default async function Page() {
  const { session, allowed } = await guard('/designer');
  // QC-only reviewers land on their own queue instead of a "no access" page.
  if (!allowed && hasAny(session.permissions, ['case.qc'])) redirect('/designer/qc');
  return allowed ? <QueueView /> : <Forbidden />;
}
