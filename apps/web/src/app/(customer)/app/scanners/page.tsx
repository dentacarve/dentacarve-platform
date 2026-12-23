import type { Metadata } from 'next';
import { getI18n } from '@/lib/i18n/server';
import { Scanners } from './scanners';

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.account.meta.scanners };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ scanner?: string }>;
}) {
  const { scanner } = await searchParams;
  return <Scanners justConnected={scanner === 'connected'} />;
}
