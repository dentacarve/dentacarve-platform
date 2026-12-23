import { useEffect, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query';

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Poll only while the screen is in front: screens below it in the stack stay mounted. */
export function usePoll(ms: number): number | false {
  return useIsFocused() ? ms : false;
}

/**
 * AdminListPage shows its pull-to-refresh spinner for every refetch. With
 * polling that would jump the list each time, so only a real pull counts here.
 */
export function usePullOnly<P>(
  query: UseInfiniteQueryResult<InfiniteData<P>, Error>,
): UseInfiniteQueryResult<InfiniteData<P>, Error> {
  const [pulling, setPulling] = useState(false);
  return {
    ...query,
    isRefetching: pulling,
    refetch: async (o) => {
      setPulling(true);
      try {
        return await query.refetch(o);
      } finally {
        setPulling(false);
      }
    },
  } as UseInfiniteQueryResult<InfiniteData<P>, Error>;
}
