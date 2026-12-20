import { createTestDb } from '../../../../test/node-db';
import { seedPetugas } from '../../../../test/fixtures';
import { getSaldo } from '../../transaksi/saldo';
import {
  createNasabah,
  getNasabah,
  listNasabah,
  setNasabahAktif,
  updateNasabah,
} from '../service';

test('kode otomatis NSB-0001, NSB-0002', async () => {
  const db = await createTestDb(); const p = await seedPetugas(db);
  expect((await createNasabah(db, p, { nama: 'Ani' })).kode).toBe('NSB-0001');
  expect((await createNasabah(db, p, { nama: 'Budi', noHp: '081234567890' })).kode).toBe('NSB-0002');
});
test('validasi nama dan no HP', async () => {
  const db = await createTestDb(); const p = await seedPetugas(db);
  await expect(createNasabah(db, p, { nama: 'A', noHp: '08-12' })).rejects.toMatchObject({
    code: 'VALIDATION', fieldErrors: expect.objectContaining({ nama: expect.any(String), noHp: expect.any(String) }) });
});
test('noHp dan alamat kosong disimpan sebagai null', async () => {
  const db = await createTestDb(); const p = await seedPetugas(db);
  expect(await createNasabah(db, p, { nama: 'Ani', noHp: '  ', alamat: '' })).toMatchObject({ noHp: null, alamat: null });
});
test('pencarian: nama/kode, dan % serta _ dicari literal', async () => {
  const db = await createTestDb(); const p = await seedPetugas(db);
  await createNasabah(db, p, { nama: 'Ani Lestari' }); await createNasabah(db, p, { nama: 'Budi 100%' });
  expect((await listNasabah(db, { query: 'ani' })).map((n) => n.nama)).toEqual(['Ani Lestari']);
  expect((await listNasabah(db, { query: 'NSB-0002' })).map((n) => n.nama)).toEqual(['Budi 100%']);
  expect((await listNasabah(db, { query: '%' })).map((n) => n.nama)).toEqual(['Budi 100%']);
  expect(await listNasabah(db, { query: '_' })).toEqual([]);
});
test('getSaldo 0 untuk nasabah baru', async () => {
  const db = await createTestDb(); const p = await seedPetugas(db);
  expect(await getSaldo(db, (await createNasabah(db, p, { nama: 'Ani' })).id)).toBe(0);
});
test('nonaktif hanya jika saldo 0; bisa diaktifkan lagi', async () => {
  const db = await createTestDb(); const p = await seedPetugas(db);
  const n = await createNasabah(db, p, { nama: 'Ani' });
  await db.runAsync("INSERT INTO transaksi (nasabah_id, tipe, total, tanggal, petugas_id) VALUES (?, 'setoran', 5000, ?, ?)", [n.id, new Date().toISOString(), p.id]);
  await expect(setNasabahAktif(db, p, n.id, false)).rejects.toMatchObject({ code: 'CONFLICT', message: 'Saldo nasabah harus Rp 0 sebelum dinonaktifkan.' });
  const n2 = await createNasabah(db, p, { nama: 'Budi' });
  await setNasabahAktif(db, p, n2.id, false);
  expect((await listNasabah(db, { aktif: false })).map((x) => x.id)).toEqual([n2.id]);
  await setNasabahAktif(db, p, n2.id, true);
  expect((await getNasabah(db, n2.id)).aktif).toBe(true);
});
test('getSaldo menjumlah setoran dikurangi penarikan, mengabaikan yang dibatalkan', async () => {
  const db = await createTestDb(); const p = await seedPetugas(db);
  const n = await createNasabah(db, p, { nama: 'Ani' });
  const ins = (tipe: string, total: number, status: string) =>
    db.runAsync('INSERT INTO transaksi (nasabah_id, tipe, total, tanggal, petugas_id, status) VALUES (?, ?, ?, ?, ?, ?)',
      [n.id, tipe, total, new Date().toISOString(), p.id, status]);
  await ins('setoran', 10000, 'aktif'); await ins('penarikan', 3000, 'aktif'); await ins('setoran', 99999, 'dibatalkan');
  expect(await getSaldo(db, n.id)).toBe(7000);
});
test('updateNasabah mengubah data tanpa mengubah kode/aktif; NOT_FOUND', async () => {
  const db = await createTestDb(); const p = await seedPetugas(db);
  const n = await createNasabah(db, p, { nama: 'Ani' });
  const u = await updateNasabah(db, p, n.id, { nama: '  Ani Baru ', noHp: '081234567890', alamat: ' Jl. A ' });
  expect(u).toMatchObject({ kode: n.kode, nama: 'Ani Baru', noHp: '081234567890', alamat: 'Jl. A', aktif: true });
  await expect(updateNasabah(db, p, 999, { nama: 'Ani Baru' })).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Nasabah tidak ditemukan.' });
  await expect(getNasabah(db, 999)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  await expect(setNasabahAktif(db, p, 999, true)).rejects.toMatchObject({ code: 'NOT_FOUND' });
});
