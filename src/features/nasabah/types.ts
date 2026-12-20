export type Nasabah = {
  id: number;
  kode: string;
  nama: string;
  noHp: string | null;
  alamat: string | null;
  aktif: boolean;
  createdAt: string;
};
export type NasabahInput = { nama: string; noHp?: string; alamat?: string };
