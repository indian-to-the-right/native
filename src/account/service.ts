import type { ApiClient } from '@/api/client';
import { createInvalidResponseError } from '@/api/errors';
import type { Account, EditAccountInput } from '@/api/generated/types';
import type { AuthSession } from '@/auth/session';

export type AccountApi = Pick<ApiClient, 'request'>;
export type AccountSession = Pick<
  AuthSession,
  'updateAccount' | 'clearLocalSession'
>;

function requireAccountResponse(result: Account | undefined): Account {
  if (result === undefined) {
    throw createInvalidResponseError();
  }
  return result;
}

export class AccountService {
  constructor(
    private readonly apiClient: AccountApi,
    private readonly authSession: AccountSession,
  ) {}

  async getMyAccount(): Promise<Account> {
    const result = await this.apiClient.request<Account>({
      method: 'GET',
      path: '/me',
    });
    const account = requireAccountResponse(result);
    await this.authSession.updateAccount(account);
    return account;
  }

  async updateMyAccount(input: EditAccountInput): Promise<Account> {
    const result = await this.apiClient.request<Account>({
      method: 'PATCH',
      path: '/me',
      body: input,
    });
    const account = requireAccountResponse(result);
    await this.authSession.updateAccount(account);
    return account;
  }

  async deleteMyAccount(): Promise<void> {
    await this.apiClient.request({
      method: 'DELETE',
      path: '/me',
    });
    await this.authSession.clearLocalSession();
  }
}
