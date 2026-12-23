import type { ClientSession } from '@/components/shell/session-context';
import type { Messages } from '../i18n/messages';
import { ADMIN_PERMISSIONS, DESIGNER_PERMISSIONS, hasAny } from '../roles';
import type { Session } from './session';

export function toClientSession(s: Session, common?: Messages['common']): ClientSession {
  const areas: ClientSession['areas'] = [];
  if (hasAny(s.permissions, ADMIN_PERMISSIONS))
    areas.push({ href: '/admin', label: common?.shell.adminConsole ?? 'Admin console' });
  if (hasAny(s.permissions, DESIGNER_PERMISSIONS))
    areas.push({
      href: '/designer',
      label: common?.shell.designerWorkspace ?? 'Designer workspace',
    });
  const email = s.me.identifiers.find((i) => i.type === 'EMAIL')?.value ?? null;
  return {
    userId: s.me.id,
    name: s.me.name ?? email ?? common?.shell.you ?? 'You',
    email,
    orgName: s.orgName,
    roleCode: s.roleCode,
    permissions: s.permissions,
    areas,
  };
}
