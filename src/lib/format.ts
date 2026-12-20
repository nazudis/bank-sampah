const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

// Manual (bukan Intl) agar hasilnya deterministik di Hermes.
export function formatRupiah(n: number): string {
  const digits = String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `Rp ${digits}`;
}

export function formatBerat(gram: number): string {
  const kg = Math.floor(gram / 1000);
  const sisa = gram % 1000;
  if (sisa === 0) return `${kg} kg`;
  const desimal = String(sisa).padStart(3, '0').replace(/0+$/, '');
  return `${kg},${desimal} kg`;
}

export function formatTanggal(iso: string): string {
  const d = new Date(iso);
  const jam = String(d.getHours()).padStart(2, '0');
  const menit = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()} ${jam}:${menit}`;
}
