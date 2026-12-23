import type { FaqItem } from '@/components/marketing/faq-list';
import { marketing as en } from '@/lib/i18n/messages/en/marketing';
import type { Messages } from '@/lib/i18n/messages/types';

/**
 * Site-wide FAQ (the /faq page and its FAQPage JSON-LD; the home page shows a
 * subset). Answers must match how the product works today; no promises the
 * code doesn't keep. The text lives in the marketing dictionary
 * (lib/i18n/messages/<locale>/marketing.ts → faq); English is the source.
 */
export interface FaqGroup {
  id: string;
  title: string;
  items: FaqItem[];
}

const GROUP_ORDER = ['files', 'turnaround', 'payment', 'data'] as const;

/** FAQ groups in one language. */
export function faqGroupsFor(m: Messages['marketing']): FaqGroup[] {
  return GROUP_ORDER.map((id) => ({ id, title: m.faq[id].title, items: [...m.faq[id].items] }));
}

export const FAQ_GROUPS: FaqGroup[] = faqGroupsFor(en);

export const ALL_FAQS: FaqItem[] = FAQ_GROUPS.flatMap((g) => g.items);
