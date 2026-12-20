import * as Crypto from 'expo-crypto';

import type { Hasher } from './types';

export const expoHasher: Hasher = {
  sha256Hex(input) {
    return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input);
  },
  randomHex(bytes) {
    return Array.from(Crypto.getRandomBytes(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
  },
};
