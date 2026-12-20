import type { Db } from '../../db/types';
import { AppError } from '../../lib/errors';
import { assertCan } from '../auth/permissions';
import type { Actor } from '../auth/types';
import { listTransaksi } from '../transaksi/service';
import type { Dashboard, RekapBulanan, RekapPerJenis } from './types';

// month 1-12, batas bulan dihitung di waktu lokal lalu diubah ke ISO UTC.
export function monthRange(year: number, month: number): { startIso: string; endIso: string } {
  return {
    startIso: new Date(year, month - 1, 1).toISOString(),
    endIso: new Date(year, month, 1).toISOString(),
  };
}

type TotalRow = { total_setoran: number; total_penarikan: number; jumlah_aktif: number; jumlah_batal: number };

export async function getRekapBulanan(db: Db, actor: Actor, year: number, month: number): Promise<RekapBulanan> {
  assertCan(actor, 'laporan.view');
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new AppError('VALIDATION', 'Periksa kembali isian Anda.', { month: 'Bulan tidak valid' });
  }
  const { startIso, endIso } = monthRange(year, month);

  const totals = await db.getFirstAsync<TotalRow>(
    `SELECT
       COALESCE(SUM(CASE WHEN status = 'aktif' AND tipe = 'setoran' THEN total END), 0) AS total_setoran,
       COALESCE(SUM(CASE WHEN status = 'aktif' AND tipe = 'penarikan' THEN total END), 0) AS total_penarikan,
       COALESCE(SUM(CASE WHEN status = 'aktif' THEN 1 ELSE 0 END), 0) AS jumlah_aktif,
       COALESCE(SUM(CASE WHEN status = 'dibatalkan' THEN 1 ELSE 0 END), 0) AS jumlah_batal
     FROM transaksi WHERE tanggal >= ? AND tanggal < ?`,
    [startIso, endIso],
  );
  const berat = await db.getFirstAsync<{ berat: number }>(
    `SELECT COALESCE(SUM(d.berat_gram), 0) AS berat
     FROM setoran_detail d JOIN transaksi t ON t.id = d.transaksi_id
     WHERE t.status = 'aktif' AND t.tanggal >= ? AND t.tanggal < ?`,
    [startIso, endIso],
  );
  const perJenis = await db.getAllAsync<{ id: number; nama: string; berat: number; total: number }>(
    `SELECT j.id AS id, j.nama AS nama, SUM(d.berat_gram) AS berat, SUM(d.subtotal) AS total
     FROM setoran_detail d
     JOIN transaksi t ON t.id = d.transaksi_id
     JOIN jenis_sampah j ON j.id = d.jenis_sampah_id
     WHERE t.status = 'aktif' AND t.tanggal >= ? AND t.tanggal < ?
     GROUP BY j.id, j.nama ORDER BY j.nama`,
    [startIso, endIso],
  );

  return {
    totalSetoran: totals?.total_setoran ?? 0,
    totalBeratGram: berat?.berat ?? 0,
    totalPenarikan: totals?.total_penarikan ?? 0,
    jumlahTransaksiAktif: totals?.jumlah_aktif ?? 0,
    jumlahDibatalkan: totals?.jumlah_batal ?? 0,
    perJenis: perJenis.map((r): RekapPerJenis => ({ jenisSampahId: r.id, nama: r.nama, beratGram: r.berat, total: r.total })),
  };
}

export async function getDashboard(db: Db, now = new Date()): Promise<Dashboard> {
  const { startIso, endIso } = monthRange(now.getFullYear(), now.getMonth() + 1);

  const nasabah = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM nasabah WHERE aktif = 1');
  const saldo = await db.getFirstAsync<{ saldo: number }>(
    "SELECT COALESCE(SUM(CASE tipe WHEN 'setoran' THEN total ELSE -total END), 0) AS saldo FROM transaksi WHERE status = 'aktif'",
  );
  const bulanIni = await db.getFirstAsync<{ setoran: number }>(
    `SELECT COALESCE(SUM(total), 0) AS setoran FROM transaksi
     WHERE status = 'aktif' AND tipe = 'setoran' AND tanggal >= ? AND tanggal < ?`,
    [startIso, endIso],
  );
  const berat = await db.getFirstAsync<{ berat: number }>(
    `SELECT COALESCE(SUM(d.berat_gram), 0) AS berat
     FROM setoran_detail d JOIN transaksi t ON t.id = d.transaksi_id
     WHERE t.status = 'aktif' AND t.tanggal >= ? AND t.tanggal < ?`,
    [startIso, endIso],
  );

  return {
    totalNasabahAktif: nasabah?.c ?? 0,
    totalSaldo: saldo?.saldo ?? 0,
    setoranBulanIni: bulanIni?.setoran ?? 0,
    beratBulanIniGram: berat?.berat ?? 0,
    transaksiTerakhir: await listTransaksi(db, { limit: 5 }),
  };
}
