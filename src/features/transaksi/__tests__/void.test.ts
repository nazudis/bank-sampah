import { createTestDb } from '../../../../test/node-db';
import { seedAdmin, seedPetugas } from '../../../../test/fixtures';
import { createJenisSampah } from '../../jenis-sampah/service';
import { createNasabah } from '../../nasabah/service';
import { getSaldo } from '../saldo';
import { createPenarikan, createSetoran, getTransaksiDetail, voidTransaksi } from '../service';

async function setup() {
  const db = await createTestDb();
  const admin = await seedAdmin(db);
  const petugas = await seedPetugas(db);
  const nasabah = await createNasabah(db, petugas, { nama: 'Ani' });
  const plastik = await createJenisSampah(db, admin, { nama: 'Plastik', hargaPerKg: 3000 });
  return { db, admin, petugas, nasabah, plastik };
}

async function setoran30k(s: Awaited<ReturnType<typeof setup>>) {
  return createSetoran(s.db, s.petugas, { nasabahId: s.nasabah.id, items: [{ jenisSampahId: s.plastik.id, beratGram: 10000 }] });
}

test('petugas ditolak FORBIDDEN', async () => {
  const s = await setup();
  const id = await setoran30k(s);
  await expect(voidTransaksi(s.db, s.petugas, id, 'salah input')).rejects.toMatchObject({ code: 'FORBIDDEN' });
});

test('alasan: "salah" (5 karakter) diterima, "sala" ditolak', async () => {
  const s = await setup();
  const id = await setoran30k(s);
  const err = await voidTransaksi(s.db, s.admin, id, 'sala').catch((e) => e);
  expect(err).toMatchObject({ code: 'VALIDATION', fieldErrors: { reason: 'Alasan minimal 5 karakter' } });
  await expect(voidTransaksi(s.db, s.admin, id, '  sala  ')).rejects.toMatchObject({ code: 'VALIDATION' });
  await voidTransaksi(s.db, s.admin, id, 'salah');
  expect((await getTransaksiDetail(s.db, id)).status).toBe('dibatalkan');
});

test('void penarikan mengembalikan saldo dan mencatat detail void', async () => {
  const s = await setup();
  await setoran30k(s);
  const pid = await createPenarikan(s.db, s.petugas, { nasabahId: s.nasabah.id, nominal: 20000 });
  expect(await getSaldo(s.db, s.nasabah.id)).toBe(10000);
  const now = new Date('2026-12-20T10:00:00.000Z');
  await voidTransaksi(s.db, s.admin, pid, '  salah catat  ', now);
  expect(await getSaldo(s.db, s.nasabah.id)).toBe(30000);
  expect(await getTransaksiDetail(s.db, pid)).toMatchObject({
    status: 'dibatalkan',
    voidByNama: s.admin.nama,
    voidReason: 'salah catat',
    voidAt: now.toISOString(),
  });
});

test('void ulang -> CONFLICT', async () => {
  const s = await setup();
  const id = await setoran30k(s);
  await voidTransaksi(s.db, s.admin, id, 'salah input');
  await expect(voidTransaksi(s.db, s.admin, id, 'salah input')).rejects.toMatchObject({ code: 'CONFLICT' });
});

test('void setoran yang saldonya sudah dipakai -> INSUFFICIENT_BALANCE sampai penarikan di-void', async () => {
  const s = await setup();
  const sid = await setoran30k(s);
  const pid = await createPenarikan(s.db, s.petugas, { nasabahId: s.nasabah.id, nominal: 20000 });
  await expect(voidTransaksi(s.db, s.admin, sid, 'salah input')).rejects.toMatchObject({
    code: 'INSUFFICIENT_BALANCE',
    message: 'Saldo tidak cukup. Batalkan penarikan terkait terlebih dahulu.',
  });
  expect((await getTransaksiDetail(s.db, sid)).status).toBe('aktif');
  await voidTransaksi(s.db, s.admin, pid, 'salah input');
  await voidTransaksi(s.db, s.admin, sid, 'salah input');
  expect(await getSaldo(s.db, s.nasabah.id)).toBe(0);
});

test('id tidak ada -> NOT_FOUND', async () => {
  const s = await setup();
  await expect(voidTransaksi(s.db, s.admin, 999, 'salah input')).rejects.toMatchObject({ code: 'NOT_FOUND' });
});
