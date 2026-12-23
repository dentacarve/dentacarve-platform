import type { Metadata } from 'next';
import { getI18n } from '@/lib/i18n/server';
import { Billing } from './billing';

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.account.meta.billing };
}

export default function Page() {
  return <Billing />;
}
