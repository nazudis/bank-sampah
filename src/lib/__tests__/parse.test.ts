import { parseBeratKgToGram, parseRupiah } from '../parse';

test.each([
  ['2,5', 2500], ['2.5', 2500], ['0,001', 1], [' 3 ', 3000], ['1.000', 1000], ['10', 10000],
])('parseBeratKgToGram(%p) = %p', (i, o) => expect(parseBeratKgToGram(i)).toBe(o));
test.each(['', 'abc', '1,2,3', '2,', ',5x', '-1', '0,0001'])('parseBeratKgToGram(%p) = null', (i) =>
  expect(parseBeratKgToGram(i)).toBeNull());
test.each([
  ['10000', 10000], ['10.000', 10000], ['Rp 10.000', 10000], ['rp10.000', 10000], [' 1.250.000 ', 1250000], ['0', 0],
])('parseRupiah(%p) = %p', (i, o) => expect(parseRupiah(i)).toBe(o));
test.each(['', 'abc', '10,5', '-500', '1.00.0'])('parseRupiah(%p) = null', (i) => expect(parseRupiah(i)).toBeNull());
test.each(['99999999999999999999', '9'.repeat(400), '99.999.999.999.999.999.999'])(
  'parseRupiah(%p) = null (di luar integer aman)', (i) => expect(parseRupiah(i)).toBeNull());
test.each(['99999999999999999999', '9'.repeat(400), '9999999999999999,999'])(
  'parseBeratKgToGram(%p) = null (di luar integer aman)', (i) => expect(parseBeratKgToGram(i)).toBeNull());
