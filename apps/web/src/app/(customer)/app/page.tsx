import type { Metadata } from 'next';
import { getI18n } from '@/lib/i18n/server';
import { Dashboard } from './dashboard';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).m.portal.meta.home };
}

export default function Page() {
  return <Dashboard />;
}
