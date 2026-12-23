import type { Metadata } from 'next';
import { getI18n } from '@/lib/i18n/server';
import { CasesList } from './cases-list';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).m.portal.meta.cases };
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; filter?: string }>;
}) {
  const { q, filter } = await searchParams;
  return <CasesList initialQ={q ?? ''} initialFilter={filter} />;
}
