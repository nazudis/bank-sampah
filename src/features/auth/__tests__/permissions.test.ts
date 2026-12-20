import { assertCan, can } from '../permissions';

const admin = { id: 1, role: 'admin' } as const;
const petugas = { id: 2, role: 'petugas' } as const;

test.each([
  ['nasabah.manage', true, true],
  ['transaksi.create', true, true],
  ['transaksi.view', true, true],
  ['jenisSampah.view', true, true],
  ['jenisSampah.manage', true, false],
  ['transaksi.void', true, false],
  ['laporan.view', true, false],
  ['user.manage', true, false],
] as const)('%s admin=%p petugas=%p', (action, a, p) => {
  expect(can(admin, action)).toBe(a);
  expect(can(petugas, action)).toBe(p);
});

test('assertCan melempar FORBIDDEN', () =>
  expect(() => assertCan(petugas, 'transaksi.void')).toThrow(
    expect.objectContaining({ code: 'FORBIDDEN' }),
  ));

test('assertCan tidak melempar kalau diizinkan', () =>
  expect(() => assertCan(admin, 'transaksi.void')).not.toThrow());
