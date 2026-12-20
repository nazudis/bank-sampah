import type { Db } from '../../db/types';

// Query biasa (tanpa transaksi) agar aman dipanggil di dalam withTransactionAsync.
export async function getSaldo(db: Db, nasabahId: number): Promise<number> {
  const row = await db.getFirstAsync<{ saldo: number }>(
    "SELECT COALESCE(SUM(CASE tipe WHEN 'setoran' THEN total ELSE -total END), 0) AS saldo FROM transaksi WHERE nasabah_id = ? AND status = 'aktif'",
    [nasabahId],
  );
  return row?.saldo ?? 0;
}
