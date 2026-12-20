import { hitungSubtotal } from '../calc';

test('hitungSubtotal', () => {
  expect(hitungSubtotal(2500, 3000)).toBe(7500);
  expect(hitungSubtotal(333, 1000)).toBe(333);
  expect(hitungSubtotal(1, 1500)).toBe(2);
  expect(hitungSubtotal(1, 1499)).toBe(1);
});
