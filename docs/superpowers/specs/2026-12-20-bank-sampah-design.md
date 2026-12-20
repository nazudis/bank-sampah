# Spec Desain — Sistem Informasi Bank Sampah

- **Tanggal:** 2026-12-20
- **Status:** Disetujui per bagian lewat brainstorming, menunggu review spec tertulis
- **Stack:** Expo SDK 58, React Native 0.88, Expo Router, TypeScript, `expo-sqlite` (tanpa backend)

## 1. Tujuan & konteks

Aplikasi mobile sederhana untuk **petugas bank sampah**. Aplikasi ini mencatat nasabah, setoran sampah yang ditimbang dan dihargai per kg, saldo tabungan nasabah, serta penarikan saldo. Proyek ini adalah tugas mata kuliah Pemrograman Fullstack. Targetnya fitur inti yang berjalan benar dan bisa didemokan, dengan **autentikasi dan otorisasi berbasis role** sebagai salah satu aspek penilaian.

### Batasan
- Semua data tersimpan lokal di SQLite pada **satu perangkat**. Tidak ada backend dan tidak ada sinkronisasi.
- Target platform **hanya Android dan iOS**. Web tidak didukung karena `expo-secure-store` tidak tersedia di web.
- Nasabah **tidak** memakai aplikasi. Penggunanya hanya Admin dan Petugas.
- Bahasa antarmuka: **Bahasa Indonesia**. Format uang `Rp 12.500` dan berat `2,5 kg`.

### Kriteria keberhasilan
1. Admin pertama bisa dibuat, lalu Admin bisa menambah akun Petugas.
2. Petugas bisa mengelola nasabah serta mencatat setoran (multi-jenis) dan penarikan, dengan saldo yang selalu benar.
3. Admin bisa membatalkan (void) transaksi beserta alasannya, dan saldo menyesuaikan otomatis.
4. Hak akses per role ditegakkan di navigasi **dan** di lapisan logika bisnis.
5. Dashboard dan laporan bulanan menampilkan angka yang konsisten dengan transaksi.
6. Sesi login bertahan setelah aplikasi ditutup dan dibuka lagi.
7. `npx expo lint`, `npx tsc --noEmit`, dan semua test lulus.

### Di luar cakupan
Penjualan sampah ke pengepul atau stok gudang, cetak atau bagikan bukti transaksi, backup/restore database, akses untuk nasabah, versi web, sinkronisasi multi-perangkat, laporan dengan rentang tanggal bebas, dan pencatatan transaksi mundur (backdate).

## 2. Arsitektur

Pendekatan yang dipilih: **`expo-sqlite` langsung dengan lapisan repository**. SQL ditulis manual dan hanya berada di `src/db/` dan `src/features/*/repo.ts`. Layar tidak pernah menulis SQL. Layar hanya memanggil fungsi service.

```
src/app/          route/screen Expo Router saja
src/db/           tipe Db, koneksi, migrasi (PRAGMA user_version)
src/features/
  auth/           hashing, session, AuthContext, users repo + service, permissions
  nasabah/        repo + service + validasi
  jenis-sampah/   repo + service + validasi
  transaksi/      repo + service (setoran, penarikan, void, saldo)
  laporan/        query dashboard & rekap bulanan
src/lib/          AppError, format rupiah/tanggal/berat, konversi kg↔gram
src/components/   komponen UI yang dipakai ulang
```

### Antarmuka database (`Db`)
Repository dan service menerima objek `db` bertipe antarmuka kecil, bukan `expo-sqlite` secara langsung:

```ts
interface Db {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params?: SQLParams): Promise<{ lastInsertRowId: number; changes: number }>;
  getFirstAsync<T>(sql: string, params?: SQLParams): Promise<T | null>;
  getAllAsync<T>(sql: string, params?: SQLParams): Promise<T[]>;
  withTransactionAsync(fn: () => Promise<void>): Promise<void>;
}
```

- Di aplikasi, `db` berasal dari `useSQLiteContext()` (`expo-sqlite`, di dalam `<SQLiteProvider onInit={migrate}>`).
- Di test, `db` adalah adapter di atas `node:sqlite` (Node 22+, in-memory).
- Semua query memakai parameter terikat (`?`). `execAsync` hanya dipakai untuk DDL statis dan PRAGMA, karena tidak meng-escape parameter.
- Operasi tulis multi-langkah memakai `withTransactionAsync`, **bukan** `withExclusiveTransactionAsync`. Versi exclusive berjalan di koneksi baru, sehingga `PRAGMA foreign_keys = ON` tidak berlaku di dalamnya.

### Hashing (`Hasher`)
Hashing password juga lewat antarmuka kecil (`sha256Hex(input)`, `randomHex(bytes)`):
- Di aplikasi memakai `expo-crypto` (`digestStringAsync(CryptoDigestAlgorithm.SHA256, …)` dan `getRandomBytes`).
- Di test memakai `node:crypto`.

## 3. Model data

Uang disimpan sebagai **rupiah bulat (INTEGER)** dan berat sebagai **gram (INTEGER)**. Waktu disimpan sebagai teks ISO 8601 (UTC).

| Tabel | Kolom |
|---|---|
| `users` | `id` PK, `nama` TEXT NOT NULL, `username` TEXT NOT NULL UNIQUE, `password_hash` TEXT NOT NULL, `salt` TEXT NOT NULL, `role` TEXT NOT NULL CHECK IN ('admin','petugas'), `aktif` INTEGER NOT NULL DEFAULT 1, `created_at` TEXT NOT NULL |
| `nasabah` | `id` PK, `kode` TEXT NOT NULL UNIQUE, `nama` TEXT NOT NULL, `no_hp` TEXT, `alamat` TEXT, `aktif` INTEGER NOT NULL DEFAULT 1, `created_at` TEXT NOT NULL |
| `jenis_sampah` | `id` PK, `nama` TEXT NOT NULL UNIQUE, `harga_per_kg` INTEGER NOT NULL CHECK > 0, `aktif` INTEGER NOT NULL DEFAULT 1 |
| `transaksi` | `id` PK, `nasabah_id` FK→nasabah, `tipe` TEXT CHECK IN ('setoran','penarikan'), `total` INTEGER NOT NULL CHECK > 0, `tanggal` TEXT NOT NULL, `catatan` TEXT, `petugas_id` FK→users, `status` TEXT NOT NULL DEFAULT 'aktif' CHECK IN ('aktif','dibatalkan'), `void_by` FK→users NULL, `void_reason` TEXT NULL, `void_at` TEXT NULL |
| `setoran_detail` | `id` PK, `transaksi_id` FK→transaksi, `jenis_sampah_id` FK→jenis_sampah, `berat_gram` INTEGER CHECK > 0, `harga_per_kg` INTEGER NOT NULL, `subtotal` INTEGER NOT NULL, UNIQUE(`transaksi_id`, `jenis_sampah_id`) |

Indeks: `transaksi(nasabah_id, status)` dan `transaksi(tanggal)`.

### Keputusan
- **Saldo tidak disimpan.** Saldo dihitung dengan `SUM(total setoran aktif) − SUM(total penarikan aktif)` per nasabah. Void cukup mengubah `status`.
- **Harga di-snapshot** ke `setoran_detail.harga_per_kg`, sehingga perubahan harga tidak memengaruhi transaksi lama.
- **Tidak ada hapus permanen.** Nasabah, jenis sampah, dan user hanya dinonaktifkan (`aktif = 0`).
- Database dibuka dengan `PRAGMA foreign_keys = ON` dan `PRAGMA journal_mode = WAL`. Migrasi berjalan di `onInit` memakai pola `PRAGMA user_version` (versi 1 = seluruh skema di atas).
- **Tidak ada seed jenis sampah atau user.** Admin pertama dibuat lewat layar setup, dan jenis sampah diisi sendiri oleh Admin.

## 4. Auth & role

### Alur
1. **Setup pertama:** kalau tabel `users` kosong, aplikasi menampilkan layar *Buat Akun Admin* (nama, username, password, konfirmasi password). `setupAdmin` gagal kalau sudah ada user.
2. **Login:** username + password. Kalau gagal, pesannya selalu *"Username atau password salah"*. Setelah **5 kali gagal berturut-turut**, login dikunci **30 detik**. Penghitung ini disimpan di memori dan direset saat login berhasil. Akun nonaktif ditolak dengan pesan yang sama.
3. **Sesi:** setelah login berhasil, `user_id` disimpan di `expo-secure-store` dengan kunci `session_user_id`. Saat aplikasi dibuka, user dimuat ulang dari DB. Kalau user tidak ada atau nonaktif, sesi dihapus. Logout menghapus kunci tersebut.
4. **`AuthContext`** menyediakan `status` (`loading` | `needs-setup` | `signed-out` | `signed-in`), `user`, `setupAdmin`, `login`, `logout`, dan `changePassword`.

### Password
- Minimal 6 karakter.
- Salt acak 16 byte (hex) per user.
- `hash = SHA-256` yang di-iterasi sebanyak `HASH_ITERATIONS` kali atas `salt + password`. Angkanya disetel saat implementasi supaya login di perangkat terasa di bawah 1 detik.
- Perbandingan hash dilakukan setelah seluruh iterasi selesai.
- **Keterbatasan yang diketahui:** ini lebih lemah dari bcrypt/argon2, karena `expo-crypto` tidak menyediakan KDF. Untuk cakupan tugas ini masih dapat diterima.

### Username
3–20 karakter, terdiri dari `[a-z0-9_]`, dan unik. Input otomatis diubah ke huruf kecil.

### Matriks hak akses

| Aksi | Admin | Petugas |
|---|:-:|:-:|
| Kelola nasabah (tambah, edit, nonaktif/aktifkan) | ✅ | ✅ |
| Catat setoran & penarikan | ✅ | ✅ |
| Lihat dashboard, riwayat, detail transaksi | ✅ | ✅ |
| Lihat daftar jenis sampah & harga | ✅ | ✅ |
| Ganti password sendiri | ✅ | ✅ |
| Kelola jenis sampah & harga | ✅ | ❌ |
| Void transaksi | ✅ | ❌ |
| Lihat laporan bulanan | ✅ | ❌ |
| Kelola user (tambah petugas, reset password, nonaktif/aktifkan) | ✅ | ❌ |

### Penegakan di dua lapis
1. **Navigasi:** route dibagi menjadi grup belum-login dan sudah-login dengan guard Expo Router. Route dan menu khusus Admin tidak dapat diakses atau tidak ditampilkan untuk Petugas. API guard yang tepat untuk SDK 58 diverifikasi dari dokumentasi saat penyusunan plan.
2. **Service:** setiap fungsi sensitif memanggil `requireRole(actor, 'admin')` atau `can(actor, aksi)`, lalu melempar `AppError('FORBIDDEN')` kalau tidak berhak.

### Aturan akun
- Admin tidak dapat menonaktifkan dirinya sendiri.
- Harus selalu ada minimal satu admin aktif.
- Reset password oleh Admin menetapkan password baru untuk user lain.

## 5. Layar & navigasi

### Belum login
- `Buat Akun Admin`: hanya saat belum ada user sama sekali.
- `Login`

### Sudah login: 4 tab
| Tab | Isi |
|---|---|
| **Beranda** | Total nasabah aktif, total saldo beredar, setoran bulan ini (Rp & kg), 5 transaksi terakhir, tombol cepat **+ Setoran** dan **+ Penarikan** |
| **Nasabah** | Daftar dengan pencarian nama/kode, filter aktif/nonaktif, tombol tambah |
| **Transaksi** | Riwayat semua transaksi dengan filter tipe dan status |
| **Akun** | Profil, ganti password, logout. Khusus Admin: menu Jenis Sampah, Kelola User, dan Laporan |

### Layar turunan
- **Detail nasabah:** data diri, saldo saat ini, riwayat transaksi, serta tombol Setor, Tarik, Edit, dan Nonaktifkan/Aktifkan.
- **Form nasabah:** satu layar untuk tambah dan edit.
- **Setoran baru:**
  1. Pilih nasabah aktif lewat pencarian. Langkah ini dilewati kalau dibuka dari detail nasabah.
  2. Tambah baris berisi jenis sampah aktif + berat (kg).
  3. Subtotal dan total tampil langsung.
  4. Simpan, lalu kembali ke detail nasabah.
- **Penarikan baru:** pilih nasabah dan tampilkan saldonya, input nominal, isi catatan opsional, lalu simpan.
- **Detail transaksi:** rincian item (untuk setoran), petugas pencatat, dan status. Kalau dibatalkan, tampilkan siapa yang membatalkan, kapan, dan alasannya. Untuk Admin, ada tombol **Batalkan** dengan input alasan.
- **Admin › Jenis Sampah:** daftar, tambah/edit harga, dan nonaktif/aktifkan.
- **Admin › Kelola User:** daftar, tambah petugas, reset password, dan nonaktif/aktifkan.
- **Admin › Laporan:** per bulan dengan navigasi ◀ ▶. Isinya total setoran (Rp & kg), total penarikan (Rp), rincian per jenis sampah (kg & Rp), jumlah transaksi aktif, dan jumlah transaksi yang dibatalkan. Transaksi yang dibatalkan tidak dihitung dalam total.

Boilerplate Expo (`explore.tsx`, komponen dan aset contoh) dihapus. Dark mode mengikuti pengaturan sistem dan memakai tema yang sudah ada di `src/constants/theme.ts`.

## 6. Aturan bisnis

### Nasabah
- `nama` wajib diisi, minimal 3 karakter setelah di-trim.
- `no_hp` opsional. Kalau diisi, harus 10–15 digit angka.
- `alamat` opsional.
- `kode` dibuat otomatis dengan format `NSB-` + nomor urut minimal 4 digit (`NSB-0001`). Nomornya = `id` nasabah, diisi dalam transaksi yang sama dengan insert. Kode tidak dapat diubah.
- Nasabah **hanya dapat dinonaktifkan kalau saldonya Rp 0**.
- Nasabah nonaktif tidak bisa menerima setoran atau penarikan baru, tetapi dapat diaktifkan kembali.

### Jenis sampah
- `nama` wajib diisi dan unik (tanpa membedakan huruf besar/kecil).
- `harga_per_kg` berupa bilangan bulat lebih dari 0.
- Jenis sampah yang nonaktif tidak muncul di form setoran.

### Setoran
- Minimal 1 item.
- Berat > 0, maksimal 3 angka di belakang koma, dan maksimal 1.000 kg per item. Input menerima koma maupun titik sebagai pemisah desimal.
- Jenis sampah tidak boleh duplikat dalam satu setoran.
- `berat_gram = round(berat_kg × 1000)`, `subtotal = round(berat_gram × harga_per_kg / 1000)`, dan `total = Σ subtotal`. Total harus lebih dari 0.
- Nasabah dan semua jenis sampah yang dipakai harus berstatus aktif.
- Data induk dan detail disimpan dalam satu `withTransactionAsync`.

### Penarikan
- Nominal berupa bilangan bulat lebih dari 0.
- Nominal ≤ saldo. Saldo **dihitung ulang di dalam `withTransactionAsync`** sebelum insert.
- Nasabah harus berstatus aktif.

### Void (khusus Admin)
- Hanya transaksi dengan `status = 'aktif'` yang dapat dibatalkan.
- `void_reason` wajib diisi, minimal 5 karakter.
- **Void setoran ditolak kalau saldo setelah void menjadi negatif**, dengan pesan *"Saldo tidak cukup. Batalkan penarikan terkait terlebih dahulu."* Pengecekan dilakukan di dalam transaksi DB.
- Void penarikan selalu diizinkan karena menambah saldo.
- Void mengisi `status`, `void_by`, `void_reason`, dan `void_at`.

### Tanggal
`tanggal` transaksi selalu waktu saat dicatat dan tidak dapat diubah. Laporan bulanan dikelompokkan berdasarkan bulan dalam **zona waktu lokal perangkat**.

## 7. Penanganan error

- **`AppError`** memiliki `code` (`VALIDATION`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `AUTH_FAILED`, `LOCKED`, `INSUFFICIENT_BALANCE`), `message` berbahasa Indonesia yang siap ditampilkan, dan `fieldErrors` opsional (`Record<string, string>`).
- **Error validasi** ditampilkan di bawah field terkait. **Error aksi** ditampilkan dengan `Alert`.
- **Error tak terduga** ditampilkan dengan pesan *"Terjadi kesalahan, coba lagi."* lalu dicatat dengan `console.error`.
- **Gagal membuka DB atau migrasi:** tampilkan layar error dengan tombol "Coba lagi".
- **Tombol simpan** dinonaktifkan selama proses berjalan untuk mencegah simpan ganda.
- **Konfirmasi** wajib sebelum void, nonaktifkan nasabah/user/jenis sampah, reset password, dan logout.

## 8. Testing

1. **Unit test** (Jest dengan preset `jest-expo`) untuk fungsi murni: konversi kg↔gram, subtotal/total, format rupiah, semua validator, dan `can()`/`requireRole()` untuk setiap baris matriks hak akses.
2. **Integration test** untuk service dan repository dengan adapter `Db` di atas `node:sqlite` in-memory, menjalankan migrasi yang sama dengan aplikasi. Skenario minimal:
   - Saldo benar setelah setoran dan penarikan.
   - Penarikan melebihi saldo ditolak.
   - Void setoran yang membuat saldo minus ditolak, sedangkan void penarikan berhasil.
   - Petugas ditolak (`FORBIDDEN`) untuk void, kelola user, kelola jenis sampah, dan laporan.
   - `setupAdmin` hanya berhasil sekali.
   - Login: password salah ditolak, akun nonaktif ditolak, dan 5 kali gagal menghasilkan `LOCKED`.
   - Admin terakhir tidak dapat dinonaktifkan, dan admin tidak dapat menonaktifkan dirinya sendiri.
   - Nasabah dengan saldo > 0 tidak dapat dinonaktifkan.
   - Snapshot harga: mengubah harga tidak memengaruhi subtotal setoran lama.
   - Rekap laporan bulanan tidak menghitung transaksi yang dibatalkan.
3. **Pengecekan statis:** `npx expo lint` dan `npx tsc --noEmit` sebelum setiap tugas dinyatakan selesai.
4. **Checklist manual di Expo Go (Android/iOS):**
   1. Buka aplikasi pertama kali, lalu buat Admin.
   2. Admin menambah jenis sampah (plastik, kertas) dan satu Petugas.
   3. Logout, lalu login sebagai Petugas. Pastikan menu Admin tidak tampil.
   4. Tambah nasabah, catat setoran 2 jenis, lalu catat penarikan sebagian. Cek saldo.
   5. Coba penarikan melebihi saldo. Penarikan harus ditolak.
   6. Login sebagai Admin. Void penarikan dan cek saldo naik. Lihat laporan bulan ini.
   7. Tutup aplikasi sepenuhnya, lalu buka lagi. Sesi harus tetap login.

Komponen UI dan navigasi tidak dites otomatis. Keduanya dicakup oleh checklist manual.

## 9. Dependency baru

Dipasang dengan `npx expo install`: `expo-sqlite`, `expo-crypto`, `expo-secure-store`, serta `jest-expo`, `jest`, dan `@types/jest` sebagai dev dependency. Versi dan konfigurasi Jest diverifikasi dari dokumentasi Expo SDK 58 saat penyusunan plan.
