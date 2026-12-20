import type { Db } from '../../db/types';
import { AppError } from '../../lib/errors';
import { assertCan } from '../auth/permissions';
import type { Actor } from '../auth/types';
import type { JenisSampah, JenisSampahInput } from './types';

type JenisRow = { id: number; nama: string; harga_per_kg: number; aktif: number };

const MAX_HARGA_PER_KG = 10_000_000;
const COLS = 'id, nama, harga_per_kg, aktif';
const VALIDATION_MESSAGE = 'Periksa kembali isian Anda.';
const NOT_FOUND_MESSAGE = 'Jenis sampah tidak ditemukan.';
const DUPLICATE_MESSAGE = 'Nama jenis sampah sudah ada';

function toJenis(row: JenisRow): JenisSampah {
  return { id: row.id, nama: row.nama, hargaPerKg: row.harga_per_kg, aktif: row.aktif === 1 };
}

function throwIfErrors(errors: Record<string, string>): void {
  if (Object.keys(errors).length > 0) {
    throw new AppError('VALIDATION', VALIDATION_MESSAGE, errors);
  }
}

function validateInput(input: JenisSampahInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.nama.trim() === '') errors.nama = 'Nama jenis sampah wajib diisi';
  if (!Number.isSafeInteger(input.hargaPerKg) || input.hargaPerKg <= 0) {
    errors.hargaPerKg = 'Harga per kg harus bilangan bulat lebih dari 0';
  } else if (input.hargaPerKg > MAX_HARGA_PER_KG) {
    errors.hargaPerKg = 'Harga maksimal Rp 10.000.000 per kg';
  }
  return errors;
}

export function isJenisNamaUnique(e: unknown): boolean {
  const msg = (e as { message?: unknown } | null)?.message;
  return typeof msg === 'string' && /UNIQUE constraint failed: jenis_sampah\.nama/i.test(msg);
}

export async function listJenisSampah(db: Db, opts: { hanyaAktif?: boolean } = {}): Promise<JenisSampah[]> {
  const where = opts.hanyaAktif ? 'WHERE aktif = 1 ' : '';
  const rows = await db.getAllAsync<JenisRow>(`SELECT ${COLS} FROM jenis_sampah ${where}ORDER BY nama`);
  return rows.map(toJenis);
}

export async function getJenisSampah(db: Db, id: number): Promise<JenisSampah> {
  const row = await db.getFirstAsync<JenisRow>(`SELECT ${COLS} FROM jenis_sampah WHERE id = ?`, [id]);
  if (!row) throw new AppError('NOT_FOUND', NOT_FOUND_MESSAGE);
  return toJenis(row);
}

export async function createJenisSampah(db: Db, actor: Actor, input: JenisSampahInput): Promise<JenisSampah> {
  assertCan(actor, 'jenisSampah.manage');
  throwIfErrors(validateInput(input));
  const nama = input.nama.trim();

  let id = 0;
  try {
    await db.withTransactionAsync(async () => {
      const dup = await db.getFirstAsync<{ id: number }>('SELECT id FROM jenis_sampah WHERE nama = ?', [nama]);
      if (dup) throwIfErrors({ nama: DUPLICATE_MESSAGE });
      const res = await db.runAsync('INSERT INTO jenis_sampah (nama, harga_per_kg, aktif) VALUES (?, ?, 1)', [
        nama,
        input.hargaPerKg,
      ]);
      id = res.lastInsertRowId;
    });
  } catch (e) {
    if (isJenisNamaUnique(e)) throwIfErrors({ nama: DUPLICATE_MESSAGE });
    throw e;
  }
  return { id, nama, hargaPerKg: input.hargaPerKg, aktif: true };
}

export async function updateJenisSampah(
  db: Db,
  actor: Actor,
  id: number,
  input: JenisSampahInput,
): Promise<JenisSampah> {
  assertCan(actor, 'jenisSampah.manage');
  throwIfErrors(validateInput(input));
  const nama = input.nama.trim();

  let aktif = true;
  try {
    await db.withTransactionAsync(async () => {
      const current = await db.getFirstAsync<{ aktif: number }>('SELECT aktif FROM jenis_sampah WHERE id = ?', [id]);
      if (!current) throw new AppError('NOT_FOUND', NOT_FOUND_MESSAGE);
      const dup = await db.getFirstAsync<{ id: number }>('SELECT id FROM jenis_sampah WHERE nama = ? AND id != ?', [
        nama,
        id,
      ]);
      if (dup) throwIfErrors({ nama: DUPLICATE_MESSAGE });
      await db.runAsync('UPDATE jenis_sampah SET nama = ?, harga_per_kg = ? WHERE id = ?', [
        nama,
        input.hargaPerKg,
        id,
      ]);
      aktif = current.aktif === 1;
    });
  } catch (e) {
    if (isJenisNamaUnique(e)) throwIfErrors({ nama: DUPLICATE_MESSAGE });
    throw e;
  }
  return { id, nama, hargaPerKg: input.hargaPerKg, aktif };
}

export async function setJenisSampahAktif(db: Db, actor: Actor, id: number, aktif: boolean): Promise<void> {
  assertCan(actor, 'jenisSampah.manage');
  await db.withTransactionAsync(async () => {
    const res = await db.runAsync('UPDATE jenis_sampah SET aktif = ? WHERE id = ?', [aktif ? 1 : 0, id]);
    if (res.changes === 0) throw new AppError('NOT_FOUND', NOT_FOUND_MESSAGE);
  });
}
