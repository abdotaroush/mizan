import { useCallback, useEffect, useState } from "react";
import { useAppStore } from "@/store/appStore";
import { getDb, hasDatabase } from "@/db";

interface QueryState<T> {
  data: T | undefined;
  loading: boolean;
  error: Error | null;
  refetch: () => void;
}

/**
 * Small hook for reading from SQLite. Re-runs when `revision` changes (after
 * any write) or when `deps` change. Keeps the UI simple: no cache layer, just
 * the database as the source of truth.
 */
export function useDbQuery<T>(
  query: () => Promise<T>,
  deps: readonly unknown[] = [],
): QueryState<T> {
  const revision = useAppStore((s) => s.revision);
  const ready = useAppStore((s) => s.ready);
  const [data, setData] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [tick, setTick] = useState(0);

  const refetch = useCallback(() => setTick((v) => v + 1), []);

  useEffect(() => {
    if (!ready || !hasDatabase()) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    query()
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err : new Error(String(err)));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, revision, tick, ...deps]);

  return { data, loading, error, refetch };
}

export function useDb() {
  return getDb();
}
