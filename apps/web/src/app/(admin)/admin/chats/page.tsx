import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { ChatsView } from './chats-view';

export const metadata: Metadata = { title: 'Chats' };

export default async function Page() {
  const { allowed } = await guard('/admin/chats');
  return allowed ? <ChatsView /> : <Forbidden />;
}
