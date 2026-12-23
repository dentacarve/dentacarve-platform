import { serializeJsonLd } from '@/lib/seo/jsonld';

/** One <script type="application/ld+json"> per entity; null entries are skipped. */
export function JsonLd({ data }: { data: Record<string, unknown> | null | undefined }) {
  if (!data) return null;
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
