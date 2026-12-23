import { useEffect, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { adminApi } from '../../session';

/** The value once it has stopped changing (server search). */
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export const ORGS_KEY = ['admin', 'orgs'];

export function useOrgList(search: string) {
  const q = useDebounced(search.trim());
  return useInfiniteQuery({
    queryKey: [...ORGS_KEY, 'list', q],
    queryFn: ({ pageParam }) =>
      adminApi().admin.orgs({ q: q || undefined, limit: 30, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
}

export const useCaseTypeCatalog = (enabled = true) =>
  useQuery({
    queryKey: ['admin', 'case-types', 'catalog'],
    queryFn: () => adminApi().admin.caseTypes(),
    enabled,
  });

export const useTierCatalog = (enabled = true) =>
  useQuery({
    queryKey: ['admin', 'tiers', 'catalog'],
    queryFn: () => adminApi().admin.tiers(),
    enabled,
  });
