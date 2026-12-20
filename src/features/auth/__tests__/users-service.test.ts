import { createTestDb } from '../../../../test/node-db';
import { seedAdmin, seedPetugas } from '../../../../test/fixtures';
import { nodeHasher } from '../../../../test/node-hasher';
import { createLoginThrottle } from '../throttle';
import {
  changePassword,
  countUsers,
  createPetugas,
  getActiveUser,
  isUsernameUnique,
  listUsers,
  login,
  resetPassword,
  setUserAktif,
  setupAdmin,
} from '../users-service';

const th = () => createLoginThrottle({ now: () => 0 });

test('setupAdmin hanya sekali, role admin, password ter-hash', async () => {
  const db = await createTestDb();
  expect(await countUsers(db)).toBe(0);
  const u = await setupAdmin(db, nodeHasher, { nama: 'Admin Utama', username: 'Admin', password: 'rahasia1' });
  expect(u).toMatchObject({ username: 'admin', role: 'admin', aktif: true });
  expect(await countUsers(db)).toBe(1);
  const row = await db.getFirstAsync<{ password_hash: string }>('SELECT password_hash FROM users');
  expect(row?.password_hash).not.toContain('rahasia1');
  await expect(setupAdmin(db, nodeHasher, { nama: 'Lain', username: 'lain', password: 'rahasia1' }))
    .rejects.toMatchObject({ code: 'CONFLICT' });
});

test('setupAdmin memvalidasi input dengan fieldErrors', async () => {
  const db = await createTestDb();
  await expect(setupAdmin(db, nodeHasher, { nama: 'A', username: 'x', password: '1' }))
    .rejects.toMatchObject({
      code: 'VALIDATION',
      fieldErrors: expect.objectContaining({
        nama: expect.any(String),
        username: expect.any(String),
        password: expect.any(String),
      }),
    });
});

test('login tanpa beda huruf besar/kecil pada username', async () => {
  const db = await createTestDb();
  await seedAdmin(db);
  await expect(login(db, nodeHasher, th(), 'ADMIN', 'rahasia1')).resolves.toMatchObject({ username: 'admin' });
});

test('login gagal: pesan sama untuk username tak dikenal, password salah, akun nonaktif', async () => {
  const db = await createTestDb();
  const a = await seedAdmin(db);
  const p = await seedPetugas(db);
  await setUserAktif(db, a, p.id, false);
  for (const [u, pw] of [['siapa', 'rahasia1'], ['admin', 'salah123'], ['petugas', 'rahasia1']]) {
    await expect(login(db, nodeHasher, th(), u, pw))
      .rejects.toMatchObject({ code: 'AUTH_FAILED', message: 'Username atau password salah' });
  }
});

test('5 kali gagal lalu LOCKED, bahkan dengan password benar', async () => {
  const db = await createTestDb();
  await seedAdmin(db);
  const t = th();
  for (let i = 0; i < 5; i++) {
    await expect(login(db, nodeHasher, t, 'admin', 'salah123')).rejects.toMatchObject({ code: 'AUTH_FAILED' });
  }
  await expect(login(db, nodeHasher, t, 'admin', 'rahasia1')).rejects.toMatchObject({ code: 'LOCKED' });
});

test('getActiveUser null untuk user nonaktif atau tidak ada', async () => {
  const db = await createTestDb();
  const a = await seedAdmin(db);
  const p = await seedPetugas(db);
  expect(await getActiveUser(db, p.id)).toMatchObject({ id: p.id });
  await setUserAktif(db, a, p.id, false);
  expect(await getActiveUser(db, p.id)).toBeNull();
  expect(await getActiveUser(db, 999)).toBeNull();
});

test('changePassword menolak password lama yang salah', async () => {
  const db = await createTestDb();
  const a = await seedAdmin(db);
  await expect(changePassword(db, nodeHasher, a, 'salah123', 'barubaru'))
    .rejects.toMatchObject({ code: 'VALIDATION', fieldErrors: { oldPassword: 'Password lama salah' } });
  await changePassword(db, nodeHasher, a, 'rahasia1', 'barubaru');
  await expect(login(db, nodeHasher, th(), 'admin', 'barubaru')).resolves.toBeDefined();
});

test('petugas tidak bisa mengelola user', async () => {
  const db = await createTestDb();
  await seedAdmin(db);
  const p = await seedPetugas(db);
  await expect(listUsers(db, p)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(createPetugas(db, nodeHasher, p, { nama: 'Budi', username: 'budi', password: 'rahasia1' }))
    .rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(resetPassword(db, nodeHasher, p, p.id, 'barubaru')).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(setUserAktif(db, p, p.id, false)).rejects.toMatchObject({ code: 'FORBIDDEN' });
});

test('createPetugas: username duplikat (tanpa beda huruf) ditolak', async () => {
  const db = await createTestDb();
  const a = await seedAdmin(db);
  await expect(createPetugas(db, nodeHasher, a, { nama: 'Admin Dua', username: 'ADMIN', password: 'rahasia1' }))
    .rejects.toMatchObject({ code: 'VALIDATION', fieldErrors: { username: 'Username sudah dipakai' } });
});

test('createPetugas membuat petugas aktif yang bisa login; listUsers urut nama', async () => {
  const db = await createTestDb();
  const a = await seedAdmin(db);
  const p = await createPetugas(db, nodeHasher, a, { nama: 'Budi Santoso', username: 'Budi', password: 'rahasia1' });
  expect(p).toMatchObject({ username: 'budi', role: 'petugas', aktif: true });
  await expect(login(db, nodeHasher, th(), 'budi', 'rahasia1')).resolves.toMatchObject({ id: p.id });
  const list = await listUsers(db, a);
  expect(list.map((u) => u.nama)).toEqual(['Admin Utama', 'Budi Santoso']);
});

test('resetPassword mengganti password, memvalidasi, dan NOT_FOUND', async () => {
  const db = await createTestDb();
  const a = await seedAdmin(db);
  const p = await seedPetugas(db);
  await expect(resetPassword(db, nodeHasher, a, p.id, '1'))
    .rejects.toMatchObject({ code: 'VALIDATION', fieldErrors: { newPassword: expect.any(String) } });
  await expect(resetPassword(db, nodeHasher, a, 999, 'barubaru')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  await resetPassword(db, nodeHasher, a, p.id, 'barubaru');
  await expect(login(db, nodeHasher, th(), 'petugas', 'barubaru')).resolves.toBeDefined();
  await expect(login(db, nodeHasher, th(), 'petugas', 'rahasia1')).rejects.toMatchObject({ code: 'AUTH_FAILED' });
});

test('setUserAktif pada user yang tidak ada: NOT_FOUND', async () => {
  const db = await createTestDb();
  const a = await seedAdmin(db);
  await expect(setUserAktif(db, a, 999, false)).rejects.toMatchObject({ code: 'NOT_FOUND' });
});

test('admin tidak bisa menonaktifkan diri sendiri', async () => {
  const db = await createTestDb();
  const a = await seedAdmin(db);
  await expect(setUserAktif(db, a, a.id, false))
    .rejects.toMatchObject({ code: 'CONFLICT', message: 'Anda tidak dapat menonaktifkan akun sendiri.' });
});

test('admin aktif terakhir tidak bisa dinonaktifkan', async () => {
  const db = await createTestDb();
  const a = await seedAdmin(db);
  const b = await seedAdmin(db, 'admin2');
  await db.runAsync('UPDATE users SET aktif = 0 WHERE id = ?', [a.id]); // A nonaktif, B admin aktif terakhir
  await expect(setUserAktif(db, a, b.id, false))
    .rejects.toMatchObject({ code: 'CONFLICT', message: 'Minimal harus ada satu admin aktif.' });
  await db.runAsync('UPDATE users SET aktif = 1 WHERE id = ?', [a.id]);
  await expect(setUserAktif(db, a, b.id, false)).resolves.toBeUndefined(); // masih ada A
});

test('setUserAktif dapat mengaktifkan kembali', async () => {
  const db = await createTestDb();
  const a = await seedAdmin(db);
  const p = await seedPetugas(db);
  await setUserAktif(db, a, p.id, false);
  await setUserAktif(db, a, p.id, true);
  expect(await getActiveUser(db, p.id)).toMatchObject({ id: p.id });
});

test('dua setupAdmin bersamaan: hanya satu yang berhasil', async () => {
  const db = await createTestDb();
  const results = await Promise.allSettled([
    setupAdmin(db, nodeHasher, { nama: 'Admin Satu', username: 'admin1', password: 'rahasia1' }),
    setupAdmin(db, nodeHasher, { nama: 'Admin Dua', username: 'admin2', password: 'rahasia1' }),
  ]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(await countUsers(db)).toBe(1);
  const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
  expect(rejected.reason).toMatchObject({ code: 'CONFLICT' });
});

test('dua createPetugas bersamaan dengan username sama: hanya satu baris', async () => {
  const db = await createTestDb();
  const a = await seedAdmin(db);
  const input = { nama: 'Budi Santoso', username: 'budi', password: 'rahasia1' };
  const results = await Promise.allSettled([
    createPetugas(db, nodeHasher, a, input),
    createPetugas(db, nodeHasher, a, input),
  ]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
  expect(rejected.reason).toMatchObject({
    code: 'VALIDATION',
    fieldErrors: { username: 'Username sudah dipakai' },
  });
  const row = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM users WHERE username = 'budi'");
  expect(row?.n).toBe(1);
});

test('isUsernameUnique mengenali error UNIQUE username asli, bukan error lain', async () => {
  const db = await createTestDb();
  await seedAdmin(db);
  const insert = (username: string, nama: string | null) =>
    db.runAsync(
      "INSERT INTO users (nama, username, password_hash, salt, role, aktif, created_at) VALUES (?, ?, 'h', 's', 'admin', 1, 'x')",
      [nama, username],
    );
  const dupErr = await insert('ADMIN', 'Dup').catch((e) => e);
  expect(isUsernameUnique(dupErr)).toBe(true);
  const nullErr = await insert('lain', null).catch((e) => e);
  expect(nullErr).toBeDefined();
  expect(isUsernameUnique(nullErr)).toBe(false);
  expect(isUsernameUnique(new Error('boom'))).toBe(false);
  expect(isUsernameUnique(null)).toBe(false);
});
