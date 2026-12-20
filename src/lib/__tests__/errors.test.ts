import { AppError, toUserMessage } from '../errors';

test('AppError menyimpan code, message, dan fieldErrors', () => {
  const e = new AppError('VALIDATION', 'Data tidak valid', { nama: 'Nama wajib diisi' });
  expect(e).toBeInstanceOf(AppError);
  expect(e).toBeInstanceOf(Error);
  expect(e.name).toBe('AppError');
  expect(e.code).toBe('VALIDATION');
  expect(e.message).toBe('Data tidak valid');
  expect(e.fieldErrors).toEqual({ nama: 'Nama wajib diisi' });
});

test('toUserMessage mengembalikan message untuk AppError', () => {
  expect(toUserMessage(new AppError('NOT_FOUND', 'Nasabah tidak ditemukan'))).toBe('Nasabah tidak ditemukan');
});

test('toUserMessage mengembalikan pesan umum untuk error lain dan mencatatnya', () => {
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
  const err = new Error('boom');
  expect(toUserMessage(err)).toBe('Terjadi kesalahan, coba lagi.');
  expect(spy).toHaveBeenCalledWith(err);
  spy.mockRestore();
});
