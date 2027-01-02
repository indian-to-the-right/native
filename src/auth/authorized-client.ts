import { errAsync, type Result, ResultAsync } from 'neverthrow';

import {
  ApiClient,
  type ApiClientOptions,
  type ApiRequestInterceptor,
  type ApiRequestOptions,
  requiresAuth,
} from '@/api/client';
import type { ApiError } from '@/api/errors';

import type {
  RefreshAccessTokenOptions,
  SessionChangedError,
  SignedOutError,
  TransientRefreshError,
  UnauthorizedRefreshError,
} from './session';

export type AuthSessionTokenProvider = {
  getAccessToken(): string | null;
  getSessionId(): number | null;
  refreshAccessToken(
    options?: RefreshAccessTokenOptions,
  ): Promise<
    Result<
      string,
      | SignedOutError
      | SessionChangedError
      | UnauthorizedRefreshError
      | TransientRefreshError
    >
  >;
};

export function createAuthRetryInterceptor(
  session: AuthSessionTokenProvider,
): ApiRequestInterceptor {
  return <T>(
    options: ApiRequestOptions,
    next: (
      nextOptions: ApiRequestOptions,
    ) => ResultAsync<T | undefined, ApiError>,
  ): ResultAsync<T | undefined, ApiError> => {
    if (!requiresAuth(options.path)) {
      return next(options);
    }

    const initialSessionId = session.getSessionId();
    const initialAccessToken = session.getAccessToken();
    const initialHeaders = initialAccessToken
      ? { ...options.headers, Authorization: `Bearer ${initialAccessToken}` }
      : options.headers;

    return next({ ...options, headers: initialHeaders }).orElse((error) => {
      if (
        error.reason !== 'http' ||
        error.status !== 401 ||
        initialSessionId === null
      ) {
        return errAsync(error);
      }
      return ResultAsync.fromSafePromise(
        session.refreshAccessToken({
          expectedSessionId: initialSessionId,
          failedAccessToken: initialAccessToken ?? undefined,
        }),
      ).andThen((refreshResult) => {
        if (
          refreshResult.isErr() ||
          session.getSessionId() !== initialSessionId
        ) {
          return errAsync(error);
        }
        return next({
          ...options,
          headers: {
            ...options.headers,
            Authorization: `Bearer ${refreshResult.value}`,
          },
        });
      });
    });
  };
}

export function createAuthorizedApiClient(
  session: AuthSessionTokenProvider,
  options: ApiClientOptions = {},
): ApiClient {
  return new ApiClient({
    ...options,
    interceptors: [
      createAuthRetryInterceptor(session),
      ...(options.interceptors ?? []),
    ],
  });
}
