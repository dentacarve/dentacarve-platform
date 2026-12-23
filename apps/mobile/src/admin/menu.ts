/**
 * Every admin section, its group and who may open it. Same list, names and
 * permissions as the website's ADMIN_NAV (a test compares the two).
 */
import type { LucideIcon } from 'lucide-react-native';
import {
  Activity,
  Bell,
  Building2,
  ChartColumn,
  Coins,
  CreditCard,
  FileClock,
  Folder,
  Gauge,
  IndianRupee,
  Mail,
  MessageCircle,
  MessageSquare,
  Plug,
  ReceiptText,
  Route,
  Shapes,
  Share2,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  TabletSmartphone,
  Tag,
  Timer,
  TrendingUp,
  UserRound,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react-native';
import { ADMIN_PERMISSIONS, hasAny } from './session';
import type { AdminStackParamList } from './types';

export interface AdminMenuItem {
  screen: AdminSection;
  /** The same page on the website. */
  href: string;
  label: string;
  group: string;
  icon: LucideIcon;
  permissions: readonly string[];
}

export type AdminSection = Exclude<keyof AdminStackParamList, 'Menu' | 'CaseAdmin' | 'ChatThread'>;

export const ADMIN_MENU: AdminMenuItem[] = [
  {
    screen: 'Overview',
    href: '/admin',
    label: 'Overview',
    group: 'Operations',
    icon: Gauge,
    permissions: ADMIN_PERMISSIONS,
  },
  {
    screen: 'Monitoring',
    href: '/admin/monitoring',
    label: 'Monitoring',
    group: 'Operations',
    icon: Activity,
    permissions: ['monitoring.view'],
  },
  {
    screen: 'Cases',
    href: '/admin/cases',
    label: 'Cases',
    group: 'Operations',
    icon: Folder,
    permissions: ['case.view.all'],
  },
  {
    screen: 'Designers',
    href: '/admin/designers',
    label: 'Designers',
    group: 'Operations',
    icon: Users,
    permissions: ['designer.manage', 'case.assign'],
  },
  {
    screen: 'Chats',
    href: '/admin/chats',
    label: 'Chats',
    group: 'Operations',
    icon: MessageCircle,
    permissions: ['chat.moderate'],
  },
  {
    screen: 'Payments',
    href: '/admin/payments',
    label: 'Payments',
    group: 'Finance',
    icon: Wallet,
    permissions: ['payment.verify', 'payment.view', 'refund.issue'],
  },
  {
    screen: 'Invoices',
    href: '/admin/invoices',
    label: 'Invoices',
    group: 'Finance',
    icon: ReceiptText,
    permissions: ['payment.view', 'payment.verify'],
  },
  {
    screen: 'PaymentRouting',
    href: '/admin/payment-routing',
    label: 'Payment routing',
    group: 'Finance',
    icon: Route,
    permissions: ['config.view', 'config.edit'],
  },
  {
    screen: 'CreditPacks',
    href: '/admin/credit-packs',
    label: 'Credit packs',
    group: 'Finance',
    icon: Coins,
    permissions: ['config.view', 'config.edit', 'price.edit'],
  },
  {
    screen: 'Reports',
    href: '/admin/reports',
    label: 'Reports',
    group: 'Finance',
    icon: ChartColumn,
    permissions: ['report.view', 'report.finance'],
  },
  {
    screen: 'Expenses',
    href: '/admin/expenses',
    label: 'Expenses',
    group: 'Finance',
    icon: IndianRupee,
    permissions: ['expenses.manage'],
  },
  {
    screen: 'Analytics',
    href: '/admin/analytics',
    label: 'Analytics',
    group: 'Finance',
    icon: TrendingUp,
    permissions: ['report.view', 'report.finance'],
  },
  {
    screen: 'Config',
    href: '/admin/config',
    label: 'Config centre',
    group: 'Configuration',
    icon: SlidersHorizontal,
    permissions: ['config.view', 'config.edit'],
  },
  {
    screen: 'CaseTypes',
    href: '/admin/case-types',
    label: 'Case types',
    group: 'Configuration',
    icon: Shapes,
    permissions: ['config.view', 'config.edit'],
  },
  {
    screen: 'Tiers',
    href: '/admin/tiers',
    label: 'Turnaround tiers',
    group: 'Configuration',
    icon: Timer,
    permissions: ['config.view', 'price.edit'],
  },
  {
    screen: 'Pricing',
    href: '/admin/pricing',
    label: 'Pricing',
    group: 'Configuration',
    icon: Tag,
    permissions: ['price.edit', 'price.view'],
  },
  {
    screen: 'Workflow',
    href: '/admin/workflow',
    label: 'Workflow',
    group: 'Configuration',
    icon: Workflow,
    permissions: ['config.edit', 'config.view'],
  },
  {
    screen: 'Plans',
    href: '/admin/plans',
    label: 'Plans & credits',
    group: 'Configuration',
    icon: CreditCard,
    permissions: ['config.edit', 'credit.adjust', 'price.edit'],
  },
  {
    screen: 'Templates',
    href: '/admin/templates',
    label: 'Notification templates',
    group: 'Configuration',
    icon: Mail,
    permissions: ['config.view', 'notification.template.edit'],
  },
  {
    screen: 'WhatsApp',
    href: '/admin/whatsapp',
    label: 'WhatsApp',
    group: 'Configuration',
    icon: MessageSquare,
    permissions: ['config.view', 'config.edit'],
  },
  {
    screen: 'Integrations',
    href: '/admin/integrations',
    label: 'Scanner integrations',
    group: 'Configuration',
    icon: Plug,
    permissions: ['config.view', 'config.edit', 'intake.scanner_cloud'],
  },
  {
    screen: 'Ai',
    href: '/admin/ai',
    label: 'AI & scan checks',
    group: 'Configuration',
    icon: Sparkles,
    permissions: ['config.view', 'config.edit'],
  },
  {
    screen: 'Releases',
    href: '/admin/releases',
    label: 'App releases',
    group: 'Configuration',
    icon: Smartphone,
    permissions: ['app.release.manage', 'config.edit'],
  },
  {
    screen: 'Push',
    href: '/admin/push',
    label: 'Push notifications',
    group: 'Configuration',
    icon: Bell,
    permissions: ['notification.broadcast', 'notification.template.edit'],
  },
  {
    screen: 'Social',
    href: '/admin/social',
    label: 'Social media',
    group: 'Configuration',
    icon: Share2,
    permissions: ['social.manage', 'config.edit'],
  },
  {
    screen: 'Orgs',
    href: '/admin/orgs',
    label: 'Customers',
    group: 'People',
    icon: Building2,
    permissions: ['org.view.all'],
  },
  {
    screen: 'Users',
    href: '/admin/users',
    label: 'Users',
    group: 'People',
    icon: UserRound,
    permissions: ['user.view', 'user.manage'],
  },
  {
    screen: 'Roles',
    href: '/admin/roles',
    label: 'Roles & permissions',
    group: 'People',
    icon: Shield,
    permissions: ['role.edit', 'user.view'],
  },
  {
    screen: 'TrustedDevices',
    href: '/admin/trusted-devices',
    label: 'Admin phones',
    group: 'People',
    icon: TabletSmartphone,
    permissions: ['user.manage'],
  },
  {
    screen: 'Audit',
    href: '/admin/audit',
    label: 'Audit log',
    group: 'Governance',
    icon: FileClock,
    permissions: ['audit.view'],
  },
];

export function menuFor(perms: readonly string[]): { group: string; items: AdminMenuItem[] }[] {
  const out: { group: string; items: AdminMenuItem[] }[] = [];
  for (const item of ADMIN_MENU) {
    if (!hasAny(perms, item.permissions)) continue;
    const g = out.find((x) => x.group === item.group);
    if (g) g.items.push(item);
    else out.push({ group: item.group, items: [item] });
  }
  return out;
}
