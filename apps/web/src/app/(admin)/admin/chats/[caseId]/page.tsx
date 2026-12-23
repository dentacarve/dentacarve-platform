import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { ChatThreadView } from './chat-thread';

export const metadata: Metadata = { title: 'Chat' };

export default async function Page({ params }: { params: Promise<{ caseId: string }> }) {
  const { caseId } = await params;
  const { allowed } = await guard('/admin/chats');
  return allowed ? <ChatThreadView caseId={caseId} /> : <Forbidden />;
}
