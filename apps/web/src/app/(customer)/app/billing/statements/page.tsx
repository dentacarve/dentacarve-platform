import type { Metadata } from 'next';
import { getI18n } from '@/lib/i18n/server';
import { Statements } from './statements';

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.account.meta.statements };
}

export default function Page() {
  return <Statements />;
}
