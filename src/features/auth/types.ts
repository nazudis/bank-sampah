export type Role = 'admin' | 'petugas';

export type User = {
  id: number;
  nama: string;
  username: string;
  role: Role;
  aktif: boolean;
  createdAt: string;
};

export type Actor = Pick<User, 'id' | 'role'>;

export interface Hasher {
  sha256Hex(input: string): Promise<string>;
  randomHex(bytes: number): string;
}
