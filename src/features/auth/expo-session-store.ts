import * as SecureStore from 'expo-secure-store';

import type { SessionStore } from './session-store';

const KEY = 'session_user_id';

export const secureSessionStore: SessionStore = {
  async get() {
    const raw = await SecureStore.getItemAsync(KEY);
    if (raw === null) return null;
    const id = Number(raw);
    return Number.isInteger(id) && id > 0 ? id : null;
  },
  async set(userId) {
    await SecureStore.setItemAsync(KEY, String(userId));
  },
  async clear() {
    await SecureStore.deleteItemAsync(KEY);
  },
};
