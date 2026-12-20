import type { Db } from '../../db/types';
import { AppError } from '../../lib/errors';
import { formatRupiah } from '../../lib/format';
import { assertCan } from '../auth/permissions';
import type { Actor } from '../auth/types';
import { hitungSubtotal, MAX_BERAT_GRAM } from './calc';
import { getSaldo } from './saldo';
import type {
  SetoranItem,
  StatusTransaksi,
  TipeTransaksi,
  TransaksiDetail,
  TransaksiListItem,
} from './types';

export type SetoranInput = {
  nasabahId: number;
  items: { jenisSampahId: number; beratGram: number }[];
  catatan?: string;
};
export type PenarikanInput = { nasabahId: number; nominal: number; catatan?: string };

const VALIDATION_MESSAGE = 'Periksa kembali isian Anda.';
const NOT_FOUND_MESSAGE = 'Transaksi tidak ditemukan.';
const BERAT_MESSAGE = 'Berat harus lebih dari 0 dan maksimal 1.000 kg';

function validation(errors: Record<string, string>): AppError {
  return new AppError('VALIDATION', VALIDATION_MESSAGE, errors);
}

function cleanCatatan(catatan: string | undefined): string | null {
  const c = (catatan ?? '').trim();
  return c === '' ? null : c;
}

// Pakai query langsung; dipanggil di dalam withTransactionAsync.
async function assertNasabahAktif(db: Db, nasabahId: number): Promise<void> {
  const row = await db.getFirstAsync<{ aktif: number }>('SELECT aktif FROM nasabah WHERE id = ?', [nasabahId]);
  if (!row) throw new AppError('NOT_FOUND', 'Nasabah tidak ditemukan.');
  if (row.aktif !== 1) throw validation({ nasabahId: 'Nasabah tidak aktif' });
}

function validateSetoran(input: SetoranInput): void {
  const errors: Record<string, string> = {};
  if (input.items.length === 0) {
    errors.items = 'Minimal 1 jenis sampah';
  } else {
    input.items.forEach((it, i) => {
      if (!Number.isSafeInteger(it.beratGram) || it.beratGram <= 0 || it.beratGram > MAX_BERAT_GRAM) {
        errors[`items.${i}.beratGram`] = BERAT_MESSAGE;
      }
    });
    if (new Set(input.items.map((it) => it.jenisSampahId)).size !== input.items.length) {
      errors.items = 'Jenis sampah tidak boleh duplikat';
    }
  }
  if (Object.keys(errors).length > 0) throw validation(errors);
}

export async function createSetoran(db: Db, actor: Actor, input: SetoranInput, now = new Date()): Promise<number> {
  assertCan(actor, 'transaksi.create');
  validateSetoran(input);
  const catatan = cleanCatatan(input.catatan);

  let id = 0;
  await db.withTransactionAsync(async () => {
    await assertNasabahAktif(db, input.nasabahId);
    const lines: { jenisSampahId: number; beratGram: number; hargaPerKg: number; subtotal: number }[] = [];
    for (const it of input.items) {
      const j = await db.getFirstAsync<{ harga_per_kg: number; aktif: number }>(
        'SELECT harga_per_kg, aktif FROM jenis_sampah WHERE id = ?',
        [it.jenisSampahId],
      );
      if (!j || j.aktif !== 1) throw validation({ items: 'Jenis sampah tidak ditemukan atau tidak aktif' });
      lines.push({
        jenisSampahId: it.jenisSampahId,
        beratGram: it.beratGram,
        hargaPerKg: j.harga_per_kg,
        subtotal: hitungSubtotal(it.beratGram, j.harga_per_kg),
      });
    }
    const total = lines.reduce((sum, l) => sum + l.subtotal, 0);
    if (total <= 0) throw validation({ items: 'Total setoran harus lebih dari Rp 0' });
    const res = await db.runAsync(
      "INSERT INTO transaksi (nasabah_id, tipe, total, tanggal, catatan, petugas_id, status) VALUES (?, 'setoran', ?, ?, ?, ?, 'aktif')",
      [input.nasabahId, total, now.toISOString(), catatan, actor.id],
    );
    id = res.lastInsertRowId;
    for (const l of lines) {
      await db.runAsync(
        'INSERT INTO setoran_detail (transaksi_id, jenis_sampah_id, berat_gram, harga_per_kg, subtotal) VALUES (?, ?, ?, ?, ?)',
        [id, l.jenisSampahId, l.beratGram, l.hargaPerKg, l.subtotal],
      );
    }
  });
  return id;
}

export async function createPenarikan(db: Db, actor: Actor, input: PenarikanInput, now = new Date()): Promise<number> {
  assertCan(actor, 'transaksi.create');
  if (!Number.isSafeInteger(input.nominal) || input.nominal <= 0) {
    throw validation({ nominal: 'Nominal harus lebih dari 0' });
  }
  const catatan = cleanCatatan(input.catatan);

  let id = 0;
  await db.withTransactionAsync(async () => {
    await assertNasabahAktif(db, input.nasabahId);
    const saldo = await getSaldo(db, input.nasabahId);
    if (input.nominal > saldo) {
      throw new AppError('INSUFFICIENT_BALANCE', `Saldo tidak cukup. Saldo saat ini ${formatRupiah(saldo)}.`);
    }
    const res = await db.runAsync(
      "INSERT INTO transaksi (nasabah_id, tipe, total, tanggal, catatan, petugas_id, status) VALUES (?, 'penarikan', ?, ?, ?, ?, 'aktif')",
      [input.nasabahId, input.nominal, now.toISOString(), catatan, actor.id],
    );
    id = res.lastInsertRowId;
  });
  return id;
}

type ListRow = {
  id: number;
  nasabah_id: number;
  nasabah_kode: string;
  nasabah_nama: string;
  tipe: TipeTransaksi;
  total: number;
  tanggal: string;
  status: StatusTransaksi;
  petugas_nama: string;
};

const LIST_SELECT = `SELECT t.id, t.nasabah_id, n.kode AS nasabah_kode, n.nama AS nasabah_nama, t.tipe, t.total,
  t.tanggal, t.status, u.nama AS petugas_nama
  FROM transaksi t JOIN nasabah n ON n.id = t.nasabah_id JOIN users u ON u.id = t.petugas_id`;

function toListItem(r: ListRow): TransaksiListItem {
  return {
    id: r.id,
    nasabahId: r.nasabah_id,
    nasabahKode: r.nasabah_kode,
    nasabahNama: r.nasabah_nama,
    tipe: r.tipe,
    total: r.total,
    tanggal: r.tanggal,
    status: r.status,
    petugasNama: r.petugas_nama,
  };
}

export async function listTransaksi(
  db: Db,
  filter: { nasabahId?: number; tipe?: TipeTransaksi; status?: StatusTransaksi; limit?: number } = {},
): Promise<TransaksiListItem[]> {
  const conds: string[] = [];
  const params: (string | number)[] = [];
  if (filter.nasabahId !== undefined) {
    conds.push('t.nasabah_id = ?');
    params.push(filter.nasabahId);
  }
  if (filter.tipe !== undefined) {
    conds.push('t.tipe = ?');
    params.push(filter.tipe);
  }
  if (filter.status !== undefined) {
    conds.push('t.status = ?');
    params.push(filter.status);
  }
  const where = conds.length > 0 ? ` WHERE ${conds.join(' AND ')}` : '';
  let limit = '';
  if (filter.limit !== undefined) {
    limit = ' LIMIT ?';
    params.push(filter.limit);
  }
  const rows = await db.getAllAsync<ListRow>(`${LIST_SELECT}${where} ORDER BY t.tanggal DESC, t.id DESC${limit}`, params);
  return rows.map(toListItem);
}

type DetailRow = ListRow & {
  catatan: string | null;
  void_by_nama: string | null;
  void_reason: string | null;
  void_at: string | null;
};

type ItemRow = {
  jenis_sampah_id: number;
  nama: string;
  berat_gram: number;
  harga_per_kg: number;
  subtotal: number;
};

export async function getTransaksiDetail(db: Db, id: number): Promise<TransaksiDetail> {
  const row = await db.getFirstAsync<DetailRow>(
    `SELECT t.id, t.nasabah_id, n.kode AS nasabah_kode, n.nama AS nasabah_nama, t.tipe, t.total, t.tanggal, t.status,
      u.nama AS petugas_nama, t.catatan, vu.nama AS void_by_nama, t.void_reason, t.void_at
      FROM transaksi t JOIN nasabah n ON n.id = t.nasabah_id JOIN users u ON u.id = t.petugas_id
      LEFT JOIN users vu ON vu.id = t.void_by WHERE t.id = ?`,
    [id],
  );
  if (!row) throw new AppError('NOT_FOUND', NOT_FOUND_MESSAGE);
  const itemRows = await db.getAllAsync<ItemRow>(
    `SELECT d.jenis_sampah_id, j.nama, d.berat_gram, d.harga_per_kg, d.subtotal
      FROM setoran_detail d JOIN jenis_sampah j ON j.id = d.jenis_sampah_id
      WHERE d.transaksi_id = ? ORDER BY j.nama, d.id`,
    [id],
  );
  const items: SetoranItem[] = itemRows.map((r) => ({
    jenisSampahId: r.jenis_sampah_id,
    jenisSampahNama: r.nama,
    beratGram: r.berat_gram,
    hargaPerKg: r.harga_per_kg,
    subtotal: r.subtotal,
  }));
  return {
    ...toListItem(row),
    catatan: row.catatan,
    items,
    voidByNama: row.void_by_nama,
    voidReason: row.void_reason,
    voidAt: row.void_at,
  };
}

export async function voidTransaksi(db: Db, actor: Actor, id: number, reason: string, now = new Date()): Promise<void> {
  assertCan(actor, 'transaksi.void');
  const trimmed = reason.trim();
  if (trimmed.length < 5) throw validation({ reason: 'Alasan minimal 5 karakter' });

  await db.withTransactionAsync(async () => {
    const t = await db.getFirstAsync<{ nasabah_id: number; tipe: TipeTransaksi; total: number; status: StatusTransaksi }>(
      'SELECT nasabah_id, tipe, total, status FROM transaksi WHERE id = ?',
      [id],
    );
    if (!t) throw new AppError('NOT_FOUND', NOT_FOUND_MESSAGE);
    if (t.status !== 'aktif') throw new AppError('CONFLICT', 'Transaksi sudah dibatalkan.');
    if (t.tipe === 'setoran') {
      const saldo = await getSaldo(db, t.nasabah_id);
      if (saldo - t.total < 0) {
        throw new AppError('INSUFFICIENT_BALANCE', 'Saldo tidak cukup. Batalkan penarikan terkait terlebih dahulu.');
      }
    }
    await db.runAsync(
      "UPDATE transaksi SET status = 'dibatalkan', void_by = ?, void_reason = ?, void_at = ? WHERE id = ?",
      [actor.id, trimmed, now.toISOString(), id],
    );
  });
}
