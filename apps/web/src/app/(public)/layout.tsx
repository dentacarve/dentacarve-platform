import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/marketing/site-footer';
import { SiteHeader } from '@/components/marketing/site-header';

/**
 * Public marketing shell: header, the page's <main id="main"> (skip-link
 * target) and footer. Server-rendered only; pages opt in to indexing through
 * their own metadata (lib/seo/metadata.ts), the root layout defaults to noindex.
 */
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-ground text-ink">
      <SiteHeader />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
