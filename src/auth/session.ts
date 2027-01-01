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

type CurrentSession = {
  account: Account | null;
  accessToken: string;
  refreshToken: string;
};

function toCurrentSession(session: Session): CurrentSession {
  return {
    account: session.account,
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
  };
}

function toStoredSession(session: Session): StoredSession {
  return {
    refreshToken: session.refresh_token,
  };
}

function requireSessionResponse(result: Session | undefined): Session {
  if (result === undefined) {
    throw createInvalidResponseError();
  }
  return result;
}

export class AuthSession {
  private currentSession: CurrentSession | null = null;
  private snapshot: AuthSnapshot = { status: 'loading', account: null };
  private readonly listeners = new Set<() => void>();
  private inFlightRefresh: Promise<CurrentSession | null> | null = null;
  private hasRestored = false;
  private storageTaskQueue: Promise<void> = Promise.resolve();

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

  getAccessToken = (): string | null =>
    this.currentSession?.accessToken ?? null;

  getAccount = (): Account | null => this.currentSession?.account ?? null;

  async restore(): Promise<void> {
    if (this.hasRestored) {
      return;
    }
    this.hasRestored = true;
    try {
      const storedSession = await this.storage.load();
      if (!storedSession) {
        this.setCurrentSession(null);
        return;
      }
      this.currentSession = {
        account: null,
        accessToken: '',
        refreshToken: storedSession.refreshToken,
      };
      await this.refreshAccessToken();
    } catch {
      this.setCurrentSession(null);
    }
  }

  async login(input: LoginInput): Promise<void> {
    const loginResult = await this.authApi.request<Session>({
      method: 'POST',
      path: '/auth/login',
      body: input,
    });
    await this.activateSession(requireSessionResponse(loginResult));
  }

  async register(input: RegisterInput): Promise<void> {
    const registerResult = await this.authApi.request<Session>({
      method: 'POST',
      path: '/auth/register',
      body: input,
    });
    await this.activateSession(requireSessionResponse(registerResult));
  }

  async logout(): Promise<void> {
    const refreshToken = this.currentSession?.refreshToken;
    await this.runStorageTask(async () => {
      await this.storage.clear().catch(() => undefined);
      this.setCurrentSession(null);
    });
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
    const refreshedSession = await this.refresh();
    return refreshedSession?.accessToken ?? null;
  };

  private runStorageTask<T>(task: () => Promise<T>): Promise<T> {
    const taskResult = this.storageTaskQueue.then(task, task);
    this.storageTaskQueue = taskResult.then(
      () => undefined,
      () => undefined,
    );
    return taskResult;
  }

  private async activateSession(session: Session): Promise<void> {
    const nextSession = toCurrentSession(session);
    const storedSession = toStoredSession(session);
    await this.runStorageTask(async () => {
      await this.storage.save(storedSession);
      this.setCurrentSession(nextSession);
    });
  }

  private refresh(): Promise<CurrentSession | null> {
    if (this.inFlightRefresh) {
      return this.inFlightRefresh;
    }
    const refreshTokenToUse = this.currentSession?.refreshToken;
    if (!refreshTokenToUse) {
      return Promise.resolve(null);
    }
    const refreshRequest = this.performRefresh(refreshTokenToUse).finally(
      () => {
        if (this.inFlightRefresh === refreshRequest) {
          this.inFlightRefresh = null;
        }
      },
    );
    this.inFlightRefresh = refreshRequest;
    return refreshRequest;
  }

  private async performRefresh(
    expectedRefreshToken: string,
  ): Promise<CurrentSession | null> {
    try {
      const refreshResult = await this.authApi.request<Session>({
        method: 'POST',
        path: '/auth/refresh',
        body: { refresh_token: expectedRefreshToken },
      });
      const refreshedSession = requireSessionResponse(refreshResult);
      if (this.currentSession?.refreshToken !== expectedRefreshToken) {
        return null;
      }
      const nextSession = toCurrentSession(refreshedSession);
      const storedSession = toStoredSession(refreshedSession);
      const wasApplied = await this.runStorageTask(async () => {
        if (this.currentSession?.refreshToken !== expectedRefreshToken) {
          return false;
        }
        await this.storage.save(storedSession);
        if (this.currentSession?.refreshToken !== expectedRefreshToken) {
          return false;
        }
        this.setCurrentSession(nextSession);
        return true;
      });
      return wasApplied ? nextSession : null;
    } catch {
      if (this.currentSession?.refreshToken === expectedRefreshToken) {
        await this.runStorageTask(async () => {
          if (this.currentSession?.refreshToken !== expectedRefreshToken) {
            return;
          }
          await this.storage.clear().catch(() => undefined);
          if (this.currentSession?.refreshToken === expectedRefreshToken) {
            this.setCurrentSession(null);
          }
        });
      }
      return null;
    }
  }

  private setCurrentSession(session: CurrentSession | null): void {
    this.currentSession = session;
    this.snapshot = session?.account
      ? { status: 'signedIn', account: session.account }
      : { status: 'signedOut', account: null };
    for (const listener of this.listeners) {
      listener();
    }
  }
}
