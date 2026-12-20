import { namaError, normalizeUsername, passwordError, usernameError } from '../validation';

test('username', () => {
  expect(normalizeUsername('  Admin_1 ')).toBe('admin_1');
  expect(usernameError('ab')).not.toBeNull();
  expect(usernameError('a'.repeat(21))).not.toBeNull();
  expect(usernameError('budi-s')).not.toBeNull();
  expect(usernameError('budi_s1')).toBeNull();
  expect(usernameError('abc')).toBeNull();
  expect(usernameError('a'.repeat(20))).toBeNull();
});

test('password minimal 6', () => {
  expect(passwordError('12345')).not.toBeNull();
  expect(passwordError('123456')).toBeNull();
});

test('nama minimal 3 setelah trim', () => {
  expect(namaError('  ab ')).not.toBeNull();
  expect(namaError('Ani')).toBeNull();
});
