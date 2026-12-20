import { createTestDb } from '../../../../test/node-db';
import { seedAdmin, seedPetugas } from '../../../../test/fixtures';
import {
  createJenisSampah,
  getJenisSampah,
  isJenisNamaUnique,
  listJenisSampah,
  setJenisSampahAktif,
  updateJenisSampah,
} from '../service';

async function setup() {
  const db = await createTestDb();
  const admin = await seedAdmin(db);
  const petugas = await seedPetugas(db);
  return { db, admin, petugas };
}

test('create sebagai admin mengembalikan jenis aktif dengan nama ter-trim', async () => {
  const { db, admin } = await setup();
  const j = await createJenisSampah(db, admin, { nama: '  Plastik ', hargaPerKg: 3000 });
  expect(j).toEqual({ id: expect.any(Number), nama: 'Plastik', hargaPerKg: 3000, aktif: true });
  expect(await getJenisSampah(db, j.id)).toEqual(j);
});

test('petugas ditolak FORBIDDEN untuk create, update, dan setAktif', async () => {
  const { db, admin, petugas } = await setup();
  const j = await createJenisSampah(db, admin, { nama: 'Plastik', hargaPerKg: 3000 });
  await expect(createJenisSampah(db, petugas, { nama: 'Kertas', hargaPerKg: 1000 }))
    .rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(updateJenisSampah(db, petugas, j.id, { nama: 'Plastik', hargaPerKg: 4000 }))
    .rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(setJenisSampahAktif(db, petugas, j.id, false)).rejects.toMatchObject({ code: 'FORBIDDEN' });
});

test.each([0, -1, 1.5, NaN])('hargaPerKg %p ditolak VALIDATION', async (harga) => {
  const { db, admin } = await setup();
  await expect(createJenisSampah(db, admin, { nama: 'Plastik', hargaPerKg: harga })).rejects.toMatchObject({
    code: 'VALIDATION',
    fieldErrors: { hargaPerKg: 'Harga per kg harus bilangan bulat lebih dari 0' },
  });
});

test('nama kosong ditolak VALIDATION', async () => {
  const { db, admin } = await setup();
  await expect(createJenisSampah(db, admin, { nama: '   ', hargaPerKg: 1000 })).rejects.toMatchObject({
    code: 'VALIDATION',
    fieldErrors: { nama: 'Nama jenis sampah wajib diisi' },
  });
});

test('nama duplikat (tanpa membedakan huruf besar/kecil) ditolak', async () => {
  const { db, admin } = await setup();
  await createJenisSampah(db, admin, { nama: 'Plastik', hargaPerKg: 3000 });
  await expect(createJenisSampah(db, admin, { nama: 'plastik', hargaPerKg: 3000 })).rejects.toMatchObject({
    code: 'VALIDATION',
    fieldErrors: { nama: 'Nama jenis sampah sudah ada' },
  });
});

test('update ke nama jenis lain ditolak, nama sendiri boleh', async () => {
  const { db, admin } = await setup();
  const a = await createJenisSampah(db, admin, { nama: 'Plastik', hargaPerKg: 3000 });
  const b = await createJenisSampah(db, admin, { nama: 'Kertas', hargaPerKg: 1000 });
  await expect(updateJenisSampah(db, admin, b.id, { nama: 'PLASTIK', hargaPerKg: 1000 })).rejects.toMatchObject({
    code: 'VALIDATION',
    fieldErrors: { nama: 'Nama jenis sampah sudah ada' },
  });
  const updated = await updateJenisSampah(db, admin, a.id, { nama: 'Plastik', hargaPerKg: 3500 });
  expect(updated).toEqual({ id: a.id, nama: 'Plastik', hargaPerKg: 3500, aktif: true });
  expect((await getJenisSampah(db, a.id)).hargaPerKg).toBe(3500);
});

test('update validasi harga dan id tidak ada -> NOT_FOUND', async () => {
  const { db, admin } = await setup();
  const a = await createJenisSampah(db, admin, { nama: 'Plastik', hargaPerKg: 3000 });
  await expect(updateJenisSampah(db, admin, a.id, { nama: 'Plastik', hargaPerKg: 0 }))
    .rejects.toMatchObject({ code: 'VALIDATION' });
  await expect(updateJenisSampah(db, admin, 999, { nama: 'X', hargaPerKg: 100 }))
    .rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Jenis sampah tidak ditemukan.' });
});

test('setAktif menonaktifkan dan mengaktifkan; id tidak ada -> NOT_FOUND', async () => {
  const { db, admin } = await setup();
  const a = await createJenisSampah(db, admin, { nama: 'Plastik', hargaPerKg: 3000 });
  await setJenisSampahAktif(db, admin, a.id, false);
  expect((await getJenisSampah(db, a.id)).aktif).toBe(false);
  await setJenisSampahAktif(db, admin, a.id, true);
  expect((await getJenisSampah(db, a.id)).aktif).toBe(true);
  await expect(setJenisSampahAktif(db, admin, 999, false)).rejects.toMatchObject({ code: 'NOT_FOUND' });
});

test('getJenisSampah id tidak ada -> NOT_FOUND', async () => {
  const { db } = await setup();
  await expect(getJenisSampah(db, 1)).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Jenis sampah tidak ditemukan.' });
});

test('listJenisSampah terurut nama; hanyaAktif menyaring yang nonaktif', async () => {
  const { db, admin } = await setup();
  const k = await createJenisSampah(db, admin, { nama: 'Kertas', hargaPerKg: 1000 });
  await createJenisSampah(db, admin, { nama: 'Plastik', hargaPerKg: 3000 });
  await createJenisSampah(db, admin, { nama: 'Besi', hargaPerKg: 5000 });
  await setJenisSampahAktif(db, admin, k.id, false);
  expect((await listJenisSampah(db)).map((j) => j.nama)).toEqual(['Besi', 'Kertas', 'Plastik']);
  expect((await listJenisSampah(db, { hanyaAktif: true })).map((j) => j.nama)).toEqual(['Besi', 'Plastik']);
});

test('isJenisNamaUnique mengenali pesan UNIQUE jenis_sampah.nama', () => {
  expect(isJenisNamaUnique(new Error('UNIQUE constraint failed: jenis_sampah.nama'))).toBe(true);
  expect(isJenisNamaUnique(new Error('UNIQUE constraint failed: users.username'))).toBe(false);
  expect(isJenisNamaUnique(null)).toBe(false);
});

test('hargaPerKg di atas batas maksimal ditolak, batas tepat diterima', async () => {
  const { db, admin } = await setup();
  await expect(createJenisSampah(db, admin, { nama: 'Emas', hargaPerKg: 10_000_001 })).rejects.toMatchObject({
    code: 'VALIDATION',
    fieldErrors: { hargaPerKg: 'Harga maksimal Rp 10.000.000 per kg' },
  });
  const ok = await createJenisSampah(db, admin, { nama: 'Perak', hargaPerKg: 10_000_000 });
  await expect(updateJenisSampah(db, admin, ok.id, { nama: 'Perak', hargaPerKg: 10_000_001 })).rejects.toMatchObject({
    code: 'VALIDATION',
    fieldErrors: { hargaPerKg: 'Harga maksimal Rp 10.000.000 per kg' },
  });
});
