import { createTestDb } from '../../../test/node-db';

const tick = () => new Promise((r) => setTimeout(r, 5));

test('transaksi bersamaan berjalan berurutan', async () => {
  const db = await createTestDb();
  const log: string[] = [];
  const mk = (name: string) => async () => {
    log.push(`${name}:start`);
    await tick();
    log.push(`${name}:end`);
  };
  await Promise.all([db.withTransactionAsync(mk('a')), db.withTransactionAsync(mk('b'))]);
  expect(log).toEqual(['a:start', 'a:end', 'b:start', 'b:end']);
});

test('transaksi yang gagal di-rollback dan tidak memblokir berikutnya', async () => {
  const db = await createTestDb();
  const insert = (u: string) =>
    db.runAsync(
      "INSERT INTO users (nama, username, password_hash, salt, role, aktif, created_at) VALUES ('N', ?, 'h', 's', 'admin', 1, 'x')",
      [u],
    );
  const failing = db.withTransactionAsync(async () => {
    await insert('gagal');
    throw new Error('boom');
  });
  const next = db.withTransactionAsync(async () => {
    await insert('ok');
  });
  await expect(failing).rejects.toThrow('boom');
  await expect(next).resolves.toBeUndefined();
  const rows = await db.getAllAsync<{ username: string }>('SELECT username FROM users');
  expect(rows.map((r) => r.username)).toEqual(['ok']);
});
