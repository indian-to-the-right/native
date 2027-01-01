import { ApiClient, type FetchInit } from '@/api/client';
import { ApiError } from '@/api/errors';
import type { Session } from '@/api/generated/types';
import { AuthorizedApiClient } from '@/auth/authorized-client';
import { AuthSession } from '@/auth/session';
import type { AuthStorage, StoredSession } from '@/auth/storage';

const serverUrl = 'http://127.0.0.1:8000';
const account = {
  id: '8eec3cb7-e67d-440d-a911-000000000001',
  handle: 'umi_rider',
  display_name: 'うみ',
  email: 'umi@example.com',
};

class MemoryAuthStorage implements AuthStorage {
  session: StoredSession | null;
  saves = 0;
  clears = 0;

  constructor(initial: StoredSession | null = null) {
    this.session = initial;
  }

  async load(): Promise<StoredSession | null> {
    return this.session;
  }

  async save(session: StoredSession): Promise<void> {
    this.session = session;
    this.saves += 1;
  }

  async clear(): Promise<void> {
    this.session = null;
    this.clears += 1;
  }
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function sessionBody(overrides: Partial<Session> = {}): Session {
  return {
    account,
    access_token: 'access-1',
    token_type: 'Bearer',
    expires_in: 3600,
    refresh_token: 'refresh-1',
    ...overrides,
  };
}

test('登録するとリフレッシュトークンだけを保存してログイン状態になる', async () => {
  const storage = new MemoryAuthStorage();
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockResolvedValueOnce(jsonResponse(201, sessionBody()));
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);

  await session.register({
    email: 'umi@example.com',
    password: 'example-only-password', // gitleaks:allow
    handle: 'umi_rider',
    display_name: 'うみ',
  });

  expect(fetchMock.mock.calls[0][0]).toBe(
    'http://127.0.0.1:8000/v1/auth/register',
  );
  expect(fetchMock.mock.calls[0][1].method).toBe('POST');
  expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
  expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({
    email: 'umi@example.com',
    password: 'example-only-password', // gitleaks:allow
    handle: 'umi_rider',
    display_name: 'うみ',
  });
  expect(storage.session).toEqual({
    account,
    refreshToken: 'refresh-1',
  });
  expect(storage.saves).toBe(1);
  expect(session.getSnapshot()).toEqual({ status: 'signedIn', account });
  expect(session.getAccessToken()).toBe('access-1');
});

test('ログインに失敗したら状態を変えずエラーを返す', async () => {
  const storage = new MemoryAuthStorage();
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockResolvedValueOnce(
      jsonResponse(401, {
        code: 'unauthorized',
        message: '認証情報を確認してください。',
      }),
    );
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);
  await session.restore();

  await expect(
    session.login({
      email: 'umi@example.com',
      password: 'wrong-password', // gitleaks:allow
    }),
  ).rejects.toBeInstanceOf(ApiError);
  expect(storage.session).toBeNull();
  expect(storage.saves).toBe(0);
  expect(session.getSnapshot()).toEqual({ status: 'signedOut', account: null });
});

test('再起動時はリフレッシュトークンでセッションを復元する', async () => {
  const storage = new MemoryAuthStorage({
    account,
    refreshToken: 'refresh-old',
  });
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockResolvedValueOnce(
      jsonResponse(
        200,
        sessionBody({
          access_token: 'access-new',
          refresh_token: 'refresh-new',
        }),
      ),
    );
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);

  await session.restore();

  expect(fetchMock.mock.calls[0][0]).toBe(
    'http://127.0.0.1:8000/v1/auth/refresh',
  );
  expect(JSON.parse(String(fetchMock.mock.calls[0][1].body))).toEqual({
    refresh_token: 'refresh-old',
  });
  expect(storage.session).toEqual({
    account,
    refreshToken: 'refresh-new',
  });
  expect(session.getSnapshot()).toEqual({ status: 'signedIn', account });
  expect(session.getAccessToken()).toBe('access-new');
});

test('起動時に更新に失敗したらセッションを消して再ログインを案内できる状態にする', async () => {
  const storage = new MemoryAuthStorage({
    account,
    refreshToken: 'refresh-old',
  });
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockResolvedValueOnce(
      jsonResponse(401, {
        code: 'unauthorized',
        message: '認証情報を確認してください。',
      }),
    );
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);

  await session.restore();

  expect(fetchMock.mock.calls).toHaveLength(1);
  expect(storage.session).toBeNull();
  expect(storage.clears).toBe(1);
  expect(session.getSnapshot()).toEqual({ status: 'signedOut', account: null });
  expect(session.getAccessToken()).toBeNull();
});

test('同時に認証切れになったリクエストは更新を 1 回にまとめる', async () => {
  const storage = new MemoryAuthStorage();
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockImplementation(async (url, init) => {
      if (url.endsWith('/v1/auth/login')) {
        return jsonResponse(
          200,
          sessionBody({
            access_token: 'access-old',
            refresh_token: 'refresh-old',
          }),
        );
      }
      if (url.endsWith('/v1/auth/refresh')) {
        return jsonResponse(
          200,
          sessionBody({
            access_token: 'access-new',
            refresh_token: 'refresh-new',
          }),
        );
      }
      if (init.headers.Authorization === 'Bearer access-old') {
        return jsonResponse(401, {
          code: 'unauthorized',
          message: '認証情報を確認してください。',
        });
      }
      return jsonResponse(200, { ok: true });
    });
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);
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

  const results = await Promise.all([
    authorizedClient.request<{ ok: boolean }>({ method: 'GET', path: '/me' }),
    authorizedClient.request<{ ok: boolean }>({
      method: 'GET',
      path: '/friend-requests',
    }),
  ]);

  expect(results).toEqual([{ ok: true }, { ok: true }]);
  const refreshCalls = fetchMock.mock.calls.filter((call) =>
    call[0].endsWith('/v1/auth/refresh'),
  );
  expect(refreshCalls).toHaveLength(1);
  expect(storage.session).toEqual({
    account,
    refreshToken: 'refresh-new',
  });
  expect(session.getAccessToken()).toBe('access-new');
});

test('保護 API の更新に失敗したらセッションを消して再送を止める', async () => {
  const storage = new MemoryAuthStorage();
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockImplementation(async (url) => {
      if (url.endsWith('/v1/auth/login')) {
        return jsonResponse(
          200,
          sessionBody({
            access_token: 'access-old',
            refresh_token: 'refresh-old',
          }),
        );
      }
      if (url.endsWith('/v1/auth/refresh')) {
        return jsonResponse(401, {
          code: 'unauthorized',
          message: '認証情報を確認してください。',
        });
      }
      return jsonResponse(401, {
        code: 'unauthorized',
        message: '認証情報を確認してください。',
      });
    });
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);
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

  await expect(
    authorizedClient.request({ method: 'GET', path: '/me' }),
  ).rejects.toMatchObject({ status: 401 });
  expect(storage.session).toBeNull();
  expect(storage.clears).toBe(1);
  expect(session.getSnapshot()).toEqual({ status: 'signedOut', account: null });
  expect(session.getAccessToken()).toBeNull();

  await authorizedClient
    .request({ method: 'GET', path: '/me' })
    .catch(() => undefined);
  const refreshCalls = fetchMock.mock.calls.filter((call) =>
    call[0].endsWith('/v1/auth/refresh'),
  );
  expect(refreshCalls).toHaveLength(1);
  const meCalls = fetchMock.mock.calls.filter((call) =>
    call[0].endsWith('/v1/me'),
  );
  expect(meCalls[1][1].headers.Authorization).toBeUndefined();
});

test('ログアウトで認証情報を消し、別アカウントへ切り替えられる', async () => {
  const storage = new MemoryAuthStorage();
  const accountB = {
    id: '8eec3cb7-e67d-440d-a911-000000000002',
    handle: 'sora',
    display_name: 'そら',
    email: 'sora@example.com',
  };
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockImplementation(async (url) => {
      if (url.endsWith('/v1/auth/login')) {
        const body = JSON.parse(String(fetchMock.mock.calls.at(-1)?.[1].body));
        if (body.email === 'sora@example.com') {
          return jsonResponse(
            200,
            sessionBody({
              account: accountB,
              access_token: 'access-b',
              refresh_token: 'refresh-b',
            }),
          );
        }
        return jsonResponse(
          200,
          sessionBody({
            access_token: 'access-a',
            refresh_token: 'refresh-a',
          }),
        );
      }
      if (url.endsWith('/v1/auth/logout')) {
        return new Response(null, { status: 204 });
      }
      return jsonResponse(401, {
        code: 'unauthorized',
        message: '認証情報を確認してください。',
      });
    });
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);
  await session.login({
    email: 'umi@example.com',
    password: 'example-only-password', // gitleaks:allow
  });

  await session.logout();

  expect(storage.session).toBeNull();
  expect(storage.clears).toBe(1);
  expect(session.getSnapshot()).toEqual({ status: 'signedOut', account: null });
  expect(session.getAccessToken()).toBeNull();
  const logoutCall = fetchMock.mock.calls.find((call) =>
    call[0].endsWith('/v1/auth/logout'),
  );
  expect(logoutCall?.[1].headers.Authorization).toBeUndefined();
  expect(JSON.parse(String(logoutCall?.[1].body))).toEqual({
    refresh_token: 'refresh-a',
  });

  await session.login({
    email: 'sora@example.com',
    password: 'example-only-password', // gitleaks:allow
  });

  expect(storage.session?.account).toEqual(accountB);
  expect(storage.session?.refreshToken).toBe('refresh-b');
  expect(session.getSnapshot()).toEqual({
    status: 'signedIn',
    account: accountB,
  });
});
