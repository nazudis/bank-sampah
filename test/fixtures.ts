import { hashPassword } from '../src/features/auth/hashing';
import type { Role, User } from '../src/features/auth/types';
import type { Db } from '../src/db/types';
import { nodeHasher } from './node-hasher';

async function seedUser(db: Db, nama: string, username: string, role: Role): Promise<User> {
  const salt = nodeHasher.randomHex(16);
  const hash = await hashPassword(nodeHasher, 'rahasia1', salt);
  const createdAt = new Date().toISOString();
  const res = await db.runAsync(
    'INSERT INTO users (nama, username, password_hash, salt, role, aktif, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)',
    [nama, username, hash, salt, role, createdAt],
  );
  return { id: res.lastInsertRowId, nama, username, role, aktif: true, createdAt };
}

export function seedAdmin(db: Db, username = 'admin'): Promise<User> {
  return seedUser(db, 'Admin Utama', username, 'admin');
}

export function seedPetugas(db: Db, username = 'petugas'): Promise<User> {
  return seedUser(db, 'Petugas Satu', username, 'petugas');
}
