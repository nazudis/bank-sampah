import { createTestDb } from '../../../../test/node-db';
import { seedAdmin, seedPetugas } from '../../../../test/fixtures';
import { createJenisSampah } from '../../jenis-sampah/service';
import { createNasabah, setNasabahAktif } from '../../nasabah/service';
import { createPenarikan, createSetoran, voidTransaksi } from '../../transaksi/service';
import { getDashboard, getRekapBulanan, monthRange } from '../service';

async function setup() {
  const db = await createTestDb();
  const admin = await seedAdmin(db);
  const petugas = await seedPetugas(db);
  const nasabah = await createNasabah(db, petugas, { nama: 'Ani' });
  const plastik = await createJenisSampah(db, admin, { nama: 'Plastik', hargaPerKg: 3000 });
  const kertas = await createJenisSampah(db, admin, { nama: 'Kertas', hargaPerKg: 2000 });
  return { db, admin, petugas, nasabah, plastik, kertas };
}

test('monthRange memakai zona waktu lokal (TZ=Asia/Jakarta)', () => {
  expect(monthRange(2026, 12)).toEqual({ startIso: '2026-11-30T17:00:00.000Z', endIso: '2026-12-31T17:00:00.000Z' });
});

test('transaksi 31 Des 23:30 WIB masuk Desember, bukan Januari', async () => {
  const s = await setup();
  await createSetoran(
    s.db,
    s.petugas,
    { nasabahId: s.nasabah.id, items: [{ jenisSampahId: s.plastik.id, beratGram: 1000 }] },
    new Date('2026-12-31T16:30:00.000Z'),
  );
  expect((await getRekapBulanan(s.db, s.admin, 2026, 12)).totalSetoran).toBeGreaterThan(0);
  expect((await getRekapBulanan(s.db, s.admin, 2027, 1)).totalSetoran).toBe(0);
});

test('rekap: void tidak dihitung, perJenis benar', async () => {
  const s = await setup();
  const now = new Date('2026-12-10T03:00:00.000Z');
  const first = await createSetoran(
    s.db,
    s.petugas,
    { nasabahId: s.nasabah.id, items: [{ jenisSampahId: s.plastik.id, beratGram: 2500 }] },
    now,
  );
  await createSetoran(
    s.db,
    s.petugas,
    {
      nasabahId: s.nasabah.id,
      items: [
        { jenisSampahId: s.plastik.id, beratGram: 1000 },
        { jenisSampahId: s.kertas.id, beratGram: 5000 },
      ],
    },
    now,
  );
  await createPenarikan(s.db, s.petugas, { nasabahId: s.nasabah.id, nominal: 5000 }, now);
  await voidTransaksi(s.db, s.admin, first, 'salah input', now);

  expect(await getRekapBulanan(s.db, s.admin, 2026, 12)).toEqual({
    totalSetoran: 13000,
    totalBeratGram: 6000,
    totalPenarikan: 5000,
    jumlahTransaksiAktif: 2,
    jumlahDibatalkan: 1,
    perJenis: [
      { jenisSampahId: s.kertas.id, nama: 'Kertas', beratGram: 5000, total: 10000 },
      { jenisSampahId: s.plastik.id, nama: 'Plastik', beratGram: 1000, total: 3000 },
    ],
  });
});

test('rekap bulan kosong bernilai 0 dan bulan tidak valid ditolak', async () => {
  const s = await setup();
  expect(await getRekapBulanan(s.db, s.admin, 2026, 1)).toEqual({
    totalSetoran: 0,
    totalBeratGram: 0,
    totalPenarikan: 0,
    jumlahTransaksiAktif: 0,
    jumlahDibatalkan: 0,
    perJenis: [],
  });
  await expect(getRekapBulanan(s.db, s.admin, 2026, 13)).rejects.toMatchObject({ code: 'VALIDATION' });
  await expect(getRekapBulanan(s.db, s.admin, 2026, 0)).rejects.toMatchObject({ code: 'VALIDATION' });
  await expect(getRekapBulanan(s.db, s.admin, 2026.5, 1)).rejects.toMatchObject({ code: 'VALIDATION' });
});

test('petugas tidak bisa melihat laporan', async () => {
  const s = await setup();
  await expect(getRekapBulanan(s.db, s.petugas, 2026, 12)).rejects.toMatchObject({ code: 'FORBIDDEN' });
});

test('dashboard', async () => {
  const s = await setup();
  const budi = await createNasabah(s.db, s.petugas, { nama: 'Budi' });
  const citra = await createNasabah(s.db, s.petugas, { nama: 'Citra' });
  await setNasabahAktif(s.db, s.admin, citra.id, false);

  const lalu = new Date('2026-11-15T03:00:00.000Z');
  const now = new Date('2026-12-15T03:00:00.000Z');
  // bulan lalu: 4 kg plastik = 12.000
  await createSetoran(s.db, s.petugas, { nasabahId: s.nasabah.id, items: [{ jenisSampahId: s.plastik.id, beratGram: 4000 }] }, lalu);
  // bulan ini: 2 kg plastik = 6.000 (Ani), 3 kg kertas = 6.000 (Budi)
  await createSetoran(s.db, s.petugas, { nasabahId: s.nasabah.id, items: [{ jenisSampahId: s.plastik.id, beratGram: 2000 }] }, now);
  await createSetoran(s.db, s.petugas, { nasabahId: budi.id, items: [{ jenisSampahId: s.kertas.id, beratGram: 3000 }] }, now);
  await createPenarikan(s.db, s.petugas, { nasabahId: s.nasabah.id, nominal: 1000 }, now);
  for (let i = 0; i < 4; i++) {
    await createSetoran(
      s.db,
      s.petugas,
      { nasabahId: budi.id, items: [{ jenisSampahId: s.kertas.id, beratGram: 1000 }] },
      new Date(now.getTime() + (i + 1) * 60_000),
    );
  }

  const d = await getDashboard(s.db, now);
  expect(d.totalNasabahAktif).toBe(2);
  // saldo: Ani 12000+6000-1000 = 17000, Budi 6000+4*2000 = 14000
  expect(d.totalSaldo).toBe(31000);
  expect(d.setoranBulanIni).toBe(6000 + 6000 + 8000);
  expect(d.beratBulanIniGram).toBe(2000 + 3000 + 4000);
  expect(d.transaksiTerakhir).toHaveLength(5);
  const tgl = d.transaksiTerakhir.map((t) => t.tanggal);
  expect([...tgl].sort().reverse()).toEqual(tgl);
  expect(tgl[0]).toBe(new Date(now.getTime() + 4 * 60_000).toISOString());
});
