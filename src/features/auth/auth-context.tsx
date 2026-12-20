import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { AppError } from '@/lib/errors';
import { useDb } from '@/hooks/use-db';

import { expoHasher } from './expo-hasher';
import { secureSessionStore } from './expo-session-store';
import { createLoginThrottle } from './throttle';
import type { User } from './types';
import * as users from './users-service';

type Status = 'loading' | 'needs-setup' | 'signed-out' | 'signed-in';

type AuthValue = {
  status: Status;
  user: User | null;
  setupAdmin(input: users.UserInput): Promise<void>;
  login(username: string, password: string): Promise<void>;
  logout(): Promise<void>;
  changePassword(oldPw: string, newPw: string): Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const db = useDb();
  const throttle = useRef(createLoginThrottle());
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [initError, setInitError] = useState<unknown>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if ((await users.countUsers(db)) === 0) {
        if (active) setStatus('needs-setup');
        return;
      }
      const id = await secureSessionStore.get();
      const found = id === null ? null : await users.getActiveUser(db, id);
      if (!found) await secureSessionStore.clear();
      if (!active) return;
      setUser(found);
      setStatus(found ? 'signed-in' : 'signed-out');
    })().catch((e) => {
      if (active) setInitError(e ?? new Error('init gagal'));
    });
    return () => {
      active = false;
    };
  }, [db]);

  const signIn = useCallback(async (u: User) => {
    await secureSessionStore.set(u.id);
    setUser(u);
    setStatus('signed-in');
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      user,
      async setupAdmin(input) {
        await signIn(await users.setupAdmin(db, expoHasher, input));
      },
      async login(username, password) {
        await signIn(await users.login(db, expoHasher, throttle.current, username, password));
      },
      async logout() {
        await secureSessionStore.clear();
        setUser(null);
        setStatus('signed-out');
      },
      async changePassword(oldPw, newPw) {
        if (!user) throw new AppError('AUTH_FAILED', 'Sesi berakhir, silakan masuk kembali.');
        await users.changePassword(db, expoHasher, user, oldPw, newPw);
      },
    }),
    [db, signIn, status, user],
  );

  // Dilempar saat render supaya ErrorBoundary root menampilkan "Coba lagi".
  if (initError) throw initError;

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipakai di dalam AuthProvider');
  return ctx;
}
