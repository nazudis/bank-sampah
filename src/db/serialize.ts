import type { Db } from './types';

/** Menjalankan transaksi satu per satu (antrian) di atas satu koneksi. */
export function serializeTransactions(db: Db): Db {
  let tail: Promise<unknown> = Promise.resolve();
  return {
    execAsync: (sql) => db.execAsync(sql),
    runAsync: (sql, params) => db.runAsync(sql, params),
    getFirstAsync: (sql, params) => db.getFirstAsync(sql, params),
    getAllAsync: (sql, params) => db.getAllAsync(sql, params),
    withTransactionAsync(task) {
      const run = tail.then(() => db.withTransactionAsync(task));
      tail = run.catch(() => undefined);
      return run;
    },
  };
}
