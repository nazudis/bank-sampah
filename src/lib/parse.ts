// Berat: titik atau koma sebagai pemisah desimal (hanya satu), maksimal 3 digit desimal.
export function parseBeratKgToGram(input: string): number | null {
  const s = input.trim();
  const m = /^(\d+)(?:[.,](\d{1,3}))?$/.exec(s);
  if (!m) return null;
  const kg = Number(m[1]);
  const gram = m[2] ? Number(m[2].padEnd(3, '0')) : 0;
  const total = kg * 1000 + gram;
  return total > 0 && Number.isSafeInteger(total) ? total : null;
}

// Rupiah: awalan "Rp" dan spasi dibuang; titik hanya sebagai pemisah ribuan (3 digit per kelompok).
export function parseRupiah(input: string): number | null {
  const s = input.replace(/^\s*rp/i, '').replace(/\s+/g, '');
  let n: number;
  if (/^\d+$/.test(s)) n = Number(s);
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) n = Number(s.replace(/\./g, ''));
  else return null;
  return Number.isSafeInteger(n) ? n : null;
}
