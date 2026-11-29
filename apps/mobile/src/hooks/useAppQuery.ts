import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useApp } from '../providers/AppProvider';
import type { DataLayer } from '../data';

export function useAppQuery<Result>(key: unknown[], load: (data: DataLayer) => Promise<Result>) {
  const { data } = useApp();
  return useQuery({ queryKey: key, queryFn: () => load(data) });
}

export function useRefreshAll() {
  const queryClient = useQueryClient();
  return useCallback(() => queryClient.invalidateQueries(), [queryClient]);
}
