import { createTestDb } from '../../../../test/node-db';
import { seedAdmin, seedPetugas } from '../../../../test/fixtures';
import { createJenisSampah, setJenisSampahAktif, updateJenisSampah } from '../../jenis-sampah/service';
import { createNasabah, setNasabahAktif } from '../../nasabah/service';
import { getSaldo } from '../saldo';
import { createPenarikan, createSetoran, getTransaksiDetail, listTransaksi } from '../service';

async function setup() {
  const db = await createTestDb();
  const admin = await seedAdmin(db);
  const petugas = await seedPetugas(db);
  const nasabah = await createNasabah(db, petugas, { nama: 'Ani' });
  const plastik = await createJenisSampah(db, admin, { nama: 'Plastik', hargaPerKg: 3000 });
  const kertas = await createJenisSampah(db, admin, { nama: 'Kertas', hargaPerKg: 2000 });
  return { db, admin, petugas, nasabah, plastik, kertas };
}

async function count(db: Awaited<ReturnType<typeof setup>>['db'], table: string): Promise<number> {
  const r = await db.getFirstAsync<{ c: number }>(`SELECT COUNT(*) AS c FROM ${table}`);
  return r?.c ?? 0;
}

test('setoran multi-item: total, snapshot harga, saldo', async () => {
  const s = await setup();
  const id = await createSetoran(s.db, s.petugas, { nasabahId: s.nasabah.id, items: [
    { jenisSampahId: s.plastik.id, beratGram: 2500 }, { jenisSampahId: s.kertas.id, beratGram: 5000 }] });
  const d = await getTransaksiDetail(s.db, id);
  expect(d).toMatchObject({ tipe: 'setoran', total: 17500, status: 'aktif', petugasNama: s.petugas.nama });
  expect(d.items.map((i) => i.subtotal)).toEqual([10000, 7500]); // urut nama: Kertas, Plastik
  expect(await getSaldo(s.db, s.nasabah.id)).toBe(17500);
  await updateJenisSampah(s.db, s.admin, s.plastik.id, { nama: 'Plastik', hargaPerKg: 9999 });
  expect((await getTransaksiDetail(s.db, id)).total).toBe(17500);
});

test('setoran ditolak: kosong, berat 0, > 1000 kg, jenis duplikat, jenis nonaktif, nasabah nonaktif', async () => {
  const s = await setup();
  const n = s.nasabah.id;
  const p = s.plastik.id;
  const bad = async (input: Parameters<typeof createSetoran>[2]) => {
    await expect(createSetoran(s.db, s.petugas, input)).rejects.toMatchObject({ code: 'VALIDATION' });
  };
  await bad({ nasabahId: n, items: [] });
  await bad({ nasabahId: n, items: [{ jenisSampahId: p, beratGram: 0 }] });
  await bad({ nasabahId: n, items: [{ jenisSampahId: p, beratGram: 1_000_001 }] });
  await bad({ nasabahId: n, items: [{ jenisSampahId: p, beratGram: 1.5 }] });
  await bad({ nasabahId: n, items: [{ jenisSampahId: p, beratGram: 100 }, { jenisSampahId: p, beratGram: 200 }] });
  await setJenisSampahAktif(s.db, s.admin, p, false);
  await bad({ nasabahId: n, items: [{ jenisSampahId: p, beratGram: 100 }] });
  await setJenisSampahAktif(s.db, s.admin, p, true);
  await setNasabahAktif(s.db, s.admin, n, false);
  await bad({ nasabahId: n, items: [{ jenisSampahId: p, beratGram: 100 }] });
  expect(await count(s.db, 'transaksi')).toBe(0);
  expect(await count(s.db, 'setoran_detail')).toBe(0);
});

test('penarikan mengurangi saldo; melebihi saldo ditolak', async () => {
  const s = await setup();
  await createSetoran(s.db, s.petugas, { nasabahId: s.nasabah.id, items: [{ jenisSampahId: s.plastik.id, beratGram: 10000 }] }); // 30.000
  await createPenarikan(s.db, s.petugas, { nasabahId: s.nasabah.id, nominal: 20000 });
  expect(await getSaldo(s.db, s.nasabah.id)).toBe(10000);
  await expect(createPenarikan(s.db, s.petugas, { nasabahId: s.nasabah.id, nominal: 10001 }))
    .rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE', message: 'Saldo tidak cukup. Saldo saat ini Rp 10.000.' });
  await expect(createPenarikan(s.db, s.petugas, { nasabahId: s.nasabah.id, nominal: 0 })).rejects.toMatchObject({ code: 'VALIDATION' });
  expect(await getSaldo(s.db, s.nasabah.id)).toBe(10000);
});

test('rollback: setoran gagal di tengah tidak meninggalkan baris transaksi', async () => {
  const s = await setup();
  await expect(createSetoran(s.db, s.petugas, { nasabahId: s.nasabah.id, items: [
    { jenisSampahId: s.plastik.id, beratGram: 1000 }, { jenisSampahId: 9999, beratGram: 1000 }] }))
    .rejects.toMatchObject({ code: 'VALIDATION' });
  expect(await count(s.db, 'transaksi')).toBe(0);
  expect(await count(s.db, 'setoran_detail')).toBe(0);
  expect(await getSaldo(s.db, s.nasabah.id)).toBe(0);
});

test('listTransaksi filter nasabah/tipe/status dan urutan terbaru', async () => {
  const s = await setup();
  const budi = await createNasabah(s.db, s.petugas, { nama: 'Budi' });
  const item = [{ jenisSampahId: s.plastik.id, beratGram: 10000 }];
  const a = await createSetoran(s.db, s.petugas, { nasabahId: s.nasabah.id, items: item }, new Date('2026-12-01T01:00:00Z'));
  const b = await createSetoran(s.db, s.petugas, { nasabahId: budi.id, items: item }, new Date('2026-12-02T01:00:00Z'));
  const c = await createPenarikan(s.db, s.petugas, { nasabahId: s.nasabah.id, nominal: 5000, catatan: '  ' }, new Date('2026-12-03T01:00:00Z'));
  expect((await listTransaksi(s.db)).map((t) => t.id)).toEqual([c, b, a]);
  expect((await listTransaksi(s.db, { nasabahId: s.nasabah.id })).map((t) => t.id)).toEqual([c, a]);
  expect((await listTransaksi(s.db, { tipe: 'setoran' })).map((t) => t.id)).toEqual([b, a]);
  expect((await listTransaksi(s.db, { status: 'dibatalkan' }))).toEqual([]);
  expect((await listTransaksi(s.db, { limit: 1 })).map((t) => t.id)).toEqual([c]);
  const first = (await listTransaksi(s.db))[0];
  expect(first).toMatchObject({ nasabahKode: 'NSB-0001', nasabahNama: 'Ani', petugasNama: s.petugas.nama, tipe: 'penarikan' });
  const d = await getTransaksiDetail(s.db, c);
  expect(d.items).toEqual([]);
  expect(d.catatan).toBeNull();
  await expect(getTransaksiDetail(s.db, 9999)).rejects.toMatchObject({ code: 'NOT_FOUND' });
});
