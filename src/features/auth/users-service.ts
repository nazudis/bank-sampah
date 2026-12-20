import type { Db } from '../../db/types';
import { AppError } from '../../lib/errors';
import { hashPassword, verifyPassword } from './hashing';
import { assertCan } from './permissions';
import type { LoginThrottle } from './throttle';
import type { Actor, Hasher, Role, User } from './types';
import { namaError, normalizeUsername, passwordError, usernameError } from './validation';

export type UserInput = { nama: string; username: string; password: string };

type UserRow = {
  id: number;
  nama: string;
  username: string;
  role: Role;
  aktif: number;
  created_at: string;
};

type CredentialRow = UserRow & { password_hash: string; salt: string };

const USER_COLS = 'id, nama, username, role, aktif, created_at';
const VALIDATION_MESSAGE = 'Periksa kembali isian Anda.';

function toUser(row: UserRow): User {
  return {
    id: row.id,
    nama: row.nama,
    username: row.username,
    role: row.role,
    aktif: row.aktif === 1,
    createdAt: row.created_at,
  };
}

function throwIfErrors(errors: Record<string, string>): void {
  if (Object.keys(errors).length > 0) {
    throw new AppError('VALIDATION', VALIDATION_MESSAGE, errors);
  }
}

function validateInput(input: UserInput, username: string): Record<string, string> {
  const errors: Record<string, string> = {};
  const n = namaError(input.nama);
  if (n) errors.nama = n;
  const u = usernameError(username);
  if (u) errors.username = u;
  const p = passwordError(input.password);
  if (p) errors.password = p;
  return errors;
}

export async function countUsers(db: Db): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM users');
  return row?.n ?? 0;
}

export function isUsernameUnique(e: unknown): boolean {
  const msg = (e as { message?: unknown } | null)?.message;
  return typeof msg === 'string' && /UNIQUE constraint failed: users\.username/i.test(msg);
}

async function insertUser(
  db: Db,
  hasher: Hasher,
  input: UserInput,
  role: Role,
  opts: { onlyIfEmpty?: boolean } = {},
): Promise<User> {
  const username = normalizeUsername(input.username);
  throwIfErrors(validateInput(input, username));

  const salt = hasher.randomHex(16);
  const hash = await hashPassword(hasher, input.password, salt);
  const createdAt = new Date().toISOString();
  const nama = input.nama.trim();

  let created: User | null = null;
  try {
    await db.withTransactionAsync(async () => {
      if (opts.onlyIfEmpty && (await countUsers(db)) > 0) {
        throw new AppError('CONFLICT', 'Admin sudah dibuat.');
      }
      const dup = await db.getFirstAsync<{ id: number }>('SELECT id FROM users WHERE username = ?', [username]);
      if (dup) throwIfErrors({ username: 'Username sudah dipakai' });
      const res = await db.runAsync(
        'INSERT INTO users (nama, username, password_hash, salt, role, aktif, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
        [nama, username, hash, salt, role, createdAt],
      );
      created = { id: res.lastInsertRowId, nama, username, role, aktif: true, createdAt };
    });
  } catch (e) {
    if (isUsernameUnique(e)) throwIfErrors({ username: 'Username sudah dipakai' });
    throw e;
  }
  return created as unknown as User;
}

export async function setupAdmin(db: Db, hasher: Hasher, input: UserInput): Promise<User> {
  return insertUser(db, hasher, input, 'admin', { onlyIfEmpty: true });
}

export async function login(
  db: Db,
  hasher: Hasher,
  throttle: LoginThrottle,
  username: string,
  password: string,
): Promise<User> {
  throttle.check();
  const row = await db.getFirstAsync<CredentialRow>(
    `SELECT ${USER_COLS}, password_hash, salt FROM users WHERE username = ?`,
    [normalizeUsername(username)],
  );
  const ok = row !== null && row.aktif === 1 && (await verifyPassword(hasher, password, row.salt, row.password_hash));
  if (!ok || row === null) {
    throttle.recordFailure();
    throw new AppError('AUTH_FAILED', 'Username atau password salah');
  }
  throttle.reset();
  return toUser(row);
}

export async function getActiveUser(db: Db, id: number): Promise<User | null> {
  const row = await db.getFirstAsync<UserRow>(`SELECT ${USER_COLS} FROM users WHERE id = ? AND aktif = 1`, [id]);
  return row ? toUser(row) : null;
}

export async function changePassword(
  db: Db,
  hasher: Hasher,
  actor: Actor,
  oldPassword: string,
  newPassword: string,
): Promise<void> {
  const row = await db.getFirstAsync<{ password_hash: string; salt: string }>(
    'SELECT password_hash, salt FROM users WHERE id = ?',
    [actor.id],
  );
  if (!row) throw new AppError('NOT_FOUND', 'User tidak ditemukan.');
  const errors: Record<string, string> = {};
  if (!(await verifyPassword(hasher, oldPassword, row.salt, row.password_hash))) {
    errors.oldPassword = 'Password lama salah';
  }
  const p = passwordError(newPassword);
  if (p) errors.newPassword = p;
  throwIfErrors(errors);

  const salt = hasher.randomHex(16);
  const hash = await hashPassword(hasher, newPassword, salt);
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?', [hash, salt, actor.id]);
  });
}

export async function listUsers(db: Db, actor: Actor): Promise<User[]> {
  assertCan(actor, 'user.manage');
  const rows = await db.getAllAsync<UserRow>(`SELECT ${USER_COLS} FROM users ORDER BY nama`);
  return rows.map(toUser);
}

export async function createPetugas(db: Db, hasher: Hasher, actor: Actor, input: UserInput): Promise<User> {
  assertCan(actor, 'user.manage');
  return insertUser(db, hasher, input, 'petugas');
}

export async function resetPassword(
  db: Db,
  hasher: Hasher,
  actor: Actor,
  userId: number,
  newPassword: string,
): Promise<void> {
  assertCan(actor, 'user.manage');
  const p = passwordError(newPassword);
  if (p) throwIfErrors({ newPassword: p });
  const exists = await db.getFirstAsync<{ id: number }>('SELECT id FROM users WHERE id = ?', [userId]);
  if (!exists) throw new AppError('NOT_FOUND', 'User tidak ditemukan.');

  const salt = hasher.randomHex(16);
  const hash = await hashPassword(hasher, newPassword, salt);
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?', [hash, salt, userId]);
  });
}

export async function setUserAktif(db: Db, actor: Actor, userId: number, aktif: boolean): Promise<void> {
  assertCan(actor, 'user.manage');
  if (!aktif && actor.id === userId) {
    throw new AppError('CONFLICT', 'Anda tidak dapat menonaktifkan akun sendiri.');
  }
  await db.withTransactionAsync(async () => {
    const target = await db.getFirstAsync<{ role: Role; aktif: number }>(
      'SELECT role, aktif FROM users WHERE id = ?',
      [userId],
    );
    if (!target) throw new AppError('NOT_FOUND', 'User tidak ditemukan.');
    if (!aktif && target.role === 'admin' && target.aktif === 1) {
      const others = await db.getFirstAsync<{ n: number }>(
        "SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND aktif = 1 AND id <> ?",
        [userId],
      );
      if ((others?.n ?? 0) === 0) {
        throw new AppError('CONFLICT', 'Minimal harus ada satu admin aktif.');
      }
    }
    await db.runAsync('UPDATE users SET aktif = ? WHERE id = ?', [aktif ? 1 : 0, userId]);
  });
}
