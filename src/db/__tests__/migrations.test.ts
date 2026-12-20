import { createTestDb } from '../../../test/node-db';
import { DATABASE_VERSION, migrate } from '../migrations';

test('membuat semua tabel dan menyetel user_version', async () => {
  const db = await createTestDb();
  const tables = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
  expect(tables.map((t) => t.name)).toEqual(['jenis_sampah', 'nasabah', 'setoran_detail', 'transaksi', 'users']);
  expect((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version).toBe(DATABASE_VERSION);
});

test('migrate idempoten', async () => {
  const db = await createTestDb();
  await expect(migrate(db)).resolves.toBeUndefined();
});

test('foreign key ditegakkan', async () => {
  const db = await createTestDb();
  await expect(db.runAsync(
    "INSERT INTO transaksi (nasabah_id, tipe, total, tanggal, petugas_id) VALUES (99, 'setoran', 1000, '2026-01-01T00:00:00.000Z', 99)",
  )).rejects.toThrow();
});

test('CHECK constraint menolak total 0 dan nama jenis sampah unik tanpa beda huruf', async () => {
  const db = await createTestDb();
  await db.runAsync("INSERT INTO jenis_sampah (nama, harga_per_kg) VALUES ('Plastik', 3000)");
  await expect(db.runAsync("INSERT INTO jenis_sampah (nama, harga_per_kg) VALUES ('plastik', 2000)")).rejects.toThrow();
  await expect(db.runAsync("INSERT INTO jenis_sampah (nama, harga_per_kg) VALUES ('Kertas', 0)")).rejects.toThrow();
});

test('migrate dijalankan dua kali tidak menghapus data dan versi tetap', async () => {
  const db = await createTestDb();
  await db.runAsync("INSERT INTO jenis_sampah (nama, harga_per_kg) VALUES ('Plastik', 3000)");
  await migrate(db);
  await migrate(db);
  const rows = await db.getAllAsync<{ nama: string }>('SELECT nama FROM jenis_sampah');
  expect(rows).toEqual([{ nama: 'Plastik' }]);
  expect((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version).toBe(DATABASE_VERSION);
});
