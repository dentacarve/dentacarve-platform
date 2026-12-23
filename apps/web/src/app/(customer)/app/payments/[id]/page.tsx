import type { Metadata } from 'next';
import { getI18n } from '@/lib/i18n/server';
import { PaymentStatus } from './payment-status';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getI18n()).m.portal.meta.payment };
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ case?: string; stripe?: string; session_id?: string }>;
}) {
  const { id } = await params;
  const { case: caseId, stripe, session_id: sessionId } = await searchParams;
  // Stripe Checkout return (?stripe=success&session_id=cs_… | ?stripe=cancel): parsed with the shared stripeReturn.
  const returnUrl = stripe
    ? `/app/payments/${id}?stripe=${encodeURIComponent(stripe)}${sessionId ? `&session_id=${encodeURIComponent(sessionId)}` : ''}`
    : null;
  return <PaymentStatus id={id} caseId={caseId ?? null} returnUrl={returnUrl} />;
}
