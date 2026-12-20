export type TipeTransaksi = 'setoran' | 'penarikan';
export type StatusTransaksi = 'aktif' | 'dibatalkan';

export type TransaksiListItem = {
  id: number;
  nasabahId: number;
  nasabahKode: string;
  nasabahNama: string;
  tipe: TipeTransaksi;
  total: number;
  tanggal: string;
  status: StatusTransaksi;
  petugasNama: string;
};

export type SetoranItem = {
  jenisSampahId: number;
  jenisSampahNama: string;
  beratGram: number;
  hargaPerKg: number;
  subtotal: number;
};

export type TransaksiDetail = TransaksiListItem & {
  catatan: string | null;
  items: SetoranItem[];
  voidByNama: string | null;
  voidReason: string | null;
  voidAt: string | null;
};
