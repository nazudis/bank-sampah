import type { Hasher } from './types';

export const HASH_ITERATIONS = 1000;

export async function hashPassword(
  hasher: Hasher,
  password: string,
  salt: string,
  iterations = HASH_ITERATIONS,
): Promise<string> {
  let h = salt + password;
  for (let i = 0; i < iterations; i++) h = await hasher.sha256Hex(h);
  return h;
}

export async function verifyPassword(
  hasher: Hasher,
  password: string,
  salt: string,
  expectedHash: string,
  iterations = HASH_ITERATIONS,
): Promise<boolean> {
  const actual = await hashPassword(hasher, password, salt, iterations);
  return actual === expectedHash;
}
