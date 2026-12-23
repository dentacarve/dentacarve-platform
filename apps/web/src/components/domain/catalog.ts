'use client';
import { CASE_TYPE_SEEDS, TIER_SEEDS } from '@dd/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api/client';

/** WIRED GET /v1/case-types + /v1/tiers for filter options (seed names if the call is refused). */
export function useCatalog() {
  const caseTypes = useQuery({
    queryKey: ['catalog', 'case-types'],
    queryFn: () =>
      api.catalog
        .caseTypes()
        .catch(() => CASE_TYPE_SEEDS.map((c) => ({ code: c.code, name: c.name }))),
    staleTime: 5 * 60_000,
  });
  const tiers = useQuery({
    queryKey: ['catalog', 'tiers'],
    queryFn: () =>
      api.catalog.tiers().catch(() => TIER_SEEDS.map((t) => ({ code: t.code, name: t.name }))),
    staleTime: 5 * 60_000,
  });
  return {
    caseTypes: (caseTypes.data ?? CASE_TYPE_SEEDS).map((c) => ({ code: c.code, name: c.name })),
    tiers: (tiers.data ?? TIER_SEEDS).map((t) => ({ code: t.code, name: t.name })),
  };
}
