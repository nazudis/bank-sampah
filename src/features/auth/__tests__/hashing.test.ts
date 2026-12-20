import { nodeHasher } from '../../../../test/node-hasher';
import { hashPassword, verifyPassword } from '../hashing';

test('hash deterministik per salt, berbeda antar salt', async () => {
  const a = await hashPassword(nodeHasher, 'rahasia1', 'aa', 3);
  expect(await hashPassword(nodeHasher, 'rahasia1', 'aa', 3)).toBe(a);
  expect(await hashPassword(nodeHasher, 'rahasia1', 'bb', 3)).not.toBe(a);
  expect(a).toMatch(/^[0-9a-f]{64}$/);
});

test('verifyPassword', async () => {
  const h = await hashPassword(nodeHasher, 'rahasia1', 'aa');
  expect(await verifyPassword(nodeHasher, 'rahasia1', 'aa', h)).toBe(true);
  expect(await verifyPassword(nodeHasher, 'rahasia2', 'aa', h)).toBe(false);
});

test('randomHex(16) panjang 32 dan acak', () => {
  expect(nodeHasher.randomHex(16)).toMatch(/^[0-9a-f]{32}$/);
  expect(nodeHasher.randomHex(16)).not.toBe(nodeHasher.randomHex(16));
});
