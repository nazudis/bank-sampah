import type { Db } from './types';

export const DATABASE_VERSION = 1;

const SCHEMA_V1 = `
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','petugas')),
  aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0,1)),
  created_at TEXT NOT NULL
);
CREATE TABLE nasabah (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kode TEXT NOT NULL UNIQUE,
  nama TEXT NOT NULL,
  no_hp TEXT,
  alamat TEXT,
  aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0,1)),
  created_at TEXT NOT NULL
);
CREATE TABLE jenis_sampah (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nama TEXT NOT NULL UNIQUE COLLATE NOCASE,
  harga_per_kg INTEGER NOT NULL CHECK (harga_per_kg > 0),
  aktif INTEGER NOT NULL DEFAULT 1 CHECK (aktif IN (0,1))
);
CREATE TABLE transaksi (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nasabah_id INTEGER NOT NULL REFERENCES nasabah(id),
  tipe TEXT NOT NULL CHECK (tipe IN ('setoran','penarikan')),
  total INTEGER NOT NULL CHECK (total > 0),
  tanggal TEXT NOT NULL,
  catatan TEXT,
  petugas_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif','dibatalkan')),
  void_by INTEGER REFERENCES users(id),
  void_reason TEXT,
  void_at TEXT
);
CREATE TABLE setoran_detail (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaksi_id INTEGER NOT NULL REFERENCES transaksi(id),
  jenis_sampah_id INTEGER NOT NULL REFERENCES jenis_sampah(id),
  berat_gram INTEGER NOT NULL CHECK (berat_gram > 0),
  harga_per_kg INTEGER NOT NULL,
  subtotal INTEGER NOT NULL,
  UNIQUE (transaksi_id, jenis_sampah_id)
);
CREATE INDEX idx_transaksi_nasabah_status ON transaksi (nasabah_id, status);
CREATE INDEX idx_transaksi_tanggal ON transaksi (tanggal);
`;

export async function migrate(db: Db): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON');
  await db.execAsync('PRAGMA journal_mode = WAL');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  if (current < 1) {
    // Skema + user_version dalam satu transaksi agar migrasi atomik.
    await db.execAsync('BEGIN');
    try {
      await db.execAsync(SCHEMA_V1);
      await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION}`);
      await db.execAsync('COMMIT');
    } catch (e) {
      await db.execAsync('ROLLBACK').catch(() => {});
      throw e;
    }
  }
}
