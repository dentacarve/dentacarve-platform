import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { WhatsAppSettings } from './whatsapp-settings';

export const metadata: Metadata = { title: 'WhatsApp' };

export default async function Page() {
  const { allowed } = await guard('/admin/whatsapp');
  return allowed ? <WhatsAppSettings /> : <Forbidden />;
}
