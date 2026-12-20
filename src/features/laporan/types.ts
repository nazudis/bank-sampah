import type { TransaksiListItem } from '../transaksi/types';

export type RekapPerJenis = { jenisSampahId: number; nama: string; beratGram: number; total: number };

export type RekapBulanan = {
  totalSetoran: number;
  totalBeratGram: number;
  totalPenarikan: number;
  jumlahTransaksiAktif: number;
  jumlahDibatalkan: number;
  perJenis: RekapPerJenis[];
};

export type Dashboard = {
  totalNasabahAktif: number;
  totalSaldo: number;
  setoranBulanIni: number;
  beratBulanIniGram: number;
  transaksiTerakhir: TransaksiListItem[];
};
