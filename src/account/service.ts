import type { ApiClient } from '@/api/client';
import { createInvalidResponseError } from '@/api/errors';
import type { Account, EditAccountInput } from '@/api/generated/types';
import type { AuthSession } from '@/auth/session';

export type AccountApi = Pick<ApiClient, 'request'>;
export type AccountSession = Pick<
  AuthSession,
  'updateAccount' | 'clearLocalSession'
>;

function requireAccount(account: Account | undefined): Account {
  if (account === undefined) {
    throw createInvalidResponseError();
  }
  return account;
}

export class AccountService {
  constructor(
    private readonly client: AccountApi,
    private readonly session: AccountSession,
  ) {}

  async getMyAccount(): Promise<Account> {
    const result = await this.client.request<Account>({
      method: 'GET',
      path: '/me',
    });
    const account = requireAccount(result);
    await this.session.updateAccount(account);
    return account;
  }

  async updateMyAccount(input: EditAccountInput): Promise<Account> {
    const result = await this.client.request<Account>({
      method: 'PATCH',
      path: '/me',
      body: input,
    });
    const account = requireAccount(result);
    await this.session.updateAccount(account);
    return account;
  }

  async deleteMyAccount(): Promise<void> {
    await this.client.request({
      method: 'DELETE',
      path: '/me',
    });
    await this.session.clearLocalSession();
  }
}
