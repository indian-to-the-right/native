import type { ApiClient } from '@/api/client';
import { createInvalidResponseError } from '@/api/errors';
import type {
  Account,
  LoginInput,
  RegisterInput,
  Session,
} from '@/api/generated/types';

import type { AuthStorage, StoredSession } from './storage';

export type AuthStatus = 'loading' | 'signedIn' | 'signedOut';

export type AuthSnapshot = {
  status: AuthStatus;
  account: Account | null;
};

export type AuthApi = Pick<ApiClient, 'request'>;

type ActiveSession = {
  account: Account;
  accessToken: string;
  refreshToken: string;
};

function toActiveSession(session: Session): ActiveSession {
  return {
    account: session.account,
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
  };
}

function toStoredSession(session: Session): StoredSession {
  return {
    account: session.account,
    refreshToken: session.refresh_token,
  };
}

function requireSession(session: Session | undefined): Session {
  if (session === undefined) {
    throw createInvalidResponseError();
  }
  return session;
}

export class AuthSession {
  private current: ActiveSession | null = null;
  private snapshot: AuthSnapshot = { status: 'loading', account: null };
  private readonly listeners = new Set<() => void>();
  private refreshPromise: Promise<ActiveSession | null> | null = null;
  private restored = false;

  constructor(
    private readonly storage: AuthStorage,
    private readonly authApi: AuthApi,
  ) {}

  getSnapshot = (): AuthSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getAccessToken = (): string | null => this.current?.accessToken ?? null;

  getAccount = (): Account | null => this.current?.account ?? null;

  async restore(): Promise<void> {
    if (this.restored) {
      return;
    }
    this.restored = true;
    try {
      const stored = await this.storage.load();
      if (!stored) {
        this.update(null);
        return;
      }
      this.current = {
        account: stored.account,
        accessToken: '',
        refreshToken: stored.refreshToken,
      };
      await this.refreshAccessToken();
    } catch {
      this.update(null);
    }
  }

  async login(input: LoginInput): Promise<void> {
    const result = await this.authApi.request<Session>({
      method: 'POST',
      path: '/auth/login',
      body: input,
    });
    await this.applySession(requireSession(result));
  }

  async register(input: RegisterInput): Promise<void> {
    const result = await this.authApi.request<Session>({
      method: 'POST',
      path: '/auth/register',
      body: input,
    });
    await this.applySession(requireSession(result));
  }

  async logout(): Promise<void> {
    const refreshToken = this.current?.refreshToken;
    this.update(null);
    await this.storage.clear().catch(() => undefined);
    if (refreshToken) {
      await this.authApi
        .request({
          method: 'POST',
          path: '/auth/logout',
          body: { refresh_token: refreshToken },
        })
        .catch(() => undefined);
    }
  }

  refreshAccessToken = async (): Promise<string | null> => {
    const refreshed = await this.refresh();
    return refreshed?.accessToken ?? null;
  };

  private async applySession(session: Session): Promise<void> {
    const active = toActiveSession(session);
    await this.storage.save(toStoredSession(session));
    this.update(active);
  }

  private refresh(): Promise<ActiveSession | null> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }
    const current = this.current;
    if (!current?.refreshToken) {
      return Promise.resolve(null);
    }
    const refreshToken = current.refreshToken;
    const promise = this.performRefresh(refreshToken).finally(() => {
      if (this.refreshPromise === promise) {
        this.refreshPromise = null;
      }
    });
    this.refreshPromise = promise;
    return promise;
  }

  private async performRefresh(
    refreshToken: string,
  ): Promise<ActiveSession | null> {
    try {
      const result = await this.authApi.request<Session>({
        method: 'POST',
        path: '/auth/refresh',
        body: { refresh_token: refreshToken },
      });
      const session = requireSession(result);
      if (this.current?.refreshToken !== refreshToken) {
        return null;
      }
      const active = toActiveSession(session);
      const stored = toStoredSession(session);
      await this.storage.save(stored);
      if (this.current?.refreshToken !== refreshToken) {
        return null;
      }
      this.update(active);
      return active;
    } catch {
      if (this.current?.refreshToken === refreshToken) {
        this.update(null);
        await this.storage.clear().catch(() => undefined);
      }
      return null;
    }
  }

  private update(session: ActiveSession | null): void {
    this.current = session;
    this.snapshot = session
      ? { status: 'signedIn', account: session.account }
      : { status: 'signedOut', account: null };
    for (const listener of this.listeners) {
      listener();
    }
  }
}
