import type { Metadata } from 'next';
import { getI18n } from '@/lib/i18n/server';
import { PayCase } from './pay-case';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).m.portal.meta.pay };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PayCase id={id} />;
}
