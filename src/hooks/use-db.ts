import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';

import { serializeTransactions } from '@/db/serialize';
import type { Db } from '@/db/types';

const cache = new WeakMap<SQLiteDatabase, Db>();

export function adaptDb(raw: SQLiteDatabase): Db {
  return serializeTransactions({
    execAsync: (sql) => raw.execAsync(sql),
    runAsync: (sql, params = []) => raw.runAsync(sql, params),
    getFirstAsync: <T>(sql: string, params: (string | number | null)[] = []) => raw.getFirstAsync<T>(sql, params),
    getAllAsync: <T>(sql: string, params: (string | number | null)[] = []) => raw.getAllAsync<T>(sql, params),
    withTransactionAsync: (task) => raw.withTransactionAsync(task),
  });
}

/** Satu instance `Db` (sudah diserialkan) per koneksi SQLite. */
export function useDb(): Db {
  const raw = useSQLiteContext();
  let db = cache.get(raw);
  if (!db) {
    db = adaptDb(raw);
    cache.set(raw, db);
  }
  return db;
}
