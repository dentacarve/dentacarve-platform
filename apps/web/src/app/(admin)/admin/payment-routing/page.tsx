import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { PaymentRouting } from './payment-routing';

export const metadata: Metadata = { title: 'Payment routing' };

export default async function Page() {
  const { allowed } = await guard('/admin/payment-routing');
  return allowed ? <PaymentRouting /> : <Forbidden />;
}
