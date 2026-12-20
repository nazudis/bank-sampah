import { AppError } from '../../lib/errors';
import type { Actor, Role } from './types';

export type Action =
  | 'nasabah.manage'
  | 'transaksi.create'
  | 'transaksi.view'
  | 'jenisSampah.view'
  | 'jenisSampah.manage'
  | 'transaksi.void'
  | 'laporan.view'
  | 'user.manage';

const ADMIN_ONLY: Action[] = ['jenisSampah.manage', 'transaksi.void', 'laporan.view', 'user.manage'];

const ALLOWED: Record<Role, (action: Action) => boolean> = {
  admin: () => true,
  petugas: (action) => !ADMIN_ONLY.includes(action),
};

export function can(actor: Actor, action: Action): boolean {
  return ALLOWED[actor.role](action);
}

export function assertCan(actor: Actor, action: Action): void {
  if (!can(actor, action)) {
    throw new AppError('FORBIDDEN', 'Anda tidak memiliki akses untuk aksi ini.');
  }
}
