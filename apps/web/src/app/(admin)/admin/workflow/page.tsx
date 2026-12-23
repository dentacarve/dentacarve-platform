import type { Metadata } from 'next';
import { Forbidden } from '@/components/shell/app-shell';
import { guard } from '@/lib/server/guard';
import { WorkflowEditor } from './workflow-editor';

export const metadata: Metadata = { title: 'Workflow' };

export default async function Page() {
  const { allowed } = await guard('/admin/workflow');
  return allowed ? <WorkflowEditor /> : <Forbidden />;
}
