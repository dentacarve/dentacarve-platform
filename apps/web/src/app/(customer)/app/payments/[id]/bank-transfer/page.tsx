import type { Metadata } from 'next';
import { getI18n } from '@/lib/i18n/server';
import { BankTransfer } from './bank-transfer';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).m.portal.meta.bankTransfer };
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ case?: string }>;
}) {
  const { id } = await params;
  const { case: caseId } = await searchParams;
  return <BankTransfer id={id} caseId={caseId ?? null} />;
}
