import { createHash, randomBytes } from 'node:crypto';

import type { Hasher } from '../src/features/auth/types';

export const nodeHasher: Hasher = {
  async sha256Hex(input) {
    return createHash('sha256').update(input).digest('hex');
  },
  randomHex(bytes) {
    return randomBytes(bytes).toString('hex');
  },
};
