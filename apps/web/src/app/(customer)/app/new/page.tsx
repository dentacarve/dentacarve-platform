import type { Metadata } from 'next';
import { getI18n } from '@/lib/i18n/server';
import { NewOrder } from './new-order';

export async function generateMetadata(): Promise<Metadata> {
  const { m } = await getI18n();
  return { title: m.account.meta.newOrder };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ draft?: string }>;
}) {
  const { draft } = await searchParams;
  return <NewOrder draftId={draft ?? null} />;
}
