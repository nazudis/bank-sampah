import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import type { Db } from '@/db/types';
import { useDb } from '@/hooks/use-db';

export function useFocusQuery<T>(fn: (db: Db) => Promise<T>, deps: unknown[]) {
  const db = useDb();
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(undefined);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const depsKey = JSON.stringify(deps);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setError(undefined);
      fn(db)
        .then((result) => {
          if (!active) return;
          setData(result);
          setError(undefined);
        })
        .catch((e) => {
          if (active) setError(e);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
      // `fn` sengaja tidak jadi dependensi: pemicunya `deps` (lewat depsKey) dan `tick`.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [db, tick, depsKey]),
  );

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload };
}
