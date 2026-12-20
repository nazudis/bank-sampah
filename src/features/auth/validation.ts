export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function usernameError(u: string): string | null {
  if (u.length < 3 || u.length > 20) return 'Username harus 3–20 karakter.';
  if (!/^[a-z0-9_]+$/.test(u)) return 'Username hanya boleh berisi huruf kecil, angka, dan garis bawah.';
  return null;
}

export function passwordError(p: string): string | null {
  return p.length < 6 ? 'Password minimal 6 karakter.' : null;
}

export function namaError(nama: string): string | null {
  return nama.trim().length < 3 ? 'Nama minimal 3 karakter.' : null;
}
