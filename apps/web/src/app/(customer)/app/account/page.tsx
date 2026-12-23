import type { Metadata } from 'next';
import { getI18n } from '@/lib/i18n/server';
import { Account } from './account';

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.account.meta.account };
}

export default function Page() {
  return <Account />;
}
