import { okAsync, type ResultAsync } from 'neverthrow';

import type { ApiClient } from '@/api/client';
import type { ApiError } from '@/api/errors';
import type { Account, EditAccountInput } from '@/api/generated/types';
import type { AuthSession, StorageClearFailedError } from '@/auth/session';

export type AccountApi = Pick<ApiClient, 'request' | 'requestNoContent'>;
export type AccountSession = Pick<
  AuthSession,
  'updateAccount' | 'clearLocalSession'
>;

export type DeleteAccountOutcome =
  | { status: 'deleted' }
  | { status: 'deletedWithLocalCleanupError'; error: StorageClearFailedError };

export class AccountService {
  constructor(
    private readonly apiClient: AccountApi,
    private readonly authSession: AccountSession,
  ) {}

  getMyAccount(): ResultAsync<Account, ApiError> {
    return this.apiClient
      .request<Account>({
        method: 'GET',
        path: '/me',
      })
      .map((account) => {
        this.authSession.updateAccount(account);
        return account;
      });
  }

  updateMyAccount(input: EditAccountInput): ResultAsync<Account, ApiError> {
    return this.apiClient
      .request<Account>({
        method: 'PATCH',
        path: '/me',
        body: input,
      })
      .map((account) => {
        this.authSession.updateAccount(account);
        return account;
      });
  }

  deleteMyAccount(): ResultAsync<DeleteAccountOutcome, ApiError> {
    return this.apiClient
      .requestNoContent({
        method: 'DELETE',
        path: '/me',
      })
      .andThen(() =>
        this.authSession
          .clearLocalSession()
          .map((): DeleteAccountOutcome => ({ status: 'deleted' }))
          .orElse((error) =>
            okAsync<DeleteAccountOutcome, ApiError>({
              status: 'deletedWithLocalCleanupError',
              error,
            }),
          ),
      );
  }
}
