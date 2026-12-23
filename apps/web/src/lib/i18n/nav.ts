import type { NavGroup } from '../nav';
import type { Messages } from './messages';

/** Portal sidebar labels in the visitor's language (unknown hrefs/groups keep their English label). */
export function localizeNav(groups: NavGroup[], common: Messages['common']): NavGroup[] {
  const items = common.navItems as Record<string, string>;
  const names = common.navGroups as Record<string, string>;
  return groups.map((g) => ({
    label: names[g.label] ?? g.label,
    items: g.items.map((i) => ({ ...i, label: items[i.href] ?? i.label })),
  }));
}
