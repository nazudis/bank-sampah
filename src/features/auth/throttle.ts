import { AppError } from '../../lib/errors';

export type LoginThrottle = {
  check(): void;
  recordFailure(): void;
  reset(): void;
};

export function createLoginThrottle(opts?: {
  maxAttempts?: number;
  lockMs?: number;
  now?: () => number;
}): LoginThrottle {
  const maxAttempts = opts?.maxAttempts ?? 5;
  const lockMs = opts?.lockMs ?? 30_000;
  const now = opts?.now ?? Date.now;
  let failures = 0;
  let lockedAt: number | null = null;

  return {
    check() {
      if (lockedAt === null) return;
      const remaining = lockedAt + lockMs - now();
      if (remaining > 0) {
        throw new AppError(
          'LOCKED',
          `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(remaining / 1000)} detik.`,
        );
      }
      lockedAt = null;
      failures = 0;
    },
    recordFailure() {
      failures += 1;
      if (failures >= maxAttempts) lockedAt = now();
    },
    reset() {
      failures = 0;
      lockedAt = null;
    },
  };
}
