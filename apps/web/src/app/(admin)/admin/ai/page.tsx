import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { AiSettings } from './ai-settings';

export const metadata: Metadata = { title: 'AI & scan checks' };

export default async function Page() {
  const { allowed } = await guard('/admin/ai');
  return allowed ? <AiSettings /> : <Forbidden />;
}
