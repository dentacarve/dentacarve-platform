/**
 * Permission-aware navigation (the earlier app `app/(admin)/layout.tsx` pattern: one flat
 * list with a permission per item, filtered on the server; icons are mapped
 * client-side so only serialisable data crosses the boundary). The same table
 * drives page guards, so nav and access never disagree.
 */
import { ADMIN_PERMISSIONS, hasAny } from './roles';

export interface NavItem {
  href: string;
  label: string;
  icon: string;
  group: string;
  /** Any of these (empty = everyone in the area). */
  permissions: readonly string[];
}

export const ADMIN_NAV: NavItem[] = [
  {
    href: '/admin',
    label: 'Overview',
    icon: 'gauge',
    group: 'Operations',
    permissions: ADMIN_PERMISSIONS,
  },
  {
    href: '/admin/monitoring',
    label: 'Monitoring',
    icon: 'activity',
    group: 'Operations',
    permissions: ['monitoring.view'],
  },
  {
    href: '/admin/cases',
    label: 'Cases',
    icon: 'folder',
    group: 'Operations',
    permissions: ['case.view.all'],
  },
  {
    href: '/admin/designers',
    label: 'Designers',
    icon: 'users',
    group: 'Operations',
    permissions: ['designer.manage', 'case.assign'],
  },
  {
    href: '/admin/chats',
    label: 'Chats',
    icon: 'message',
    group: 'Operations',
    permissions: ['chat.moderate'],
  }, // Case chat moderation
  {
    href: '/admin/payments',
    label: 'Payments',
    icon: 'wallet',
    group: 'Finance',
    permissions: ['payment.verify', 'payment.view', 'refund.issue'],
  },
  {
    href: '/admin/invoices',
    label: 'Invoices',
    icon: 'receipt',
    group: 'Finance',
    permissions: ['payment.view', 'payment.verify'],
  },
  {
    href: '/admin/payment-routing',
    label: 'Payment routing',
    icon: 'route',
    group: 'Finance',
    permissions: ['config.view', 'config.edit'],
  }, // Phase 4: payments-messaging
  {
    href: '/admin/credit-packs',
    label: 'Credit packs',
    icon: 'coins',
    group: 'Finance',
    permissions: ['config.view', 'config.edit', 'price.edit'],
  }, // Phase 4: payments-messaging
  {
    href: '/admin/reports',
    label: 'Reports',
    icon: 'chart',
    group: 'Finance',
    permissions: ['report.view', 'report.finance'],
  },
  {
    href: '/admin/expenses',
    label: 'Expenses',
    icon: 'coins',
    group: 'Finance',
    permissions: ['expenses.manage'],
  },
  {
    href: '/admin/analytics',
    label: 'Analytics',
    icon: 'trend',
    group: 'Finance',
    permissions: ['report.view', 'report.finance'],
  }, // Event layer: same gate as reports
  {
    href: '/admin/config',
    label: 'Config centre',
    icon: 'sliders',
    group: 'Configuration',
    permissions: ['config.view', 'config.edit'],
  },
  {
    href: '/admin/case-types',
    label: 'Case types',
    icon: 'tooth',
    group: 'Configuration',
    permissions: ['config.view', 'config.edit'],
  },
  {
    href: '/admin/tiers',
    label: 'Turnaround tiers',
    icon: 'timer',
    group: 'Configuration',
    permissions: ['config.view', 'price.edit'],
  },
  {
    href: '/admin/pricing',
    label: 'Pricing',
    icon: 'tag',
    group: 'Configuration',
    permissions: ['price.edit', 'price.view'],
  },
  {
    href: '/admin/workflow',
    label: 'Workflow',
    icon: 'workflow',
    group: 'Configuration',
    permissions: ['config.edit', 'config.view'],
  },
  {
    href: '/admin/plans',
    label: 'Plans & credits',
    icon: 'card',
    group: 'Configuration',
    permissions: ['config.edit', 'credit.adjust', 'price.edit'],
  },
  {
    href: '/admin/templates',
    label: 'Notification templates',
    icon: 'mail',
    group: 'Configuration',
    permissions: ['config.view', 'notification.template.edit'],
  },
  {
    href: '/admin/whatsapp',
    label: 'WhatsApp',
    icon: 'message',
    group: 'Configuration',
    permissions: ['config.view', 'config.edit'],
  }, // Phase 4: payments-messaging
  {
    href: '/admin/integrations',
    label: 'Scanner integrations',
    icon: 'plug',
    group: 'Configuration',
    permissions: ['config.view', 'config.edit', 'intake.scanner_cloud'],
  }, // Phase 4: integrations-ai
  {
    href: '/admin/ai',
    label: 'AI & scan checks',
    icon: 'sparkles',
    group: 'Configuration',
    permissions: ['config.view', 'config.edit'],
  }, // Phase 4: integrations-ai
  {
    href: '/admin/releases',
    label: 'App releases',
    icon: 'smartphone',
    group: 'Configuration',
    permissions: ['app.release.manage', 'config.edit'],
  },
  {
    href: '/admin/push',
    label: 'Push notifications',
    icon: 'bell',
    group: 'Configuration',
    permissions: ['notification.broadcast', 'notification.template.edit'],
  }, // the earlier app /admin/push parity
  {
    href: '/admin/social',
    label: 'Social media',
    icon: 'share',
    group: 'Configuration',
    permissions: ['social.manage', 'config.edit'],
  },
  {
    href: '/admin/orgs',
    label: 'Customers',
    icon: 'building',
    group: 'People',
    permissions: ['org.view.all'],
  },
  {
    href: '/admin/users',
    label: 'Users',
    icon: 'user',
    group: 'People',
    permissions: ['user.view', 'user.manage'],
  },
  {
    href: '/admin/roles',
    label: 'Roles & permissions',
    icon: 'shield',
    group: 'People',
    permissions: ['role.edit', 'user.view'],
  },
  {
    href: '/admin/trusted-devices',
    label: 'Admin phones',
    icon: 'smartphone',
    group: 'People',
    permissions: ['user.manage'],
  },
  {
    href: '/admin/audit',
    label: 'Audit log',
    icon: 'file',
    group: 'Governance',
    permissions: ['audit.view'],
  },
];

export const DESIGNER_NAV: NavItem[] = [
  {
    href: '/designer',
    label: 'My queue',
    icon: 'inbox',
    group: 'Work',
    permissions: ['case.design'],
  },
  {
    href: '/designer/qc',
    label: 'QC review',
    icon: 'check',
    group: 'Work',
    permissions: ['case.qc'],
  },
  {
    href: '/designer/earnings',
    label: 'My earnings',
    icon: 'chart',
    group: 'Me',
    permissions: ['case.design'],
  },
];

/** Customer portal (same tabs as the app: cases, new order, alerts, account — plus billing). */
export const CUSTOMER_NAV: NavItem[] = [
  { href: '/app', label: 'Home', icon: 'home', group: 'Practice', permissions: [] },
  { href: '/app/new', label: 'New order', icon: 'plus', group: 'Practice', permissions: [] },
  { href: '/app/cases', label: 'Cases', icon: 'list', group: 'Practice', permissions: [] },
  {
    href: '/app/scanners',
    label: 'Connected scanners',
    icon: 'scan',
    group: 'Practice',
    permissions: [],
  }, // Phase 4: integrations-ai
  {
    href: '/app/billing',
    label: 'Billing & plan',
    icon: 'card',
    group: 'Practice',
    permissions: [],
  },
  { href: '/app/alerts', label: 'Alerts', icon: 'bell', group: 'You', permissions: [] },
  { href: '/app/account', label: 'Account', icon: 'user', group: 'You', permissions: [] },
];

export interface NavGroup {
  label: string;
  items: Pick<NavItem, 'href' | 'label' | 'icon'>[];
}

export function buildNav(items: NavItem[], perms: readonly string[]): NavGroup[] {
  const groups: NavGroup[] = [];
  for (const item of items) {
    if (!hasAny(perms, item.permissions)) continue;
    let g = groups.find((x) => x.label === item.group);
    if (!g) groups.push((g = { label: item.group, items: [] }));
    g.items.push({ href: item.href, label: item.label, icon: item.icon });
  }
  return groups;
}

/** Longest-prefix match (the earlier app admin-sidebar.tsx). */
export function activeHref(pathname: string, hrefs: string[]): string | null {
  let best: string | null = null;
  for (const h of hrefs)
    if ((pathname === h || pathname.startsWith(h + '/')) && (!best || h.length > best.length))
      best = h;
  return best;
}

export function permissionsFor(href: string): readonly string[] | undefined {
  return [...ADMIN_NAV, ...DESIGNER_NAV].find((i) => i.href === href)?.permissions;
}
