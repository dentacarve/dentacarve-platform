'use client';
import {
  Activity,
  Coins,
  MessageCircle,
  Route,
  Plug,
  ScanLine,
  Sparkles,
  BarChart3,
  Bell,
  Home,
  List,
  Plus,
  Building2,
  CheckSquare,
  CreditCard,
  FileText,
  Folder,
  Gauge,
  Inbox,
  type LucideIcon,
  Mail,
  Receipt,
  Share2,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Tag,
  Timer,
  TrendingUp,
  User,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react';

export function ToothIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M7 3c-2.5 0-4 2-4 4.5 0 3 1.5 4.5 2 8 .4 3 1.2 5.5 2.5 5.5s1.6-3 2.5-5c.5-1 1.5-1 2 0 .9 2 1.2 5 2.5 5s2.1-2.5 2.5-5.5c.5-3.5 2-5 2-8C21 5 19.5 3 17 3c-2 0-3 1-5 1S9 3 7 3z" />
    </svg>
  );
}

/** Client-only icon map (keeps components out of server → client props). */
export const ICONS: Record<string, LucideIcon | typeof ToothIcon> = {
  gauge: Gauge,
  activity: Activity,
  folder: Folder,
  users: Users,
  wallet: Wallet,
  receipt: Receipt,
  sliders: SlidersHorizontal,
  tooth: ToothIcon,
  timer: Timer,
  tag: Tag,
  workflow: Workflow,
  card: CreditCard,
  mail: Mail,
  smartphone: Smartphone,
  building: Building2,
  user: User,
  shield: Shield,
  file: FileText,
  inbox: Inbox,
  check: CheckSquare,
  chart: BarChart3,
  home: Home,
  plus: Plus,
  list: List,
  bell: Bell,
  share: Share2,
  // Phase 4: integrations-ai
  plug: Plug,
  scan: ScanLine,
  sparkles: Sparkles,
  // Phase 4 polish: payments-messaging admin editors
  route: Route,
  coins: Coins,
  message: MessageCircle,
  // Event layer: admin analytics
  trend: TrendingUp,
};
