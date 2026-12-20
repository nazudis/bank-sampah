import { formatBerat, formatRupiah, formatTanggal } from '../format';
import { escapeLike } from '../like';

test('formatRupiah', () => {
  expect(formatRupiah(12500)).toBe('Rp 12.500');
  expect(formatRupiah(0)).toBe('Rp 0');
  expect(formatRupiah(1250000)).toBe('Rp 1.250.000');
});
test('formatBerat', () => {
  expect(formatBerat(2500)).toBe('2,5 kg');
  expect(formatBerat(1)).toBe('0,001 kg');
  expect(formatBerat(3000)).toBe('3 kg');
});
test('formatTanggal memakai waktu lokal (TZ=Asia/Jakarta)', () => {
  expect(formatTanggal('2026-12-20T07:05:00.000Z')).toBe('20 Des 2026 14:05');
});
test('escapeLike', () => expect(escapeLike('50%_a\\')).toBe('50\\%\\_a\\\\'));
