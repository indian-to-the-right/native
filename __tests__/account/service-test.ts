import { ApiClient, type FetchInit } from '@/api/client';
import { ApiError } from '@/api/errors';
import type { Account, Session } from '@/api/generated/types';
import { AuthorizedApiClient } from '@/auth/authorized-client';
import { AuthSession } from '@/auth/session';
import type { AuthStorage, StoredSession } from '@/auth/storage';
import { AccountService } from '@/account/service';

const serverUrl = 'http://127.0.0.1:8000';
const account: Account = {
  id: '8eec3cb7-e67d-440d-a911-000000000001',
  handle: 'umi_rider',
  display_name: 'うみ',
  email: 'umi@example.com',
};

class InMemoryAuthStorage implements AuthStorage {
  session: StoredSession | null;

  constructor(initial: StoredSession | null = null) {
    this.session = initial;
  }

  async load(): Promise<StoredSession | null> {
    return this.session;
  }

  async save(session: StoredSession): Promise<void> {
    this.session = session;
  }

  async clear(): Promise<void> {
    this.session = null;
  }
}

function createJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function createSessionResponseBody(overrides: Partial<Session> = {}): Session {
  return {
    account,
    access_token: 'access-1',
    token_type: 'Bearer',
    expires_in: 3600,
    refresh_token: 'refresh-1',
    ...overrides,
  };
}

async function createSignedInAccountService(
  fetchMock: jest.Mock<Promise<Response>, [string, FetchInit]>,
) {
  const storage = new InMemoryAuthStorage();
  const authApi = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, authApi);
  await session.login({
    email: 'umi@example.com',
    password: 'example-only-password', // gitleaks:allow
  });
  const mainClient = new ApiClient({
    serverUrl,
    fetchImpl: fetchMock,
    getAccessToken: () => session.getAccessToken(),
  });
  const authorizedClient = new AuthorizedApiClient(mainClient, () =>
    session.refreshAccessToken(),
  );
  const accountService = new AccountService(authorizedClient, session);
  return { storage, session, accountService };
}

test('本人情報を取得して表示名を変更する', async () => {
  const updatedAccount = { ...account, display_name: 'うみライダー' };
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockImplementation(async (url, init) => {
      if (url.endsWith('/v1/auth/login')) {
        return createJsonResponse(200, createSessionResponseBody());
      }
      if (url.endsWith('/v1/me') && init.method === 'GET') {
        return createJsonResponse(200, account);
      }
      if (url.endsWith('/v1/me') && init.method === 'PATCH') {
        return createJsonResponse(200, updatedAccount);
      }
      throw new Error(`unexpected request: ${init.method} ${url}`);
    });
  const { storage, session, accountService } =
    await createSignedInAccountService(fetchMock);

  const loaded = await accountService.getMyAccount();

  expect(loaded).toEqual(account);
  const getCall = fetchMock.mock.calls.find(
    (call) => call[0].endsWith('/v1/me') && call[1].method === 'GET',
  );
  expect(getCall?.[1].headers.Authorization).toBe('Bearer access-1');

  const changed = await accountService.updateMyAccount({
    display_name: 'うみライダー',
  });

  expect(changed).toEqual(updatedAccount);
  const patchCall = fetchMock.mock.calls.find(
    (call) => call[0].endsWith('/v1/me') && call[1].method === 'PATCH',
  );
  expect(patchCall?.[1].headers.Authorization).toBe('Bearer access-1');
  expect(JSON.parse(String(patchCall?.[1].body))).toEqual({
    display_name: 'うみライダー',
  });
  expect(storage.session).toEqual({
    account: updatedAccount,
    refreshToken: 'refresh-1',
  });
  expect(session.getSnapshot()).toEqual({
    status: 'signedIn',
    account: updatedAccount,
  });
});

test('退会に成功したら端末の認証情報を消して未ログインに戻す', async () => {
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockImplementation(async (url, init) => {
      if (url.endsWith('/v1/auth/login')) {
        return createJsonResponse(200, createSessionResponseBody());
      }
      if (url.endsWith('/v1/me') && init.method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      throw new Error(`unexpected request: ${init.method} ${url}`);
    });
  const { storage, session, accountService } =
    await createSignedInAccountService(fetchMock);

  await accountService.deleteMyAccount();

  const deleteCall = fetchMock.mock.calls.find(
    (call) => call[0].endsWith('/v1/me') && call[1].method === 'DELETE',
  );
  expect(deleteCall?.[1].headers.Authorization).toBe('Bearer access-1');
  expect(
    fetchMock.mock.calls.some((call) => call[0].endsWith('/v1/auth/logout')),
  ).toBe(false);
  expect(storage.session).toBeNull();
  expect(session.getSnapshot()).toEqual({ status: 'signedOut', account: null });
  expect(session.getAccessToken()).toBeNull();
});

test('退会に失敗したら認証情報とログイン状態を残す', async () => {
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockImplementation(async (url, init) => {
      if (url.endsWith('/v1/auth/login')) {
        return createJsonResponse(200, createSessionResponseBody());
      }
      if (url.endsWith('/v1/me') && init.method === 'DELETE') {
        return createJsonResponse(500, {
          code: 'internal_error',
          message: 'サーバーでエラーが発生しました。',
        });
      }
      throw new Error(`unexpected request: ${init.method} ${url}`);
    });
  const { storage, session, accountService } =
    await createSignedInAccountService(fetchMock);

  await expect(accountService.deleteMyAccount()).rejects.toBeInstanceOf(
    ApiError,
  );

  expect(storage.session).toEqual({
    account,
    refreshToken: 'refresh-1',
  });
  expect(session.getSnapshot()).toEqual({
    status: 'signedIn',
    account,
  });
  expect(session.getAccessToken()).toBe('access-1');
});
