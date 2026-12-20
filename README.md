# Bank Sampah

Aplikasi mobile (Android/iOS) untuk petugas bank sampah. Aplikasi mencatat nasabah, setoran sampah yang ditimbang dan dihargai per kg, saldo tabungan nasabah, serta penarikan saldo. Dibuat dengan Expo SDK 58, React Native, Expo Router, dan TypeScript. Semua data disimpan lokal di SQLite pada satu perangkat, tanpa backend.

Proyek tugas mata kuliah Pemrograman Fullstack.

## Cara menjalankan

```bash
npm install
npx expo start
```

Lalu buka di **Expo Go** (Android/iOS) dengan memindai QR code. Aplikasi hanya menargetkan Android dan iOS, web tidak didukung (`expo-secure-store` tidak tersedia di web).

Saat pertama dibuka dengan data kosong, aplikasi menampilkan layar untuk membuat akun Admin.

## Cara test

```bash
npm test             # Jest (TZ=Asia/Jakarta)
npx tsc --noEmit     # typecheck
npx expo lint        # lint
```

Catatan: pada clone baru, jalankan `npx expo start` sekali dulu agar typed routes (`.expo/types`) dibuat. Tanpa itu `tsc` belum bisa lulus.

## Fitur dan role

Ada dua role: **Admin** dan **Petugas**. Nasabah tidak memakai aplikasi.

| Fitur | Admin | Petugas |
|---|:-:|:-:|
| Kelola nasabah (tambah, edit, nonaktif/aktifkan) | Ya | Ya |
| Catat setoran (multi-jenis) dan penarikan | Ya | Ya |
| Dashboard, riwayat, detail transaksi | Ya | Ya |
| Lihat daftar jenis sampah dan harga | Ya | Ya |
| Ganti password sendiri | Ya | Ya |
| Kelola jenis sampah dan harga | Ya | Tidak |
| Void transaksi (dengan alasan) | Ya | Tidak |
| Laporan bulanan | Ya | Tidak |
| Kelola user (tambah petugas, reset password, nonaktif/aktifkan) | Ya | Tidak |

Hak akses ditegakkan di dua lapis: guard navigasi Expo Router (`Stack.Protected`) dan pengecekan role di service (`FORBIDDEN`). Sesi login disimpan di `expo-secure-store` dan bertahan setelah aplikasi ditutup. Login dikunci 30 detik setelah 5 kali gagal berturut-turut.

## Struktur folder

```
src/app/          route Expo Router (hanya layar dan layout)
src/features/     logika bisnis per fitur (auth, nasabah, jenis-sampah, transaksi, laporan)
src/db/           migrasi, tipe, dan serialisasi database SQLite
src/lib/          util murni (format, parse, error, like)
src/components/   komponen UI bersama
src/hooks/        hook React (db, tema, aksi, query)
```

Service di `src/features` menerima antarmuka `Db` dan `Hasher`, sehingga bisa dites di Jest dengan `node:sqlite` in-memory.

## Keterbatasan

- **Hashing password:** memakai salt acak 16 byte per user dan SHA-256 yang diiterasi berkali-kali lewat `expo-crypto`. Ini lebih lemah daripada bcrypt/argon2 karena `expo-crypto` tidak menyediakan KDF. Untuk cakupan tugas ini masih dapat diterima, tetapi tidak disarankan untuk produksi.
- **Data lokal saja:** tidak ada backup/restore dan tidak ada sinkronisasi. Jika aplikasi dihapus (uninstall) atau data Expo Go dibersihkan, seluruh data hilang.

## Checklist uji manual

Jalankan di Expo Go (Android/iOS) mulai dari data kosong:

1. Buka aplikasi pertama kali, lalu buat Admin.
2. Admin menambah jenis sampah (plastik, kertas) dan satu Petugas.
3. Logout, lalu login sebagai Petugas. Pastikan menu Admin tidak tampil.
4. Tambah nasabah, catat setoran 2 jenis, lalu catat penarikan sebagian. Cek saldo.
5. Coba penarikan melebihi saldo. Penarikan harus ditolak.
6. Login sebagai Admin. Void penarikan dan cek saldo naik. Lihat laporan bulan ini.
7. Tutup aplikasi sepenuhnya, lalu buka lagi. Sesi harus tetap login.
