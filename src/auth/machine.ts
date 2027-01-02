import { err, ok, type Result } from 'neverthrow';
import { type ActorRefFrom, assign, fromPromise, setup } from 'xstate';

import type { ApiClient } from '@/api/client';
import type { ApiError, HttpError } from '@/api/errors';
import type { Account, Session } from '@/api/generated/types';

import type { AuthStorage } from './storage';

export type AuthApi = Pick<ApiClient, 'request' | 'requestNoContent'>;

export type SignedOutError = { reason: 'signedOut' };
export type SessionChangedError = { reason: 'sessionChanged' };
export type UnauthorizedRefreshError = {
  reason: 'unauthorized';
  cause: HttpError;
};
export type TransientRefreshError = {
  reason: 'transientError';
  cause: ApiError;
};

export type StorageSaveFailedError = {
  reason: 'storageSaveFailed';
  cause: unknown;
};
export type StorageClearFailedError = {
  reason: 'storageClearFailed';
  cause: unknown;
};
export type LogoutIncompleteError = {
  reason: 'logoutIncomplete';
  storageError: unknown;
  serverError: ApiError;
};

export type ActiveSession = {
  sessionId: number;
  account: Account;
  accessToken: string;
  refreshToken: string;
};

type RefreshOutcome = Result<
  string,
  UnauthorizedRefreshError | TransientRefreshError
>;

type RestoreOutput =
  | { kind: 'restored'; session: Session }
  | { kind: 'aborted' }
  | { kind: 'signedOut' };

type RefreshActorOutput =
  | { kind: 'refreshed'; session: Session }
  | { kind: 'aborted' }
  | { kind: 'unauthorized'; cause: HttpError }
  | { kind: 'transientError'; cause: ApiError };

type AuthMachineContext = {
  session: ActiveSession | null;
  nextSessionId: number;
  lastRefreshOutcome: RefreshOutcome | null;
};

type AuthMachineEvent =
  | { type: 'RESTORE' }
  | { type: 'AUTHENTICATE'; session: Session }
  | { type: 'ACCOUNT_UPDATED'; account: Account }
  | { type: 'REFRESH' }
  | { type: 'SIGNED_OUT' };

function toActiveSession(sessionId: number, session: Session): ActiveSession {
  return {
    sessionId,
    account: session.account,
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
  };
}

export function createAuthMachine(
  storage: AuthStorage,
  authApi: AuthApi,
  runStorageTask: <T>(task: () => Promise<T>) => Promise<T>,
) {
  return setup({
    // biome-ignore lint/nursery/noUnsafeTypeAssertion: XState v5 の setup({ types }) の公式型宣言パターン
    types: {} as {
      context: AuthMachineContext;
      events: AuthMachineEvent;
    },
    actors: {
      restoreActor: fromPromise<RestoreOutput>(async ({ signal }) => {
        let stored: Awaited<ReturnType<AuthStorage['load']>>;
        try {
          stored = await storage.load();
        } catch {
          return { kind: 'signedOut' };
        }
        if (signal.aborted) {
          return { kind: 'aborted' };
        }
        if (!stored) {
          return { kind: 'signedOut' };
        }

        const refreshResult = await authApi.request<Session>({
          method: 'POST',
          path: '/auth/refresh',
          body: { refresh_token: stored.refreshToken },
          signal,
        });
        if (signal.aborted) {
          return { kind: 'aborted' };
        }
        if (refreshResult.isErr()) {
          if (
            refreshResult.error.reason === 'http' &&
            refreshResult.error.status === 401
          ) {
            await runStorageTask(async () => {
              if (!signal.aborted) {
                await storage.clear().catch(() => undefined);
              }
            });
          }
          return { kind: 'signedOut' };
        }

        const refreshed = refreshResult.value;
        const saved = await runStorageTask(async () => {
          if (signal.aborted) {
            return false;
          }
          await storage.save({ refreshToken: refreshed.refresh_token });
          return !signal.aborted;
        }).catch(() => false);

        return saved
          ? { kind: 'restored', session: refreshed }
          : { kind: 'aborted' };
      }),

      refreshActor: fromPromise<RefreshActorOutput, { refreshToken: string }>(
        async ({ input, signal }) => {
          const refreshResult = await authApi.request<Session>({
            method: 'POST',
            path: '/auth/refresh',
            body: { refresh_token: input.refreshToken },
            signal,
          });
          if (signal.aborted) {
            return { kind: 'aborted' };
          }
          if (refreshResult.isErr()) {
            if (
              refreshResult.error.reason === 'http' &&
              refreshResult.error.status === 401
            ) {
              const unauthorizedError = refreshResult.error;
              const cleared = await runStorageTask(async () => {
                if (signal.aborted) {
                  return false;
                }
                await storage.clear().catch(() => undefined);
                return !signal.aborted;
              });
              return cleared
                ? { kind: 'unauthorized', cause: unauthorizedError }
                : { kind: 'aborted' };
            }
            return { kind: 'transientError', cause: refreshResult.error };
          }

          const refreshed = refreshResult.value;
          const saved = await runStorageTask(async () => {
            if (signal.aborted) {
              return false;
            }
            await storage.save({ refreshToken: refreshed.refresh_token });
            return !signal.aborted;
          }).catch(() => false);

          return saved
            ? { kind: 'refreshed', session: refreshed }
            : { kind: 'aborted' };
        },
      ),
    },
    actions: {
      applyAuthenticatedSession: assign(({ context, event }) => {
        if (event.type !== 'AUTHENTICATE') {
          return {};
        }
        return {
          session: toActiveSession(context.nextSessionId, event.session),
          nextSessionId: context.nextSessionId + 1,
          lastRefreshOutcome: null,
        };
      }),
    },
  }).createMachine({
    id: 'auth',
    initial: 'loading',
    context: {
      session: null,
      nextSessionId: 1,
      lastRefreshOutcome: null,
    },
    states: {
      loading: {
        on: {
          RESTORE: 'restoring',
          AUTHENTICATE: {
            target: 'signedIn',
            actions: 'applyAuthenticatedSession',
          },
          SIGNED_OUT: {
            target: 'signedOut',
            actions: assign({ session: null, lastRefreshOutcome: null }),
          },
        },
      },
      restoring: {
        on: {
          AUTHENTICATE: {
            target: 'signedIn',
            actions: 'applyAuthenticatedSession',
          },
          SIGNED_OUT: {
            target: 'signedOut',
            actions: assign({ session: null, lastRefreshOutcome: null }),
          },
        },
        invoke: {
          src: 'restoreActor',
          onDone: [
            {
              guard: ({ event }) => event.output.kind === 'restored',
              target: 'signedIn',
              actions: assign(({ context, event }) =>
                event.output.kind === 'restored'
                  ? {
                      session: toActiveSession(
                        context.nextSessionId,
                        event.output.session,
                      ),
                      nextSessionId: context.nextSessionId + 1,
                      lastRefreshOutcome: null,
                    }
                  : {},
              ),
            },
            {
              guard: ({ event }) => event.output.kind === 'signedOut',
              target: 'signedOut',
              actions: assign({ session: null, lastRefreshOutcome: null }),
            },
          ],
        },
      },
      signedOut: {
        on: {
          RESTORE: 'restoring',
          AUTHENTICATE: {
            target: 'signedIn',
            actions: 'applyAuthenticatedSession',
          },
        },
      },
      signedIn: {
        initial: 'ready',
        on: {
          AUTHENTICATE: {
            target: 'signedIn',
            reenter: true,
            actions: 'applyAuthenticatedSession',
          },
          ACCOUNT_UPDATED: {
            actions: assign(({ context, event }) => ({
              session: context.session
                ? { ...context.session, account: event.account }
                : null,
            })),
          },
          SIGNED_OUT: {
            target: 'signedOut',
            actions: assign({ session: null, lastRefreshOutcome: null }),
          },
        },
        states: {
          ready: {
            on: {
              REFRESH: {
                target: 'refreshing',
                actions: assign({ lastRefreshOutcome: null }),
              },
            },
          },
          refreshing: {
            invoke: {
              src: 'refreshActor',
              input: ({ context }) => ({
                refreshToken: context.session?.refreshToken ?? '',
              }),
              onDone: [
                {
                  guard: ({ event }) => event.output.kind === 'refreshed',
                  target: 'ready',
                  actions: assign(({ context, event }) =>
                    event.output.kind === 'refreshed' && context.session
                      ? {
                          session: toActiveSession(
                            context.session.sessionId,
                            event.output.session,
                          ),
                          lastRefreshOutcome: ok(
                            event.output.session.access_token,
                          ),
                        }
                      : {},
                  ),
                },
                {
                  guard: ({ event }) => event.output.kind === 'unauthorized',
                  target: '#auth.signedOut',
                  actions: assign(({ event }) =>
                    event.output.kind === 'unauthorized'
                      ? {
                          session: null,
                          lastRefreshOutcome: err({
                            reason: 'unauthorized' as const,
                            cause: event.output.cause,
                          }),
                        }
                      : {},
                  ),
                },
                {
                  guard: ({ event }) => event.output.kind === 'transientError',
                  target: 'ready',
                  actions: assign(({ event }) =>
                    event.output.kind === 'transientError'
                      ? {
                          lastRefreshOutcome: err({
                            reason: 'transientError' as const,
                            cause: event.output.cause,
                          }),
                        }
                      : {},
                  ),
                },
                { target: 'ready' },
              ],
            },
          },
        },
      },
    },
  });
}

export type AuthActor = ActorRefFrom<ReturnType<typeof createAuthMachine>>;
