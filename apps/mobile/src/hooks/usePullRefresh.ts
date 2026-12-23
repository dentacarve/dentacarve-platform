import { useCallback, useState } from 'react';

/**
 * Pull-to-refresh state that only spins for a user-initiated refresh.
 * Binding RefreshControl to react-query's `isRefetching` made the spinner pop
 * up on every background poll (refetchInterval / focus refetch).
 */
export function usePullRefresh(refetch: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }, [refetch]);
  return { refreshing, onRefresh };
}
