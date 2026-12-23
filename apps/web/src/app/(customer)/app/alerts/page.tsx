import type { Metadata } from 'next';
import { getI18n } from '@/lib/i18n/server';
import { Alerts } from './alerts';

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.account.meta.alerts };
}

export default function Page() {
  return <Alerts />;
}
