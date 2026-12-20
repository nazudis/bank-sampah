# Sistem Informasi Bank Sampah — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplikasi Expo (Android/iOS) untuk petugas bank sampah: nasabah, jenis sampah, setoran, penarikan, void, dashboard, laporan bulanan, dengan login dan role Admin/Petugas. Datanya di SQLite lokal.

**Architecture:** Logika bisnis ada di `src/features/*`, berupa fungsi service yang menerima antarmuka `Db` dan `Hasher`. Kode ini tidak mengimpor modul native, sehingga bisa dites di Jest dengan `node:sqlite` in-memory. Layar di `src/app/` (Expo Router) hanya memanggil service. Akses dijaga dua lapis: `Stack.Protected` di navigasi dan `assertCan()` di service.

**Tech Stack:** Expo SDK 58, React Native 0.88, Expo Router (`Stack.Protected`, `Tabs`), TypeScript strict, `expo-sqlite`, `expo-crypto`, `expo-secure-store`, `@expo/vector-icons`, Jest 30 + `jest-expo`, `node:sqlite` (khusus test).

**Spec:** `docs/superpowers/specs/2026-12-20-bank-sampah-design.md`. Baca spec ini bersama plan. Nilai bisnis yang tidak diulang di sini, seperti pesan error, batas validasi, dan matriks hak akses, mengacu ke spec.

## Global Constraints

- Paket dipasang **hanya** dengan `npx expo install <pkg>`, ditambah `-- --save-dev` atau `--dev` untuk dev dependency. Project ini memakai npm (`package-lock.json`).
- Target platform hanya Android dan iOS. Tidak perlu konfigurasi web untuk SQLite.
- Uang disimpan sebagai INTEGER rupiah dan berat sebagai INTEGER gram. Waktu disimpan sebagai ISO 8601 UTC (`new Date().toISOString()`).
- Semua query memakai parameter `?`. `execAsync` hanya untuk DDL/PRAGMA statis.
- Operasi tulis multi-langkah memakai `withTransactionAsync`, **bukan** `withExclusiveTransactionAsync`.
- Kode di `src/features/**` dan `src/lib/**` **tidak boleh** mengimpor `expo-*`, `react-native`, atau `react`, **kecuali** file yang namanya diawali `expo-` dan berkas `*-context.tsx`.
- Kode di `src/app/**` hanya berisi route. Komponen, hook, dan util ditaruh di luar folder itu.
- Semua teks UI dan pesan `AppError` berbahasa Indonesia. Gunakan pesan persis dari spec kalau spec sudah menentukannya.
- Format uang `Rp 12.500` (titik ribuan, spasi biasa setelah `Rp`). Format berat `2,5 kg` (koma desimal, maksimal 3 desimal, tanpa nol di belakang).
- Sebelum menandai task selesai: `npm test`, `npx tsc --noEmit`, dan `npx expo lint` harus lulus.
- Pesan commit diakhiri dengan baris `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **Input angka gaya Indonesia.** Petugas mengetik `2,5` untuk berat dan `10.000` atau `Rp 10.000` untuk nominal. Keduanya harus terbaca benar. Input yang tidak valid (`""`, `"abc"`, `"1,2,3"`) harus ditolak, bukan dibaca sebagai 0 atau NaN. Test ada di Task 2.
2. **Username dengan huruf besar saat login atau pembuatan akun.** `Admin` dan `admin` adalah akun yang sama. Test ada di Task 4.
3. **Pencarian nasabah yang berisi `%` atau `_`.** Karakter ini harus dicari secara literal dan tidak boleh mencocokkan semua baris. Test ada di Task 6.
4. **Batas bulan dan zona waktu.** Transaksi pukul 23.30 WIB tanggal 31 masuk ke bulan itu, walaupun di UTC sudah tanggal 1 bulan berikutnya. Test dijalankan dengan `TZ=Asia/Jakarta` di Task 9.
5. **Sesi milik user yang sudah dinonaktifkan atau dihapus.** Saat aplikasi dibuka, sesinya harus hilang dan tidak boleh masuk sebagai user itu. Test untuk `getActiveUser` ada di Task 4, dan perilaku provider-nya ada di Task 10.

---

### Task 1: Tooling, antarmuka `Db`, dan migrasi skema

**Files:**
- Modify: `package.json`, `tsconfig.json`
- Create: `src/db/types.ts`, `src/db/migrations.ts`
- Create: `test/node-db.ts`
- Test: `src/db/__tests__/migrations.test.ts`

**Interfaces:**
- Produces:
  - `type SQLParam = string | number | null`
  - `interface Db { execAsync(sql: string): Promise<void>; runAsync(sql: string, params?: SQLParam[]): Promise<{ lastInsertRowId: number; changes: number }>; getFirstAsync<T>(sql: string, params?: SQLParam[]): Promise<T | null>; getAllAsync<T>(sql: string, params?: SQLParam[]): Promise<T[]>; withTransactionAsync(task: () => Promise<void>): Promise<void> }`
  - `DATABASE_VERSION = 1`
  - `migrate(db: Db): Promise<void>`
  - `createTestDb(): Promise<Db>`: `node:sqlite` in-memory yang sudah di-`migrate`.

- [ ] **Step 1: Pasang dependency**

```bash
npx expo install expo-sqlite expo-crypto expo-secure-store @expo/vector-icons
npx expo install jest-expo jest @types/jest --dev
```

Lalu ubah `package.json`:
- Tambahkan `"jest": { "preset": "jest-expo", "testPathIgnorePatterns": ["/node_modules/", "/src/app/"] }`.
- Tambahkan script `"test": "TZ=Asia/Jakarta jest"`.
- Hapus script `reset-project`.

Di `tsconfig.json`, tambahkan `"types": ["jest", "node"]` ke `compilerOptions`. `@types/node` versi 26 sudah ada di `node_modules`. Kalau `tsc` tidak menemukannya, pasang dengan `npx expo install @types/node --dev`.

- [ ] **Step 2: Inisialisasi lint**

Jalankan `npx expo lint`. Pada run pertama, perintah ini membuat `eslint.config.js` dan memasang `eslint` serta `eslint-config-expo`. Hasil yang diharapkan: lint selesai tanpa error pada boilerplate.

- [ ] **Step 3: Tulis test migrasi yang gagal** (`src/db/__tests__/migrations.test.ts`)

```ts
import { createTestDb } from '../../../test/node-db';
import { DATABASE_VERSION, migrate } from '../migrations';

test('membuat semua tabel dan menyetel user_version', async () => {
  const db = await createTestDb();
  const tables = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
  expect(tables.map((t) => t.name)).toEqual(['jenis_sampah', 'nasabah', 'setoran_detail', 'transaksi', 'users']);
  expect((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version).toBe(DATABASE_VERSION);
});

test('migrate idempoten', async () => {
  const db = await createTestDb();
  await expect(migrate(db)).resolves.toBeUndefined();
});

test('foreign key ditegakkan', async () => {
  const db = await createTestDb();
  await expect(db.runAsync(
    "INSERT INTO transaksi (nasabah_id, tipe, total, tanggal, petugas_id) VALUES (99, 'setoran', 1000, '2026-01-01T00:00:00.000Z', 99)",
  )).rejects.toThrow();
});

test('CHECK constraint menolak total 0 dan nama jenis sampah unik tanpa beda huruf', async () => {
  const db = await createTestDb();
  await db.runAsync("INSERT INTO jenis_sampah (nama, harga_per_kg) VALUES ('Plastik', 3000)");
  await expect(db.runAsync("INSERT INTO jenis_sampah (nama, harga_per_kg) VALUES ('plastik', 2000)")).rejects.toThrow();
  await expect(db.runAsync("INSERT INTO jenis_sampah (nama, harga_per_kg) VALUES ('Kertas', 0)")).rejects.toThrow();
});
```

- [ ] **Step 4: Jalankan test dan pastikan gagal**

Jalankan `npm test -- src/db`. Hasil yang diharapkan: FAIL, karena modul `../migrations` belum ada.

- [ ] **Step 5: Implementasikan `src/db/types.ts`, `src/db/migrations.ts`, dan `test/node-db.ts`**

`migrate`:
1. Jalankan `PRAGMA foreign_keys = ON` dan `PRAGMA journal_mode = WAL`.
2. Baca `PRAGMA user_version`. Kalau nilainya 0, buat seluruh skema dari spec §3 dalam satu `execAsync`.
3. Setel `PRAGMA user_version = 1`.

Tambahan di luar tabel spec:
- `COLLATE NOCASE` pada `users.username` dan `jenis_sampah.nama`.
- `CHECK (aktif IN (0,1))`.
- Indeks `idx_transaksi_nasabah_status` dan `idx_transaksi_tanggal`.

`test/node-db.ts` membungkus `DatabaseSync` dari `node:sqlite`, dengan `':memory:'`:
- `execAsync` memakai `exec`.
- `runAsync` memakai `prepare(sql).run(...params)` dan memetakan `lastInsertRowid` ke `lastInsertRowId`.
- `getFirstAsync` memakai `.get()`, dengan `?? null`.
- `getAllAsync` memakai `.all()`.
- `withTransactionAsync` menjalankan `BEGIN`, lalu `await task()`, lalu `COMMIT`. Kalau terjadi error, jalankan `ROLLBACK` dan lempar ulang errornya.

Kalau `node:sqlite` tidak bisa dimuat di Jest, pasang `better-sqlite3` dengan `npx expo install better-sqlite3 --dev` beserta `@types/better-sqlite3`, lalu pakai API yang setara. Kalau fallback ini dipakai, catat di pesan commit.

- [ ] **Step 6: Jalankan test dan pastikan lulus**

Jalankan `npm test -- src/db`. Hasil yang diharapkan: 4 test PASS. Lalu jalankan `npx tsc --noEmit`. Hasil yang diharapkan: tidak ada error.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json tsconfig.json eslint.config.js src/db test
git commit -m "Add SQLite schema, migrations, and Jest setup"
```

---

### Task 2: Utilitas `src/lib`: error, parsing, dan format

**Files:**
- Create: `src/lib/errors.ts`, `src/lib/parse.ts`, `src/lib/format.ts`, `src/lib/like.ts`
- Test: `src/lib/__tests__/parse.test.ts`, `src/lib/__tests__/format.test.ts`

**Interfaces:**
- Produces:
  - `type AppErrorCode = 'VALIDATION' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'AUTH_FAILED' | 'LOCKED' | 'INSUFFICIENT_BALANCE'`
  - `class AppError extends Error { code: AppErrorCode; fieldErrors?: Record<string, string>; constructor(code, message, fieldErrors?) }`
  - `toUserMessage(e: unknown): string`: mengembalikan `e.message` untuk `AppError`. Untuk error lain, kembalikan `'Terjadi kesalahan, coba lagi.'` dan panggil `console.error(e)`.
  - `parseBeratKgToGram(input: string): number | null`
  - `parseRupiah(input: string): number | null`
  - `formatRupiah(n: number): string`, `formatBerat(gram: number): string`, `formatTanggal(iso: string): string`
  - `escapeLike(s: string): string`: meng-escape `\`, `%`, dan `_` dengan `\`. Dipakai bersama `LIKE ? ESCAPE '\'`.

- [ ] **Step 1: Tulis test yang gagal**

```ts
// parse.test.ts
test.each([
  ['2,5', 2500], ['2.5', 2500], ['0,001', 1], [' 3 ', 3000], ['1.000', 1000], ['10', 10000],
])('parseBeratKgToGram(%p) = %p', (i, o) => expect(parseBeratKgToGram(i)).toBe(o));
test.each(['', 'abc', '1,2,3', '2,', ',5x', '-1', '0,0001'])('parseBeratKgToGram(%p) = null', (i) =>
  expect(parseBeratKgToGram(i)).toBeNull());
test.each([
  ['10000', 10000], ['10.000', 10000], ['Rp 10.000', 10000], ['rp10.000', 10000], [' 1.250.000 ', 1250000], ['0', 0],
])('parseRupiah(%p) = %p', (i, o) => expect(parseRupiah(i)).toBe(o));
test.each(['', 'abc', '10,5', '-500', '1.00.0'])('parseRupiah(%p) = null', (i) => expect(parseRupiah(i)).toBeNull());

// format.test.ts
test('formatRupiah', () => {
  expect(formatRupiah(12500)).toBe('Rp 12.500');
  expect(formatRupiah(0)).toBe('Rp 0');
  expect(formatRupiah(1250000)).toBe('Rp 1.250.000');
});
test('formatBerat', () => {
  expect(formatBerat(2500)).toBe('2,5 kg');
  expect(formatBerat(1)).toBe('0,001 kg');
  expect(formatBerat(3000)).toBe('3 kg');
});
test('formatTanggal memakai waktu lokal (TZ=Asia/Jakarta)', () => {
  expect(formatTanggal('2026-12-20T07:05:00.000Z')).toBe('20 Des 2026 14:05');
});
test('escapeLike', () => expect(escapeLike('50%_a\\')).toBe('50\\%\\_a\\\\'));
```

Aturan `parseBeratKgToGram`:
- Titik dan koma sama-sama dianggap pemisah desimal, dan hanya boleh muncul satu.
- Maksimal 3 digit desimal.
- Hasilnya harus lebih dari 0. Kalau tidak, kembalikan `null`.

Aturan `parseRupiah`:
- Buang awalan `Rp` (tanpa beda huruf besar/kecil) dan spasi.
- Titik hanya boleh sebagai pemisah ribuan dengan kelompok 3 digit.
- Koma ditolak.
- 0 diizinkan, karena penolakan 0 dilakukan oleh validator.

`formatTanggal` memakai nama bulan pendek `Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des`.

- [ ] **Step 2: Jalankan test dan pastikan gagal**

Jalankan `npm test -- src/lib`. Hasil yang diharapkan: FAIL, karena modul belum ada.

- [ ] **Step 3: Implementasikan keempat file**

`formatRupiah` dibuat manual dengan regex ribuan, tanpa `Intl`, supaya hasilnya deterministik di Hermes.

- [ ] **Step 4: Jalankan test dan pastikan lulus**

Jalankan `npm test -- src/lib`. Hasil yang diharapkan: PASS.

- [ ] **Step 5: Commit** — `git add src/lib && git commit -m "Add error, parsing, and formatting utilities"`

---

### Task 3: Inti auth murni: hashing, hak akses, throttle, dan validasi

**Files:**
- Create: `src/features/auth/types.ts`, `hashing.ts`, `permissions.ts`, `throttle.ts`, `validation.ts`
- Create: `src/features/auth/expo-hasher.ts`, `test/node-hasher.ts`
- Test: `src/features/auth/__tests__/hashing.test.ts`, `permissions.test.ts`, `throttle.test.ts`, `validation.test.ts`

**Interfaces:**
- Produces:
  - `type Role = 'admin' | 'petugas'`
  - `type User = { id: number; nama: string; username: string; role: Role; aktif: boolean; createdAt: string }`
  - `type Actor = Pick<User, 'id' | 'role'>`
  - `interface Hasher { sha256Hex(input: string): Promise<string>; randomHex(bytes: number): string }`
  - `HASH_ITERATIONS = 1000`
  - `hashPassword(h: Hasher, password: string, salt: string, iterations = HASH_ITERATIONS): Promise<string>`
  - `verifyPassword(h: Hasher, password: string, salt: string, expectedHash: string, iterations = HASH_ITERATIONS): Promise<boolean>`
  - `type Action = 'nasabah.manage' | 'transaksi.create' | 'transaksi.view' | 'jenisSampah.view' | 'jenisSampah.manage' | 'transaksi.void' | 'laporan.view' | 'user.manage'`
  - `can(actor: Actor, action: Action): boolean`
  - `assertCan(actor: Actor, action: Action): void`: melempar `AppError('FORBIDDEN', 'Anda tidak memiliki akses untuk aksi ini.')`
  - `type LoginThrottle = { check(): void; recordFailure(): void; reset(): void }`
  - `createLoginThrottle(opts?: { maxAttempts?: number; lockMs?: number; now?: () => number }): LoginThrottle`, dengan default 5 percobaan dan 30 000 ms. `check()` melempar `AppError('LOCKED', 'Terlalu banyak percobaan. Coba lagi dalam N detik.')`, dengan N dibulatkan ke atas.
  - `normalizeUsername(raw: string): string` (trim + huruf kecil), `usernameError(u: string): string | null`, `passwordError(p: string): string | null`, `namaError(nama: string): string | null` (minimal 3 karakter setelah trim)
  - `expoHasher: Hasher` memakai `Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input)` dan `Crypto.getRandomBytes` yang diubah ke hex. `nodeHasher: Hasher` memakai `node:crypto`.

- [ ] **Step 1: Tulis test yang gagal**

```ts
// hashing.test.ts
test('hash deterministik per salt, berbeda antar salt', async () => {
  const a = await hashPassword(nodeHasher, 'rahasia1', 'aa', 3);
  expect(await hashPassword(nodeHasher, 'rahasia1', 'aa', 3)).toBe(a);
  expect(await hashPassword(nodeHasher, 'rahasia1', 'bb', 3)).not.toBe(a);
  expect(a).toMatch(/^[0-9a-f]{64}$/);
});
test('verifyPassword', async () => {
  const h = await hashPassword(nodeHasher, 'rahasia1', 'aa');
  expect(await verifyPassword(nodeHasher, 'rahasia1', 'aa', h)).toBe(true);
  expect(await verifyPassword(nodeHasher, 'rahasia2', 'aa', h)).toBe(false);
});
test('randomHex(16) panjang 32 dan acak', () => {
  expect(nodeHasher.randomHex(16)).toMatch(/^[0-9a-f]{32}$/);
  expect(nodeHasher.randomHex(16)).not.toBe(nodeHasher.randomHex(16));
});

// permissions.test.ts: satu baris per baris matriks di spec §4
const admin = { id: 1, role: 'admin' } as const, petugas = { id: 2, role: 'petugas' } as const;
test.each([
  ['nasabah.manage', true, true], ['transaksi.create', true, true], ['transaksi.view', true, true],
  ['jenisSampah.view', true, true], ['jenisSampah.manage', true, false], ['transaksi.void', true, false],
  ['laporan.view', true, false], ['user.manage', true, false],
] as const)('%s admin=%p petugas=%p', (action, a, p) => {
  expect(can(admin, action)).toBe(a);
  expect(can(petugas, action)).toBe(p);
});
test('assertCan melempar FORBIDDEN', () =>
  expect(() => assertCan(petugas, 'transaksi.void')).toThrow(expect.objectContaining({ code: 'FORBIDDEN' })));

// throttle.test.ts
test('terkunci setelah 5 gagal selama 30 detik, lalu terbuka', () => {
  let t = 0; const th = createLoginThrottle({ now: () => t });
  for (let i = 0; i < 5; i++) { th.check(); th.recordFailure(); }
  expect(() => th.check()).toThrow('Coba lagi dalam 30 detik');
  t = 29_001; expect(() => th.check()).toThrow('Coba lagi dalam 1 detik');
  t = 30_000; expect(() => th.check()).not.toThrow();
});
test('reset menghapus hitungan gagal', () => {
  const th = createLoginThrottle({ now: () => 0 });
  for (let i = 0; i < 4; i++) th.recordFailure();
  th.reset(); th.recordFailure();
  expect(() => th.check()).not.toThrow();
});

// validation.test.ts
test('username', () => {
  expect(normalizeUsername('  Admin_1 ')).toBe('admin_1');
  expect(usernameError('ab')).not.toBeNull();
  expect(usernameError('a'.repeat(21))).not.toBeNull();
  expect(usernameError('budi-s')).not.toBeNull();
  expect(usernameError('budi_s1')).toBeNull();
});
test('password minimal 6', () => {
  expect(passwordError('12345')).not.toBeNull();
  expect(passwordError('123456')).toBeNull();
});
test('nama minimal 3 setelah trim', () => {
  expect(namaError('  ab ')).not.toBeNull();
  expect(namaError('Ani')).toBeNull();
});
```

- [ ] **Step 2: Jalankan test dan pastikan gagal**

Jalankan `npm test -- src/features/auth`. Hasil yang diharapkan: FAIL.

- [ ] **Step 3: Implementasikan modul-modulnya**

Algoritma hash:

```ts
let h = salt + password;
for (let i = 0; i < iterations; i++) h = await hasher.sha256Hex(h);
return h;
```

Perilaku throttle: setelah `maxAttempts` kegagalan, kunci berlaku sampai `lockedAt + lockMs`. Saat kunci berakhir, hitungan kembali ke 0.

- [ ] **Step 4: Jalankan test dan pastikan lulus**

Jalankan `npm test -- src/features/auth`. Hasil yang diharapkan: PASS. Lalu jalankan `npx tsc --noEmit`. Hasil yang diharapkan: tidak ada error.

- [ ] **Step 5: Commit** — `git commit -m "Add password hashing, permissions, login throttle, and validators"`

---

### Task 4: Service user: setup admin, login, sesi, dan kelola user

**Files:**
- Create: `src/features/auth/users-service.ts`, `src/features/auth/session-store.ts`, `src/features/auth/expo-session-store.ts`
- Create: `test/fixtures.ts`: `seedAdmin(db)` dan `seedPetugas(db)` memakai `nodeHasher`, mengembalikan `User`
- Test: `src/features/auth/__tests__/users-service.test.ts`

**Interfaces:**
- Consumes:
  - Dari Task 1: `Db`, `createTestDb`.
  - Dari Task 2: `AppError`.
  - Dari Task 3: `Hasher`, `hashPassword`, `verifyPassword`, `assertCan`, `LoginThrottle`, dan semua validator.
- Produces:
  - `type UserInput = { nama: string; username: string; password: string }`
  - `countUsers(db): Promise<number>`
  - `setupAdmin(db, hasher, input: UserInput): Promise<User>`: melempar `CONFLICT` kalau sudah ada user.
  - `login(db, hasher, throttle, username: string, password: string): Promise<User>`
  - `getActiveUser(db, id: number): Promise<User | null>`
  - `changePassword(db, hasher, actor: Actor, oldPassword: string, newPassword: string): Promise<void>`
  - `listUsers(db, actor): Promise<User[]>`
  - `createPetugas(db, hasher, actor, input: UserInput): Promise<User>`
  - `resetPassword(db, hasher, actor, userId: number, newPassword: string): Promise<void>`
  - `setUserAktif(db, actor, userId: number, aktif: boolean): Promise<void>`
  - `interface SessionStore { get(): Promise<number | null>; set(userId: number): Promise<void>; clear(): Promise<void> }`
  - `secureSessionStore: SessionStore`: `expo-secure-store` dengan kunci `session_user_id`.
  - `seedAdmin(db, username = 'admin'): Promise<User>` dan `seedPetugas(db, username = 'petugas'): Promise<User>`. Password fixture `'rahasia1'`.

- [ ] **Step 1: Tulis test yang gagal**

```ts
const th = () => createLoginThrottle({ now: () => 0 });
test('setupAdmin hanya sekali, role admin, password ter-hash', async () => {
  const db = await createTestDb();
  const u = await setupAdmin(db, nodeHasher, { nama: 'Admin Utama', username: 'Admin', password: 'rahasia1' });
  expect(u).toMatchObject({ username: 'admin', role: 'admin', aktif: true });
  const row = await db.getFirstAsync<{ password_hash: string }>('SELECT password_hash FROM users');
  expect(row?.password_hash).not.toContain('rahasia1');
  await expect(setupAdmin(db, nodeHasher, { nama: 'Lain', username: 'lain', password: 'rahasia1' }))
    .rejects.toMatchObject({ code: 'CONFLICT' });
});
test('setupAdmin memvalidasi input dengan fieldErrors', async () => {
  const db = await createTestDb();
  await expect(setupAdmin(db, nodeHasher, { nama: 'A', username: 'x', password: '1' }))
    .rejects.toMatchObject({ code: 'VALIDATION', fieldErrors: expect.objectContaining({ nama: expect.any(String), username: expect.any(String), password: expect.any(String) }) });
});
test('login tanpa beda huruf besar/kecil pada username', async () => {
  const db = await createTestDb(); await seedAdmin(db);
  await expect(login(db, nodeHasher, th(), 'ADMIN', 'rahasia1')).resolves.toMatchObject({ username: 'admin' });
});
test('login gagal: pesan sama untuk username tak dikenal, password salah, akun nonaktif', async () => {
  const db = await createTestDb(); const a = await seedAdmin(db); const p = await seedPetugas(db);
  await setUserAktif(db, a, p.id, false);
  for (const [u, pw] of [['siapa', 'rahasia1'], ['admin', 'salah123'], ['petugas', 'rahasia1']]) {
    await expect(login(db, nodeHasher, th(), u, pw)).rejects.toMatchObject({ code: 'AUTH_FAILED', message: 'Username atau password salah' });
  }
});
test('5 kali gagal lalu LOCKED, bahkan dengan password benar', async () => {
  const db = await createTestDb(); await seedAdmin(db); const t = th();
  for (let i = 0; i < 5; i++) await expect(login(db, nodeHasher, t, 'admin', 'salah123')).rejects.toMatchObject({ code: 'AUTH_FAILED' });
  await expect(login(db, nodeHasher, t, 'admin', 'rahasia1')).rejects.toMatchObject({ code: 'LOCKED' });
});
test('getActiveUser null untuk user nonaktif atau tidak ada', async () => {
  const db = await createTestDb(); const a = await seedAdmin(db); const p = await seedPetugas(db);
  expect(await getActiveUser(db, p.id)).toMatchObject({ id: p.id });
  await setUserAktif(db, a, p.id, false);
  expect(await getActiveUser(db, p.id)).toBeNull();
  expect(await getActiveUser(db, 999)).toBeNull();
});
test('changePassword menolak password lama yang salah', async () => {
  const db = await createTestDb(); const a = await seedAdmin(db);
  await expect(changePassword(db, nodeHasher, a, 'salah123', 'barubaru')).rejects.toMatchObject({ code: 'VALIDATION', fieldErrors: { oldPassword: 'Password lama salah' } });
  await changePassword(db, nodeHasher, a, 'rahasia1', 'barubaru');
  await expect(login(db, nodeHasher, th(), 'admin', 'barubaru')).resolves.toBeDefined();
});
test('petugas tidak bisa mengelola user', async () => {
  const db = await createTestDb(); await seedAdmin(db); const p = await seedPetugas(db);
  await expect(listUsers(db, p)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(createPetugas(db, nodeHasher, p, { nama: 'Budi', username: 'budi', password: 'rahasia1' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
  await expect(resetPassword(db, nodeHasher, p, p.id, 'barubaru')).rejects.toMatchObject({ code: 'FORBIDDEN' });
});
test('createPetugas: username duplikat (tanpa beda huruf) ditolak', async () => {
  const db = await createTestDb(); const a = await seedAdmin(db);
  await expect(createPetugas(db, nodeHasher, a, { nama: 'Admin Dua', username: 'ADMIN', password: 'rahasia1' }))
    .rejects.toMatchObject({ code: 'VALIDATION', fieldErrors: { username: 'Username sudah dipakai' } });
});
test('admin tidak bisa menonaktifkan diri sendiri', async () => {
  const db = await createTestDb(); const a = await seedAdmin(db);
  await expect(setUserAktif(db, a, a.id, false)).rejects.toMatchObject({ code: 'CONFLICT' });
});
test('admin aktif terakhir tidak bisa dinonaktifkan', async () => {
  const db = await createTestDb(); const a = await seedAdmin(db);
  const b = await seedAdmin(db, 'admin2');
  await db.runAsync('UPDATE users SET aktif = 0 WHERE id = ?', [a.id]); // A nonaktif, B admin aktif terakhir
  await expect(setUserAktif(db, a, b.id, false))
    .rejects.toMatchObject({ code: 'CONFLICT', message: 'Minimal harus ada satu admin aktif.' });
  await db.runAsync('UPDATE users SET aktif = 1 WHERE id = ?', [a.id]);
  await expect(setUserAktif(db, a, b.id, false)).resolves.toBeUndefined(); // masih ada A
});
```

Aturan: setiap perubahan yang membuat `COUNT(admin aktif) = 0` ditolak dengan `AppError('CONFLICT', 'Minimal harus ada satu admin aktif.')`. Pesan untuk aturan menonaktifkan diri sendiri adalah `'Anda tidak dapat menonaktifkan akun sendiri.'`. Karena itu, `seedAdmin` harus bisa dipanggil lebih dari sekali dengan username yang berbeda, yaitu dengan insert langsung lewat SQL dan bukan lewat `setupAdmin`.

- [ ] **Step 2: Jalankan test dan pastikan gagal**

Jalankan `npm test -- users-service`. Hasil yang diharapkan: FAIL.

- [ ] **Step 3: Implementasikan `users-service.ts`, `session-store.ts`, `expo-session-store.ts`, dan `test/fixtures.ts`**

- Validasi mengumpulkan semua `fieldErrors` sekaligus, lalu melempar satu `AppError('VALIDATION', 'Periksa kembali isian Anda.', fieldErrors)`.
- `login` memanggil `throttle.check()` terlebih dahulu. Saat gagal, panggil `recordFailure()`. Saat berhasil, panggil `reset()`.
- Baris DB dipetakan ke `User` dengan `aktif: row.aktif === 1`.

- [ ] **Step 4: Jalankan test dan pastikan lulus**

Jalankan `npm test`. Hasil yang diharapkan: PASS.

- [ ] **Step 5: Commit** — `git commit -m "Add user service: setup admin, login, session, user management"`

---

### Task 5: Service jenis sampah

**Files:**
- Create: `src/features/jenis-sampah/types.ts`, `src/features/jenis-sampah/service.ts`
- Test: `src/features/jenis-sampah/__tests__/service.test.ts`

**Interfaces:**
- Consumes: `Db`, `AppError`, `Actor`, `assertCan`, `namaError`, `seedAdmin`, `seedPetugas`.
- Produces:
  - `type JenisSampah = { id: number; nama: string; hargaPerKg: number; aktif: boolean }`
  - `type JenisSampahInput = { nama: string; hargaPerKg: number }`
  - `listJenisSampah(db, opts?: { hanyaAktif?: boolean }): Promise<JenisSampah[]>`, diurutkan berdasarkan nama
  - `getJenisSampah(db, id): Promise<JenisSampah>`: melempar `NOT_FOUND` kalau tidak ada
  - `createJenisSampah(db, actor, input): Promise<JenisSampah>`
  - `updateJenisSampah(db, actor, id, input): Promise<JenisSampah>`
  - `setJenisSampahAktif(db, actor, id, aktif: boolean): Promise<void>`

- [ ] **Step 1: Tulis test yang gagal**

Test-test berikut:
- `createJenisSampah` sebagai admin mengembalikan `{ nama: 'Plastik', hargaPerKg: 3000, aktif: true }`.
- Petugas yang memanggil create, update, atau setAktif ditolak dengan `FORBIDDEN`.
- `hargaPerKg` bernilai `0`, `-1`, atau `1.5` menghasilkan `VALIDATION` dengan `fieldErrors.hargaPerKg`.
- Nama `'plastik'` setelah `'Plastik'` ada menghasilkan `VALIDATION` dengan `fieldErrors.nama = 'Nama jenis sampah sudah ada'`.
- Update ke nama milik jenis lain juga ditolak dengan pesan yang sama, sedangkan update yang tetap memakai nama sendiri boleh.
- `listJenisSampah(db, { hanyaAktif: true })` tidak memuat jenis yang dinonaktifkan, tapi `listJenisSampah(db)` memuat semuanya.

- [ ] **Step 2: Jalankan test dan pastikan gagal** — `npm test -- jenis-sampah`. Hasil yang diharapkan: FAIL.

- [ ] **Step 3: Implementasikan `service.ts`**

Cek nama duplikat dengan `SELECT id FROM jenis_sampah WHERE nama = ? AND id != ?`. Kolom ini sudah `COLLATE NOCASE`.

- [ ] **Step 4: Jalankan test dan pastikan lulus** — `npm test`. Hasil yang diharapkan: PASS.

- [ ] **Step 5: Commit** — `git commit -m "Add waste type service"`

---

### Task 6: Service nasabah dan perhitungan saldo

**Files:**
- Create: `src/features/nasabah/types.ts`, `src/features/nasabah/service.ts`, `src/features/transaksi/saldo.ts`
- Test: `src/features/nasabah/__tests__/service.test.ts`

**Interfaces:**
- Consumes: `Db`, `AppError`, `assertCan('nasabah.manage')`, `namaError`, `escapeLike`, dan fixtures.
- Produces:
  - `type Nasabah = { id: number; kode: string; nama: string; noHp: string | null; alamat: string | null; aktif: boolean; createdAt: string }`
  - `type NasabahInput = { nama: string; noHp?: string; alamat?: string }`
  - `listNasabah(db, opts?: { query?: string; aktif?: boolean }): Promise<Nasabah[]>`: mencari berdasarkan nama atau kode dengan `LIKE ? ESCAPE '\'`, diurutkan berdasarkan nama
  - `getNasabah(db, id): Promise<Nasabah>` (`NOT_FOUND`)
  - `createNasabah(db, actor, input): Promise<Nasabah>`
  - `updateNasabah(db, actor, id, input): Promise<Nasabah>`
  - `setNasabahAktif(db, actor, id, aktif): Promise<void>`
  - `getSaldo(db, nasabahId: number): Promise<number>`: `COALESCE(SUM(CASE tipe WHEN 'setoran' THEN total ELSE -total END), 0)` untuk transaksi dengan `status = 'aktif'`

- [ ] **Step 1: Tulis test yang gagal**

```ts
test('kode otomatis NSB-0001, NSB-0002', async () => {
  const db = await createTestDb(); const p = await seedPetugas(db);
  expect((await createNasabah(db, p, { nama: 'Ani' })).kode).toBe('NSB-0001');
  expect((await createNasabah(db, p, { nama: 'Budi', noHp: '081234567890' })).kode).toBe('NSB-0002');
});
test('validasi nama dan no HP', async () => {
  const db = await createTestDb(); const p = await seedPetugas(db);
  await expect(createNasabah(db, p, { nama: 'A', noHp: '08-12' })).rejects.toMatchObject({
    code: 'VALIDATION', fieldErrors: expect.objectContaining({ nama: expect.any(String), noHp: expect.any(String) }) });
});
test('noHp dan alamat kosong disimpan sebagai null', async () => {
  const db = await createTestDb(); const p = await seedPetugas(db);
  expect(await createNasabah(db, p, { nama: 'Ani', noHp: '  ', alamat: '' })).toMatchObject({ noHp: null, alamat: null });
});
test('pencarian: nama/kode, dan % serta _ dicari literal', async () => {
  const db = await createTestDb(); const p = await seedPetugas(db);
  await createNasabah(db, p, { nama: 'Ani Lestari' }); await createNasabah(db, p, { nama: 'Budi 100%' });
  expect((await listNasabah(db, { query: 'ani' })).map((n) => n.nama)).toEqual(['Ani Lestari']);
  expect((await listNasabah(db, { query: 'NSB-0002' })).map((n) => n.nama)).toEqual(['Budi 100%']);
  expect((await listNasabah(db, { query: '%' })).map((n) => n.nama)).toEqual(['Budi 100%']);
  expect(await listNasabah(db, { query: '_' })).toEqual([]);
});
test('getSaldo 0 untuk nasabah baru', async () => {
  const db = await createTestDb(); const p = await seedPetugas(db);
  expect(await getSaldo(db, (await createNasabah(db, p, { nama: 'Ani' })).id)).toBe(0);
});
test('nonaktif hanya jika saldo 0; bisa diaktifkan lagi', async () => {
  const db = await createTestDb(); const p = await seedPetugas(db);
  const n = await createNasabah(db, p, { nama: 'Ani' });
  await db.runAsync("INSERT INTO transaksi (nasabah_id, tipe, total, tanggal, petugas_id) VALUES (?, 'setoran', 5000, ?, ?)", [n.id, new Date().toISOString(), p.id]);
  await expect(setNasabahAktif(db, p, n.id, false)).rejects.toMatchObject({ code: 'CONFLICT', message: 'Saldo nasabah harus Rp 0 sebelum dinonaktifkan.' });
  const n2 = await createNasabah(db, p, { nama: 'Budi' });
  await setNasabahAktif(db, p, n2.id, false);
  expect((await listNasabah(db, { aktif: false })).map((x) => x.id)).toEqual([n2.id]);
  await setNasabahAktif(db, p, n2.id, true);
  expect((await getNasabah(db, n2.id)).aktif).toBe(true);
});
```

- [ ] **Step 2: Jalankan test dan pastikan gagal** — `npm test -- nasabah`. Hasil yang diharapkan: FAIL.

- [ ] **Step 3: Implementasikan `service.ts` dan `saldo.ts`**

Pembuatan kode dilakukan dalam `withTransactionAsync`:
1. `INSERT` dengan kode sementara dari SQL `'TMP-' || hex(randomblob(8))`, supaya tetap memenuhi `NOT NULL UNIQUE`.
2. `UPDATE nasabah SET kode = printf('NSB-%04d', id) WHERE id = ?` untuk `lastInsertRowId`.

- [ ] **Step 4: Jalankan test dan pastikan lulus** — `npm test`. Hasil yang diharapkan: PASS.

- [ ] **Step 5: Commit** — `git commit -m "Add customer service and balance calculation"`

---

### Task 7: Service transaksi: setoran, penarikan, daftar, dan detail

**Files:**
- Create: `src/features/transaksi/types.ts`, `src/features/transaksi/calc.ts`, `src/features/transaksi/service.ts`
- Test: `src/features/transaksi/__tests__/calc.test.ts`, `src/features/transaksi/__tests__/service.test.ts`

**Interfaces:**
- Consumes: `getSaldo`, `getNasabah`, `getJenisSampah`, `assertCan('transaksi.create' | 'transaksi.view')`, `AppError`, dan fixtures.
- Produces:
  - `type TipeTransaksi = 'setoran' | 'penarikan'`, `type StatusTransaksi = 'aktif' | 'dibatalkan'`
  - `type TransaksiListItem = { id: number; nasabahId: number; nasabahKode: string; nasabahNama: string; tipe: TipeTransaksi; total: number; tanggal: string; status: StatusTransaksi; petugasNama: string }`
  - `type SetoranItem = { jenisSampahId: number; jenisSampahNama: string; beratGram: number; hargaPerKg: number; subtotal: number }`
  - `type TransaksiDetail = TransaksiListItem & { catatan: string | null; items: SetoranItem[]; voidByNama: string | null; voidReason: string | null; voidAt: string | null }`
  - `MAX_BERAT_GRAM = 1_000_000`
  - `hitungSubtotal(beratGram: number, hargaPerKg: number): number`: `Math.round(beratGram * hargaPerKg / 1000)`
  - `type SetoranInput = { nasabahId: number; items: { jenisSampahId: number; beratGram: number }[]; catatan?: string }`
  - `createSetoran(db, actor, input: SetoranInput, now = new Date()): Promise<number>`: mengembalikan id transaksi
  - `type PenarikanInput = { nasabahId: number; nominal: number; catatan?: string }`
  - `createPenarikan(db, actor, input: PenarikanInput, now = new Date()): Promise<number>`
  - `listTransaksi(db, filter?: { nasabahId?: number; tipe?: TipeTransaksi; status?: StatusTransaksi; limit?: number }): Promise<TransaksiListItem[]>`: diurutkan dengan `tanggal DESC, id DESC`
  - `getTransaksiDetail(db, id): Promise<TransaksiDetail>` (`NOT_FOUND`). `items` diurutkan berdasarkan nama jenis sampah, dan kosong untuk penarikan.

- [ ] **Step 1: Tulis test yang gagal**

`calc.test.ts`: `hitungSubtotal(2500, 3000) === 7500`, `hitungSubtotal(333, 1000) === 333`, `hitungSubtotal(1, 1500) === 2` (1,5 dibulatkan ke atas), dan `hitungSubtotal(1, 1499) === 1`.

`service.test.ts`. Gunakan helper lokal `setup()` yang mengembalikan `{ db, admin, petugas, nasabah, plastik (3000/kg), kertas (2000/kg) }`.

```ts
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
  // masing-masing harus rejects.toMatchObject({ code: 'VALIDATION' }), dan jumlah baris transaksi tetap 0
});
test('penarikan mengurangi saldo; melebihi saldo ditolak', async () => {
  const s = await setup();
  await createSetoran(s.db, s.petugas, { nasabahId: s.nasabah.id, items: [{ jenisSampahId: s.plastik.id, beratGram: 10000 }] }); // 30.000
  await createPenarikan(s.db, s.petugas, { nasabahId: s.nasabah.id, nominal: 20000 });
  expect(await getSaldo(s.db, s.nasabah.id)).toBe(10000);
  await expect(createPenarikan(s.db, s.petugas, { nasabahId: s.nasabah.id, nominal: 10001 }))
    .rejects.toMatchObject({ code: 'INSUFFICIENT_BALANCE', message: 'Saldo tidak cukup. Saldo saat ini Rp 10.000.' });
  await expect(createPenarikan(s.db, s.petugas, { nasabahId: s.nasabah.id, nominal: 0 })).rejects.toMatchObject({ code: 'VALIDATION' });
});
test('rollback: setoran gagal di tengah tidak meninggalkan baris transaksi', async () => {
  // items berisi jenisSampahId yang tidak ada: harus NOT_FOUND/VALIDATION, dan COUNT(*) transaksi = 0
});
test('listTransaksi filter nasabah/tipe/status dan urutan terbaru', async () => { /* 2 setoran + 1 penarikan dengan now berbeda */ });
```

Isi dua test yang hanya berupa komentar dengan assertion persis seperti yang dijelaskan di komentarnya.

- [ ] **Step 2: Jalankan test dan pastikan gagal** — `npm test -- transaksi`. Hasil yang diharapkan: FAIL.

- [ ] **Step 3: Implementasikan `calc.ts` dan `service.ts`**

- Validasi item dilakukan **sebelum** transaksi DB dimulai.
- `INSERT transaksi` dengan `total`, lalu `INSERT setoran_detail` per item. Keduanya dijalankan dalam `withTransactionAsync`, dan harga dibaca ulang dari DB di dalam transaksi.
- Pada penarikan, `getSaldo` dipanggil **di dalam** `withTransactionAsync` sebelum insert.
- `catatan` yang kosong setelah trim disimpan sebagai `null`.

- [ ] **Step 4: Jalankan test dan pastikan lulus** — `npm test`. Hasil yang diharapkan: PASS.

- [ ] **Step 5: Commit** — `git commit -m "Add deposit and withdrawal transactions"`

---

### Task 8: Void transaksi

**Files:**
- Modify: `src/features/transaksi/service.ts`
- Test: `src/features/transaksi/__tests__/void.test.ts`

**Interfaces:**
- Produces: `voidTransaksi(db, actor: Actor, id: number, reason: string, now = new Date()): Promise<void>`

- [ ] **Step 1: Tulis test yang gagal**

- Petugas ditolak dengan `FORBIDDEN`.
- `reason` berisi `'salah'` (5 karakter) diterima, sedangkan `'sala'` ditolak dengan `VALIDATION` dan `fieldErrors.reason`.
- Void penarikan membuat saldo naik kembali. Detail transaksi lalu berisi `status: 'dibatalkan'`, `voidByNama: admin.nama`, `voidReason`, dan `voidAt` sama dengan `now.toISOString()`.
- Void transaksi yang sudah dibatalkan menghasilkan `CONFLICT`.
- Skenario setoran 30.000, lalu tarik 20.000, lalu void setoran: hasilnya `INSUFFICIENT_BALANCE` dengan pesan `'Saldo tidak cukup. Batalkan penarikan terkait terlebih dahulu.'`, dan status setoran tetap `'aktif'`.
- Setelah penarikan di-void, void setoran berhasil dan saldo menjadi 0.
- id yang tidak ada menghasilkan `NOT_FOUND`.

- [ ] **Step 2: Jalankan test dan pastikan gagal** — `npm test -- void`. Hasil yang diharapkan: FAIL.

- [ ] **Step 3: Implementasikan `voidTransaksi`**

Dalam `withTransactionAsync`:
1. Baca transaksi dan pastikan statusnya `aktif`.
2. Kalau setoran, pastikan `getSaldo - total >= 0`.
3. Jalankan `UPDATE` untuk `status`, `void_by`, `void_reason` (di-trim), dan `void_at`.

- [ ] **Step 4: Jalankan test dan pastikan lulus** — `npm test`. Hasil yang diharapkan: PASS.

- [ ] **Step 5: Commit** — `git commit -m "Add admin transaction void"`

---

### Task 9: Laporan bulanan dan dashboard

**Files:**
- Create: `src/features/laporan/types.ts`, `src/features/laporan/service.ts`
- Test: `src/features/laporan/__tests__/service.test.ts`

**Interfaces:**
- Produces:
  - `monthRange(year: number, month: number /* 1-12 */): { startIso: string; endIso: string }`: `new Date(year, month - 1, 1)` sampai `new Date(year, month, 1)` dalam waktu lokal, lalu `.toISOString()`
  - `type RekapPerJenis = { jenisSampahId: number; nama: string; beratGram: number; total: number }`
  - `type RekapBulanan = { totalSetoran: number; totalBeratGram: number; totalPenarikan: number; jumlahTransaksiAktif: number; jumlahDibatalkan: number; perJenis: RekapPerJenis[] }`
  - `getRekapBulanan(db, actor, year, month): Promise<RekapBulanan>`: memanggil `assertCan('laporan.view')`. Hanya transaksi `aktif` yang dihitung, kecuali `jumlahDibatalkan`. `perJenis` diurutkan berdasarkan nama.
  - `type Dashboard = { totalNasabahAktif: number; totalSaldo: number; setoranBulanIni: number; beratBulanIniGram: number; transaksiTerakhir: TransaksiListItem[] }`
  - `getDashboard(db, now = new Date()): Promise<Dashboard>`: `transaksiTerakhir` memakai `listTransaksi({ limit: 5 })`, dan `totalSaldo` adalah jumlah saldo semua nasabah

- [ ] **Step 1: Tulis test yang gagal**

```ts
test('monthRange memakai zona waktu lokal (TZ=Asia/Jakarta)', () => {
  expect(monthRange(2026, 12)).toEqual({ startIso: '2026-11-30T17:00:00.000Z', endIso: '2026-12-31T17:00:00.000Z' });
});
test('transaksi 31 Des 23:30 WIB masuk Desember, bukan Januari', async () => {
  // createSetoran dengan now = new Date('2026-12-31T16:30:00.000Z')
  // getRekapBulanan(…, 2026, 12).totalSetoran > 0, dan getRekapBulanan(…, 2027, 1).totalSetoran === 0
});
test('rekap: void tidak dihitung, perJenis benar', async () => {
  // 2 setoran (plastik 2,5 kg; plastik 1 kg + kertas 5 kg), 1 penarikan 5.000, lalu void setoran pertama
  // ekspektasi: totalSetoran 13000, totalBeratGram 6000, totalPenarikan 5000, jumlahTransaksiAktif 2, jumlahDibatalkan 1,
  //             perJenis [{nama:'Kertas', beratGram:5000, total:10000}, {nama:'Plastik', beratGram:1000, total:3000}]
});
test('petugas tidak bisa melihat laporan', async () => { /* rejects FORBIDDEN */ });
test('dashboard', async () => {
  // 2 nasabah aktif + 1 nonaktif; dashboard.totalNasabahAktif === 2, totalSaldo = jumlah saldo,
  // setoranBulanIni/beratBulanIniGram hanya bulan dari `now`, transaksiTerakhir.length <= 5 dan urut terbaru
});
```

Tulis semua test di atas dengan angka persis sesuai komentarnya.

- [ ] **Step 2: Jalankan test dan pastikan gagal** — `npm test -- laporan`. Hasil yang diharapkan: FAIL.

- [ ] **Step 3: Implementasikan `service.ts`** dengan query agregat `SUM`/`COUNT` + `GROUP BY`, difilter dengan `tanggal >= startIso AND tanggal < endIso`.

- [ ] **Step 4: Jalankan test dan pastikan lulus** — `npm test`. Hasil yang diharapkan: PASS.

- [ ] **Step 5: Commit** — `git commit -m "Add monthly report and dashboard queries"`

---

### Task 10: App shell: hapus boilerplate, provider, guard, setup admin, login, dan tab Akun

**Files:**
- Delete: `src/app/explore.tsx`, `src/components/{animated-icon*,app-tabs*,external-link,hint-row,web-badge}.*`, `src/components/ui/collapsible.tsx`, `scripts/reset-project.js`, serta aset contoh `assets/images/{expo-badge*,expo-logo,logo-glow,react-logo*,tutorial-web}.png` dan `assets/images/tabIcons/`
- Rewrite: `src/app/_layout.tsx`
- Create:
  - Route: `src/app/setup-admin.tsx`, `src/app/login.tsx`, `src/app/(app)/_layout.tsx`, `src/app/(app)/(tabs)/_layout.tsx`, `src/app/(app)/(tabs)/index.tsx` (sementara berisi placeholder "Beranda"), `src/app/(app)/(tabs)/nasabah.tsx` (placeholder), `src/app/(app)/(tabs)/transaksi.tsx` (placeholder), `src/app/(app)/(tabs)/akun.tsx`, `src/app/(app)/akun/ganti-password.tsx`
  - Auth & data: `src/features/auth/auth-context.tsx`, `src/hooks/use-db.ts`, `src/hooks/use-focus-query.ts`, `src/hooks/use-action.ts`
  - Komponen: `src/components/screen.tsx`, `button.tsx`, `text-field.tsx`, `list-row.tsx`, `empty-state.tsx`

**Interfaces:**
- Consumes: semua service dari Task 4, plus `migrate`, `expoHasher`, `secureSessionStore`, dan `createLoginThrottle`.
- Produces:
  - `useAuth(): { status: 'loading' | 'needs-setup' | 'signed-out' | 'signed-in'; user: User | null; setupAdmin(input: UserInput): Promise<void>; login(username: string, password: string): Promise<void>; logout(): Promise<void>; changePassword(oldPw: string, newPw: string): Promise<void> }`
  - `useDb(): Db`: membungkus `useSQLiteContext()` dan meneruskan argumen `params` sebagai array
  - `useFocusQuery<T>(fn: (db: Db) => Promise<T>, deps: unknown[]): { data: T | undefined; error: unknown; loading: boolean; reload(): void }`: dijalankan ulang di `useFocusEffect` dari `expo-router`
  - `useAction(): { pending: boolean; run<T>(fn: () => Promise<T>, opts?: { confirm?: { title: string; message: string } }): Promise<T | undefined> }`
    - Saat `pending`, `run` tidak berjalan lagi.
    - Opsi `confirm` menampilkan `Alert` dengan tombol Batal/Lanjut.
    - `AppError` yang **tidak** punya `fieldErrors` ditampilkan dengan `Alert.alert('Gagal', toUserMessage(e))`.
    - `AppError` dengan `fieldErrors` dilempar ulang supaya form bisa menampilkannya per field.
  - Komponen:
    - `<Screen scroll?>`: SafeArea + `ThemedView`.
    - `<Button title variant?: 'primary' | 'secondary' | 'danger' loading? disabled? onPress>`.
    - `<TextField label error? ...TextInputProps>`.
    - `<ListRow title subtitle? right? onPress?>`.
    - `<EmptyState message>`.

- [ ] **Step 1: Hapus file boilerplate yang terdaftar di atas**

Jalankan `grep -rn "animated-icon\|app-tabs\|hint-row\|web-badge\|external-link\|collapsible" src`. Hasil yang diharapkan: tidak ada hasil, kecuali `_layout.tsx` yang akan ditulis ulang di Step 2.

- [ ] **Step 2: Tulis ulang `src/app/_layout.tsx`**

Urutan pembungkusnya:
1. `ThemeProvider` (pertahankan logika dark/light yang sudah ada).
2. `<SQLiteProvider databaseName="bank-sampah.db" onInit={migrate}>`.
3. `<AuthProvider>`.
4. `<SplashController />`: memanggil `SplashScreen.hide()` setelah `status !== 'loading'`.
5. `<RootNavigator />`: `Stack` dengan `headerShown: false` dan tiga `Stack.Protected`:
   - `guard={status === 'needs-setup'}` berisi `setup-admin`.
   - `guard={status === 'signed-out'}` berisi `login`.
   - `guard={status === 'signed-in'}` berisi `(app)`.

`SplashScreen.preventAutoHideAsync()` dipanggil di level modul.

Export `ErrorBoundary({ error, retry })` dari file ini. Isinya layar dengan pesan *"Gagal membuka database."* atau `toUserMessage(error)`, plus tombol "Coba lagi" yang memanggil `retry`. Dengan begitu, error saat DB dibuka atau migrasi tetap tertangani.

- [ ] **Step 3: Implementasikan `AuthProvider`**

Saat mount:
1. Panggil `countUsers`. Kalau hasilnya 0, status menjadi `needs-setup`.
2. Kalau tidak, panggil `secureSessionStore.get()`, lalu `getActiveUser`. Kalau user ditemukan, status menjadi `signed-in`. Kalau tidak ditemukan, panggil `clear()` dan status menjadi `signed-out`.

`login` dan `setupAdmin` (setupAdmin langsung login) menyimpan id ke session store. `logout` memanggil `clear()`. Throttle dibuat sekali per provider dengan `useRef(createLoginThrottle())`.

- [ ] **Step 4: Buat layar setup-admin, login, (app)/_layout, (tabs)/_layout, akun, dan ganti-password**

`(app)/_layout.tsx`:
- `Stack` dengan screen `(tabs)` tanpa header.
- Layar lain memakai header ber-`title` bahasa Indonesia.
- `<Stack.Protected guard={user?.role === 'admin'}>` membungkus screen `admin` (grupnya diisi di Task 13).

`(tabs)/_layout.tsx`:
- `Tabs` dari `expo-router` dengan 4 tab: `index` "Beranda" (ikon `home`), `nasabah` "Nasabah" (`people`), `transaksi` "Transaksi" (`receipt`), dan `akun` "Akun" (`person-circle`).
- Ikon memakai `Ionicons` dari `@expo/vector-icons`.

Tab Akun:
- Menampilkan nama, username, dan role.
- Tombol "Ganti Password" membuka `/akun/ganti-password`.
- Untuk admin, ada `ListRow` menuju `/admin/jenis-sampah`, `/admin/users`, dan `/admin/laporan`. Route-nya dibuat di Task 13.
- Tombol "Keluar" memakai `useAction` dengan konfirmasi.

Form setup admin dan login menampilkan `fieldErrors` di bawah field masing-masing. Form setup admin juga memiliki field "Konfirmasi password" yang dicek di layar dengan pesan "Konfirmasi password tidak sama".

- [ ] **Step 5: Verifikasi statis**

Jalankan `npm test && npx tsc --noEmit && npx expo lint`. Hasil yang diharapkan: semua lulus.

- [ ] **Step 6: Verifikasi manual di Expo Go**

Jalankan `npx expo start`, lalu buka di Android atau iOS. Cek urutan ini:
1. Buka pertama kali: muncul Buat Akun Admin.
2. Simpan: masuk ke tab Beranda.
3. Tutup aplikasi sepenuhnya, lalu buka lagi: tetap login.
4. Keluar: muncul Login.
5. Salah password 5 kali: muncul pesan terkunci.
6. Login yang benar: masuk.

Catat waktu login. Kalau lebih dari 1 detik, turunkan `HASH_ITERATIONS`. Kalau jauh di bawah 300 ms, naikkan. Catat nilai akhirnya di pesan commit.

- [ ] **Step 7: Commit** — `git commit -m "Add app shell with auth guards, setup admin, login, and account tab"`

---

### Task 11: Layar nasabah

**Files:**
- Modify: `src/app/(app)/(tabs)/nasabah.tsx`
- Create: `src/app/(app)/nasabah/[id].tsx`, `src/app/(app)/nasabah/form.tsx` (param opsional `?id=` untuk mode edit)

**Interfaces:**
- Consumes: `listNasabah`, `getNasabah`, `createNasabah`, `updateNasabah`, `setNasabahAktif`, `getSaldo`, `listTransaksi({ nasabahId })`, `formatRupiah`, `formatTanggal`, serta komponen dan hook dari Task 10.

- [ ] **Step 1: Buat tab Nasabah**

- `TextField` untuk pencarian, dengan query yang di-debounce 300 ms.
- Segmen "Aktif / Nonaktif".
- `FlatList` berisi `ListRow` (judul nama, subjudul kode dan no HP).
- Tombol "+ Tambah" membuka `/nasabah/form`.
- `EmptyState` "Belum ada nasabah".

- [ ] **Step 2: Buat layar Detail nasabah**

- Kartu saldo `formatRupiah(saldo)`.
- Data diri.
- Tombol "Setor" (`/setoran/baru?nasabahId=`) dan "Tarik" (`/penarikan/baru?nasabahId=`). Keduanya disembunyikan kalau nasabah nonaktif.
- Tombol "Edit".
- Tombol "Nonaktifkan" atau "Aktifkan" dengan konfirmasi.
- Daftar riwayat `listTransaksi({ nasabahId })`. Menekan baris membuka `/transaksi/[id]`.
- Transaksi dibatalkan ditampilkan dengan teks dicoret dan label "Dibatalkan".

- [ ] **Step 3: Buat Form nasabah**

- Field nama, no HP (`keyboardType="phone-pad"`), dan alamat (`multiline`).
- `fieldErrors` dipetakan ke field masing-masing.
- Setelah tambah berhasil, gunakan `router.replace('/nasabah/' + id)`. Setelah edit berhasil, gunakan `router.back()`.

- [ ] **Step 4: Verifikasi**

1. Jalankan `npx tsc --noEmit && npx expo lint`. Hasil yang diharapkan: lulus.
2. Cek manual: tambah 2 nasabah, cari dengan potongan nama, edit no HP, nonaktifkan nasabah bersaldo 0, lalu aktifkan lagi.

- [ ] **Step 5: Commit** — `git commit -m "Add customer screens"`

---

### Task 12: Layar setoran, penarikan, tab Transaksi, dan detail transaksi + void

**Files:**
- Modify: `src/app/(app)/(tabs)/transaksi.tsx`
- Create: `src/app/(app)/setoran/baru.tsx`, `src/app/(app)/penarikan/baru.tsx`, `src/app/(app)/transaksi/[id].tsx`, `src/components/nasabah-picker.tsx`

**Interfaces:**
- Consumes:
  - `createSetoran`, `createPenarikan`, `listTransaksi`, `getTransaksiDetail`, `voidTransaksi`.
  - `listJenisSampah({ hanyaAktif: true })`, `listNasabah({ aktif: true })`, `getSaldo`.
  - `parseBeratKgToGram`, `parseRupiah`, `hitungSubtotal`, `can`.
- Produces: `<NasabahPicker value: Nasabah | null onChange(n: Nasabah) />`: field pencarian dengan daftar hasil di bawahnya, hanya untuk nasabah aktif.

- [ ] **Step 1: Buat layar Setoran baru**

- Kalau param `nasabahId` ada, nasabah sudah terpilih. Kalau tidak, tampilkan `NasabahPicker`.
- Baris item berisi pilihan jenis sampah (daftar tombol berbentuk chip dari jenis aktif yang belum dipakai), `TextField` berat dengan `keyboardType="decimal-pad"`, subtotal live memakai `hitungSubtotal(parseBeratKgToGram(text) ?? 0, harga)`, dan tombol hapus baris.
- Tombol "+ Tambah jenis sampah".
- Total live.
- Berat yang tidak valid menampilkan error "Berat tidak valid" di baris itu dan menonaktifkan tombol Simpan.
- Setelah simpan, gunakan `router.replace('/nasabah/' + nasabahId)`.
- Kalau belum ada jenis sampah aktif, tampilkan `EmptyState` "Belum ada jenis sampah. Minta admin menambahkannya."

- [ ] **Step 2: Buat layar Penarikan baru**

- Pilih nasabah (sama seperti setoran) dan tampilkan "Saldo: Rp X".
- Field nominal memakai `keyboardType="number-pad"` dan `parseRupiah`.
- Field catatan.
- Tombol "Tarik semua" mengisi nominal dengan saldo.
- Error `INSUFFICIENT_BALANCE` muncul sebagai Alert lewat `useAction`.

- [ ] **Step 3: Buat tab Transaksi**

- Segmen filter tipe (Semua/Setoran/Penarikan) dan status (Semua/Aktif/Dibatalkan).
- `FlatList` dengan ikon atau warna per tipe: setoran `+Rp` hijau, penarikan `−Rp` merah.
- Tombol cepat "+ Setoran" dan "+ Penarikan" di header.

- [ ] **Step 4: Buat layar Detail transaksi**

- Menampilkan semua field `TransaksiDetail`. Untuk setoran, ada tabel item (jenis, berat, harga/kg, subtotal).
- Kalau dibatalkan, tampilkan kotak berisi "Dibatalkan oleh … pada … — alasan".
- Kalau `can(user, 'transaksi.void') && status === 'aktif'`, tampilkan tombol "Batalkan Transaksi". Tombol ini membuka form alasan inline (`TextField` multiline + tombol Konfirmasi) dengan konfirmasi `useAction`.

- [ ] **Step 5: Verifikasi**

1. Jalankan `npx tsc --noEmit && npx expo lint`. Hasil yang diharapkan: lulus.
2. Cek manual dengan langkah 4–6 checklist spec §8.4, termasuk input `2,5` dan `10.000`.

- [ ] **Step 6: Commit** — `git commit -m "Add deposit, withdrawal, transaction list, and void screens"`

---

### Task 13: Layar Admin dan dashboard Beranda

**Files:**
- Modify: `src/app/(app)/(tabs)/index.tsx`
- Create:
  - `src/app/(app)/admin/_layout.tsx` (`Stack` biasa)
  - `src/app/(app)/admin/jenis-sampah/index.tsx`, `src/app/(app)/admin/jenis-sampah/form.tsx`
  - `src/app/(app)/admin/users/index.tsx`, `src/app/(app)/admin/users/form.tsx`
  - `src/app/(app)/admin/laporan.tsx`

**Interfaces:**
- Consumes:
  - Service jenis sampah, `listUsers`, `createPetugas`, `resetPassword`, `setUserAktif`.
  - `getRekapBulanan`, `getDashboard`, `formatBerat`, `formatRupiah`, `parseRupiah`.

- [ ] **Step 1: Buat layar Jenis Sampah**

- Daftar berisi nama, `formatRupiah(harga)/kg`, dan label Nonaktif kalau perlu.
- Tombol tambah.
- Form tambah/edit (nama, harga dengan `parseRupiah`) yang juga punya tombol nonaktif/aktifkan.

- [ ] **Step 2: Buat layar Kelola User**

- Daftar berisi nama, username, role, dan status.
- Form "Tambah Petugas" (nama, username, password).
- Aksi per user lewat `ActionSheet` atau `Alert` dengan tombol: "Reset Password" (membuka prompt password baru di form kecil) dan "Nonaktifkan/Aktifkan".
- Error `CONFLICT` dari aturan admin terakhir atau nonaktifkan diri sendiri tampil sebagai Alert.

- [ ] **Step 3: Buat layar Laporan**

- State `{ year, month }` dimulai dari bulan berjalan.
- Tombol ◀ ▶ dan judul "Desember 2026".
- Kartu total setoran, total berat, total penarikan, jumlah transaksi aktif, dan jumlah dibatalkan.
- Tabel per jenis sampah.
- `EmptyState` "Tidak ada transaksi di bulan ini" kalau semuanya 0.

- [ ] **Step 4: Buat dashboard Beranda**

- Sapaan "Halo, {nama}".
- 4 kartu dari `getDashboard`.
- Tombol cepat "+ Setoran" dan "+ Penarikan".
- Daftar 5 transaksi terakhir yang bisa ditekan.

- [ ] **Step 5: Verifikasi guard**

Login sebagai petugas. Menu Admin tidak tampil di tab Akun. Lalu buka paksa lewat deep link:

```bash
npx uri-scheme open "banksampah://admin/laporan" --android
```

Atau di iOS pakai `--ios`. Hasil yang diharapkan: tidak masuk ke layar laporan.

Setelah itu jalankan `npx tsc --noEmit && npx expo lint`. Hasil yang diharapkan: lulus.

- [ ] **Step 6: Commit** — `git commit -m "Add admin screens and dashboard"`

---

### Task 14: Verifikasi akhir

- [ ] **Step 1: Pengecekan statis**

Jalankan `npm test && npx tsc --noEmit && npx expo lint`. Hasil yang diharapkan: semua lulus.

- [ ] **Step 2: Diagnosa dependency**

Jalankan `npx expo-doctor`. Hasil yang diharapkan: tidak ada masalah kritis. Kalau ada versi yang tidak cocok, perbaiki dengan `npx expo install --fix`.

- [ ] **Step 3: Checklist manual**

Jalankan seluruh checklist manual spec §8.4 di Expo Go dari data kosong. Untuk mengosongkan data, hapus data aplikasi Expo Go atau ganti `databaseName` sementara. Catat hasil tiap langkah.

- [ ] **Step 4: Perbarui `README.md`**

Isi README dengan:
- Deskripsi singkat.
- Cara menjalankan (`npm install`, `npx expo start`).
- Cara test (`npm test`).
- Fitur dan role.
- Keterbatasan hashing (dari spec §4).

- [ ] **Step 5: Commit** — `git commit -m "Update README for Bank Sampah app"`
