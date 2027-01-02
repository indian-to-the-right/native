import { err, ok, type Result, ResultAsync } from 'neverthrow';
import { createActor, waitFor } from 'xstate';

import type { ApiError } from '@/api/errors';
import type {
  Account,
  LoginInput,
  RegisterInput,
  Session,
} from '@/api/generated/types';

import {
  type AuthActor,
  type AuthApi,
  createAuthMachine,
  type LogoutIncompleteError,
  type SessionChangedError,
  type SignedOutError,
  type StorageClearFailedError,
  type StorageSaveFailedError,
  type TransientRefreshError,
  type UnauthorizedRefreshError,
} from './machine';
import type { AuthStorage } from './storage';

export type {
  AuthActor,
  AuthApi,
  LogoutIncompleteError,
  SessionChangedError,
  SignedOutError,
  StorageClearFailedError,
  StorageSaveFailedError,
  TransientRefreshError,
  UnauthorizedRefreshError,
};

export type AuthStatus = 'loading' | 'signedIn' | 'signedOut';

export type AuthSnapshot = {
  status: AuthStatus;
  account: Account | null;
};

export type RefreshAccessTokenOptions = {
  expectedSessionId?: number;
  failedAccessToken?: string;
};

export function selectAuthSnapshot(
  state: ReturnType<AuthActor['getSnapshot']>,
): AuthSnapshot {
  if (state.matches('signedIn') && state.context.session) {
    return { status: 'signedIn', account: state.context.session.account };
  }
  if (state.matches('loading') || state.matches('restoring')) {
    return { status: 'loading', account: null };
  }
  return { status: 'signedOut', account: null };
}

export class AuthSession {
  readonly actor: AuthActor;
  private storageTaskQueue: Promise<void> = Promise.resolve();

  constructor(
    private readonly storage: AuthStorage,
    private readonly authApi: AuthApi,
  ) {
    const machine = createAuthMachine(storage, authApi, (task) =>
      this.runStorageTask(task),
    );
    this.actor = createActor(machine).start();
  }

  getSnapshot = (): AuthSnapshot =>
    selectAuthSnapshot(this.actor.getSnapshot());

  getAccessToken = (): string | null =>
    this.actor.getSnapshot().context.session?.accessToken ?? null;

  getSessionId = (): number | null =>
    this.actor.getSnapshot().context.session?.sessionId ?? null;

  getAccount = (): Account | null =>
    this.actor.getSnapshot().context.session?.account ?? null;

  async restore(): Promise<void> {
    const current = this.actor.getSnapshot();
    if (current.matches('signedIn')) {
      return;
    }
    if (!current.matches('restoring')) {
      this.actor.send({ type: 'RESTORE' });
    }
    await waitFor(this.actor, (state) => !state.matches('restoring'));
  }

  login(
    input: LoginInput,
  ): ResultAsync<void, ApiError | StorageSaveFailedError> {
    return this.authApi
      .request<Session>({
        method: 'POST',
        path: '/auth/login',
        body: input,
      })
      .andThen((session) => this.activateSession(session));
  }

  register(
    input: RegisterInput,
  ): ResultAsync<void, ApiError | StorageSaveFailedError> {
    return this.authApi
      .request<Session>({
        method: 'POST',
        path: '/auth/register',
        body: input,
      })
      .andThen((session) => this.activateSession(session));
  }

  async logout(): Promise<
    Result<void, StorageClearFailedError | LogoutIncompleteError>
  > {
    const sessionBeforeLogout = this.actor.getSnapshot().context.session;
    const refreshToken = sessionBeforeLogout?.refreshToken;

    const clearResult = await ResultAsync.fromPromise(
      this.runStorageTask(async () => {
        await this.storage.clear();
        this.actor.send({ type: 'SIGNED_OUT' });
      }),
      (cause) => cause,
    );

    if (clearResult.isOk()) {
      if (refreshToken) {
        await this.authApi.requestNoContent({
          method: 'POST',
          path: '/auth/logout',
          body: { refresh_token: refreshToken },
        });
      }
      return ok(undefined);
    }

    if (refreshToken) {
      const revokeResult = await this.authApi.requestNoContent({
        method: 'POST',
        path: '/auth/logout',
        body: { refresh_token: refreshToken },
      });
      if (revokeResult.isErr()) {
        return err({
          reason: 'logoutIncomplete',
          storageError: clearResult.error,
          serverError: revokeResult.error,
        });
      }
    }

    if (
      sessionBeforeLogout &&
      this.getSessionId() === sessionBeforeLogout.sessionId
    ) {
      this.actor.send({ type: 'SIGNED_OUT' });
    }
    return err({
      reason: 'storageClearFailed',
      cause: clearResult.error,
    });
  }

  updateAccount(account: Account): void {
    const currentAccount = this.getAccount();
    if (!currentAccount || currentAccount.id !== account.id) {
      return;
    }
    this.actor.send({ type: 'ACCOUNT_UPDATED', account });
  }

  clearLocalSession(): ResultAsync<void, StorageClearFailedError> {
    return ResultAsync.fromPromise(
      this.runStorageTask(async () => {
        try {
          await this.storage.clear();
        } finally {
          this.actor.send({ type: 'SIGNED_OUT' });
        }
      }),
      (cause): StorageClearFailedError => ({
        reason: 'storageClearFailed',
        cause,
      }),
    );
  }

  refreshAccessToken = async (
    options?: RefreshAccessTokenOptions,
  ): Promise<
    Result<
      string,
      | SignedOutError
      | SessionChangedError
      | UnauthorizedRefreshError
      | TransientRefreshError
    >
  > => {
    const initialSnapshot = this.actor.getSnapshot();
    const session = initialSnapshot.context.session;
    if (!session) {
      return err({ reason: 'signedOut' });
    }
    if (
      options?.expectedSessionId !== undefined &&
      session.sessionId !== options.expectedSessionId
    ) {
      return err({ reason: 'sessionChanged' });
    }
    if (
      options?.failedAccessToken &&
      session.accessToken !== options.failedAccessToken
    ) {
      return ok(session.accessToken);
    }

    const targetSessionId = session.sessionId;
    if (!initialSnapshot.matches({ signedIn: 'refreshing' })) {
      this.actor.send({ type: 'REFRESH' });
    }

    const settled = await waitFor(
      this.actor,
      (state) => !state.matches({ signedIn: 'refreshing' }),
    );
    const outcome = settled.context.lastRefreshOutcome;

    if (outcome?.isOk()) {
      if (settled.context.session?.sessionId !== targetSessionId) {
        return err({ reason: 'sessionChanged' });
      }
      return outcome;
    }

    if (outcome?.isErr()) {
      return outcome;
    }

    return err({ reason: 'sessionChanged' });
  };

  private runStorageTask<T>(task: () => Promise<T>): Promise<T> {
    const taskResult = this.storageTaskQueue.then(task, task);
    this.storageTaskQueue = taskResult.then(
      () => undefined,
      () => undefined,
    );
    return taskResult;
  }

  private activateSession(
    session: Session,
  ): ResultAsync<void, StorageSaveFailedError> {
    return ResultAsync.fromPromise(
      this.runStorageTask(async () => {
        await this.storage.save({ refreshToken: session.refresh_token });
        this.actor.send({ type: 'AUTHENTICATE', session });
      }),
      (cause): StorageSaveFailedError => ({
        reason: 'storageSaveFailed',
        cause,
      }),
    );
  }
}
