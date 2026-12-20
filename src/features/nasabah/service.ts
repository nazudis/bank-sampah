import type { Db } from '../../db/types';
import { AppError } from '../../lib/errors';
import { escapeLike } from '../../lib/like';
import { assertCan } from '../auth/permissions';
import type { Actor } from '../auth/types';
import { namaError } from '../auth/validation';
import { getSaldo } from '../transaksi/saldo';
import type { Nasabah, NasabahInput } from './types';

type NasabahRow = {
  id: number;
  kode: string;
  nama: string;
  no_hp: string | null;
  alamat: string | null;
  aktif: number;
  created_at: string;
};

const COLS = 'id, kode, nama, no_hp, alamat, aktif, created_at';
const VALIDATION_MESSAGE = 'Periksa kembali isian Anda.';
const NOT_FOUND_MESSAGE = 'Nasabah tidak ditemukan.';
const SALDO_MESSAGE = 'Saldo nasabah harus Rp 0 sebelum dinonaktifkan.';
const NO_HP_MESSAGE = 'No. HP harus 10–15 digit angka';

function toNasabah(row: NasabahRow): Nasabah {
  return {
    id: row.id,
    kode: row.kode,
    nama: row.nama,
    noHp: row.no_hp,
    alamat: row.alamat,
    aktif: row.aktif === 1,
    createdAt: row.created_at,
  };
}

function throwIfErrors(errors: Record<string, string>): void {
  if (Object.keys(errors).length > 0) {
    throw new AppError('VALIDATION', VALIDATION_MESSAGE, errors);
  }
}

function normalize(input: NasabahInput): { nama: string; noHp: string | null; alamat: string | null } {
  const errors: Record<string, string> = {};
  const namaErr = namaError(input.nama);
  if (namaErr) errors.nama = namaErr;
  const noHp = (input.noHp ?? '').trim();
  if (noHp !== '' && !/^\d{10,15}$/.test(noHp)) errors.noHp = NO_HP_MESSAGE;
  throwIfErrors(errors);
  const alamat = (input.alamat ?? '').trim();
  return { nama: input.nama.trim(), noHp: noHp === '' ? null : noHp, alamat: alamat === '' ? null : alamat };
}

export async function listNasabah(db: Db, opts: { query?: string; aktif?: boolean } = {}): Promise<Nasabah[]> {
  const conds: string[] = [];
  const params: (string | number)[] = [];
  const q = (opts.query ?? '').trim();
  if (q !== '') {
    const like = `%${escapeLike(q)}%`;
    conds.push("(nama LIKE ? ESCAPE '\\' OR kode LIKE ? ESCAPE '\\')");
    params.push(like, like);
  }
  if (opts.aktif !== undefined) {
    conds.push('aktif = ?');
    params.push(opts.aktif ? 1 : 0);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')} ` : '';
  const rows = await db.getAllAsync<NasabahRow>(`SELECT ${COLS} FROM nasabah ${where}ORDER BY nama, id`, params);
  return rows.map(toNasabah);
}

export async function getNasabah(db: Db, id: number): Promise<Nasabah> {
  const row = await db.getFirstAsync<NasabahRow>(`SELECT ${COLS} FROM nasabah WHERE id = ?`, [id]);
  if (!row) throw new AppError('NOT_FOUND', NOT_FOUND_MESSAGE);
  return toNasabah(row);
}

export async function createNasabah(db: Db, actor: Actor, input: NasabahInput): Promise<Nasabah> {
  assertCan(actor, 'nasabah.manage');
  const v = normalize(input);

  let id = 0;
  await db.withTransactionAsync(async () => {
    const res = await db.runAsync(
      "INSERT INTO nasabah (kode, nama, no_hp, alamat, aktif, created_at) VALUES ('TMP-' || hex(randomblob(8)), ?, ?, ?, 1, ?)",
      [v.nama, v.noHp, v.alamat, new Date().toISOString()],
    );
    id = res.lastInsertRowId;
    await db.runAsync("UPDATE nasabah SET kode = printf('NSB-%04d', id) WHERE id = ?", [id]);
  });
  return getNasabah(db, id);
}

export async function updateNasabah(db: Db, actor: Actor, id: number, input: NasabahInput): Promise<Nasabah> {
  assertCan(actor, 'nasabah.manage');
  const v = normalize(input);
  await db.withTransactionAsync(async () => {
    const res = await db.runAsync('UPDATE nasabah SET nama = ?, no_hp = ?, alamat = ? WHERE id = ?', [
      v.nama,
      v.noHp,
      v.alamat,
      id,
    ]);
    if (res.changes === 0) throw new AppError('NOT_FOUND', NOT_FOUND_MESSAGE);
  });
  return getNasabah(db, id);
}

export async function setNasabahAktif(db: Db, actor: Actor, id: number, aktif: boolean): Promise<void> {
  assertCan(actor, 'nasabah.manage');
  if (aktif) {
    await db.withTransactionAsync(async () => {
      const res = await db.runAsync('UPDATE nasabah SET aktif = 1 WHERE id = ?', [id]);
      if (res.changes === 0) throw new AppError('NOT_FOUND', NOT_FOUND_MESSAGE);
    });
    return;
  }
  await db.withTransactionAsync(async () => {
    const row = await db.getFirstAsync<{ id: number }>('SELECT id FROM nasabah WHERE id = ?', [id]);
    if (!row) throw new AppError('NOT_FOUND', NOT_FOUND_MESSAGE);
    if ((await getSaldo(db, id)) !== 0) throw new AppError('CONFLICT', SALDO_MESSAGE);
    await db.runAsync('UPDATE nasabah SET aktif = 0 WHERE id = ?', [id]);
  });
}
