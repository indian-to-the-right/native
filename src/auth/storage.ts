import * as SecureStore from 'expo-secure-store';

import type { Account } from '@/api/generated/types';

export type StoredSession = {
  account: Account;
  refreshToken: string;
};

export type AuthStorage = {
  load(): Promise<StoredSession | null>;
  save(session: StoredSession): Promise<void>;
  clear(): Promise<void>;
};

export const AUTH_STORAGE_KEY = 'michisugara.auth.session';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

function isAccount(value: unknown): value is Account {
  if (!isRecord(value)) {
    return false;
  }
  return (
    typeof value.id === 'string' &&
    typeof value.handle === 'string' &&
    typeof value.display_name === 'string' &&
    typeof value.email === 'string'
  );
}

function isStoredSession(value: unknown): value is StoredSession {
  if (!isRecord(value)) {
    return false;
  }
  return (
    isAccount(value.account) &&
    typeof value.refreshToken === 'string' &&
    value.refreshToken.length > 0
  );
}

export function createSecureAuthStorage(): AuthStorage {
  return {
    async load() {
      const raw = await SecureStore.getItemAsync(AUTH_STORAGE_KEY);
      if (!raw) {
        return null;
      }
      try {
        const parsed: unknown = JSON.parse(raw);
        return isStoredSession(parsed) ? parsed : null;
      } catch {
        return null;
      }
    },
    async save(session) {
      await SecureStore.setItemAsync(AUTH_STORAGE_KEY, JSON.stringify(session));
    },
    async clear() {
      await SecureStore.deleteItemAsync(AUTH_STORAGE_KEY);
    },
  };
}
