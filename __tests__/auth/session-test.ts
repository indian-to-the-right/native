import { ApiClient, type FetchInit } from '@/api/client';
import type { Session } from '@/api/generated/types';
import { createAuthorizedApiClient } from '@/auth/authorized-client';
import { AuthSession } from '@/auth/session';
import type { AuthStorage, StoredSession } from '@/auth/storage';

const serverUrl = 'http://127.0.0.1:8000';
const account = {
  id: '8eec3cb7-e67d-440d-a911-000000000001',
  handle: 'umi_rider',
  display_name: 'うみ',
  email: 'umi@example.com',
};
const accountB = {
  id: '8eec3cb7-e67d-440d-a911-000000000002',
  handle: 'sora',
  display_name: 'そら',
  email: 'sora@example.com',
};

class MemoryAuthStorage implements AuthStorage {
  session: StoredSession | null;
  saves = 0;
  clears = 0;
  clearError: Error | null = null;
  pendingLoad: Promise<StoredSession | null> | null = null;

  constructor(initial: StoredSession | null = null) {
    this.session = initial;
  }

  async load(): Promise<StoredSession | null> {
    if (this.pendingLoad !== null) {
      return this.pendingLoad;
    }
    return this.session;
  }

  async save(session: StoredSession): Promise<void> {
    this.session = session;
    this.saves += 1;
  }

  async clear(): Promise<void> {
    this.clears += 1;
    if (this.clearError) {
      throw this.clearError;
    }
    this.session = null;
  }
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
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

  const result = await session.register({
    email: 'umi@example.com',
    password: 'example-only-password', // gitleaks:allow
    handle: 'umi_rider',
    display_name: 'うみ',
  });

  expect(result.isOk()).toBe(true);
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
    refreshToken: 'refresh-1',
  });
  expect(storage.saves).toBe(1);
  expect(session.getSnapshot()).toEqual({ status: 'signedIn', account });
  expect(session.getAccessToken()).toBe('access-1');
});

test('ログインに失敗したら状態を変えず Err(ApiError) を返す', async () => {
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

  const result = await session.login({
    email: 'umi@example.com',
    password: 'wrong-password', // gitleaks:allow
  });
  expect(result.isErr()).toBe(true);
  if (result.isErr()) {
    expect(result.error).toMatchObject({ reason: 'http', status: 401 });
  }
  expect(storage.session).toBeNull();
  expect(storage.saves).toBe(0);
  expect(session.getSnapshot()).toEqual({ status: 'signedOut', account: null });
});

test('再起動時はリフレッシュトークンでセッションを復元する', async () => {
  const storage = new MemoryAuthStorage({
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
    refreshToken: 'refresh-new',
  });
  expect(session.getSnapshot()).toEqual({ status: 'signedIn', account });
  expect(session.getAccessToken()).toBe('access-new');
});

test('起動時に 401 で更新に失敗したらセッションを消して再ログインを案内できる状態にする', async () => {
  const storage = new MemoryAuthStorage({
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

test('オフライン時のセッション復元では保存済みリフレッシュトークンを消さず、復帰後に復元できる', async () => {
  const storage = new MemoryAuthStorage({
    refreshToken: 'refresh-old',
  });
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockRejectedValueOnce(new TypeError('Network request failed'))
    .mockResolvedValueOnce(
      jsonResponse(
        200,
        sessionBody({
          access_token: 'access-online',
          refresh_token: 'refresh-online',
        }),
      ),
    );
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);

  await session.restore();

  expect(storage.session).toEqual({ refreshToken: 'refresh-old' });
  expect(storage.clears).toBe(0);
  expect(session.getSnapshot()).toEqual({ status: 'signedOut', account: null });
  expect(session.getAccessToken()).toBeNull();

  await session.restore();
  expect(storage.session).toEqual({ refreshToken: 'refresh-online' });
  expect(session.getSnapshot()).toEqual({ status: 'signedIn', account });
  expect(session.getAccessToken()).toBe('access-online');
});

test.each([429, 500])(
  'トークン更新が %i で失敗してもセッションと保存済みトークンを保持する',
  async (status) => {
    const storage = new MemoryAuthStorage();
    const fetchMock = jest
      .fn<Promise<Response>, [string, FetchInit]>()
      .mockResolvedValueOnce(
        jsonResponse(
          200,
          sessionBody({
            access_token: 'access-1',
            refresh_token: 'refresh-1',
          }),
        ),
      )
      .mockResolvedValueOnce(
        jsonResponse(status, {
          code: status === 429 ? 'rate_limited' : 'internal_error',
          message: '一時的なエラーです。',
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse(
          200,
          sessionBody({
            access_token: 'access-2',
            refresh_token: 'refresh-2',
          }),
        ),
      );
    const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
    const session = new AuthSession(storage, api);

    await session.login({
      email: 'umi@example.com',
      password: 'example-only-password', // gitleaks:allow
    });

    const firstRefresh = await session.refreshAccessToken();
    expect(firstRefresh.isErr()).toBe(true);
    if (firstRefresh.isErr()) {
      expect(firstRefresh.error.reason).toBe('transientError');
    }
    expect(storage.session).toEqual({ refreshToken: 'refresh-1' });
    expect(storage.clears).toBe(0);
    expect(session.getSnapshot()).toEqual({ status: 'signedIn', account });
    expect(session.getAccessToken()).toBe('access-1');

    const secondRefresh = await session.refreshAccessToken();
    expect(secondRefresh.isOk()).toBe(true);
    if (secondRefresh.isOk()) {
      expect(secondRefresh.value).toBe('access-2');
    }
    expect(storage.session).toEqual({ refreshToken: 'refresh-2' });
    expect(session.getAccessToken()).toBe('access-2');
  },
);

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

  const authorizedClient = createAuthorizedApiClient(session, {
    serverUrl,
    fetchImpl: fetchMock,
  });

  const [meResult, friendRequestsResult] = await Promise.all([
    authorizedClient.request<{ ok: boolean }>({ method: 'GET', path: '/me' }),
    authorizedClient.request<{ ok: boolean }>({
      method: 'GET',
      path: '/friend-requests',
    }),
  ]);

  expect(meResult.isOk() && meResult.value).toEqual({ ok: true });
  expect(friendRequestsResult.isOk() && friendRequestsResult.value).toEqual({
    ok: true,
  });
  const refreshCalls = fetchMock.mock.calls.filter((call) =>
    call[0].endsWith('/v1/auth/refresh'),
  );
  expect(refreshCalls).toHaveLength(1);
  expect(storage.session).toEqual({
    refreshToken: 'refresh-new',
  });
  expect(session.getAccessToken()).toBe('access-new');
});

test('トークン更新完了後に遅れて古いアクセストークンの 401 が到着しても再更新せず新しいトークンで再試行する', async () => {
  const storage = new MemoryAuthStorage();
  const delayedResponse = deferred<Response>();
  let slowRequestSent = false;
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
      if (
        url.endsWith('/v1/friend-requests') &&
        init.headers.Authorization === 'Bearer access-old'
      ) {
        slowRequestSent = true;
        return delayedResponse.promise;
      }
      if (init.headers.Authorization === 'Bearer access-old') {
        return jsonResponse(401, {
          code: 'unauthorized',
          message: '認証情報を確認してください。',
        });
      }
      return jsonResponse(200, { path: url });
    });
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);
  await session.login({
    email: 'umi@example.com',
    password: 'example-only-password', // gitleaks:allow
  });

  const authorizedClient = createAuthorizedApiClient(session, {
    serverUrl,
    fetchImpl: fetchMock,
  });

  const slowRequest = authorizedClient.request<{ path: string }>({
    method: 'GET',
    path: '/friend-requests',
  });
  expect(slowRequestSent).toBe(true);

  const fastResult = await authorizedClient.request<{ path: string }>({
    method: 'GET',
    path: '/me',
  });
  expect(fastResult.isOk() && fastResult.value).toEqual({
    path: 'http://127.0.0.1:8000/v1/me',
  });
  expect(session.getAccessToken()).toBe('access-new');

  delayedResponse.resolve(
    jsonResponse(401, {
      code: 'unauthorized',
      message: '認証情報を確認してください。',
    }),
  );

  const slowResult = await slowRequest;
  expect(slowResult.isOk() && slowResult.value).toEqual({
    path: 'http://127.0.0.1:8000/v1/friend-requests',
  });
  const refreshCalls = fetchMock.mock.calls.filter((call) =>
    call[0].endsWith('/v1/auth/refresh'),
  );
  expect(refreshCalls).toHaveLength(1);
});

test('リクエスト中に別アカウントへ切り替わった場合は新しいアカウントで再試行しない', async () => {
  const storage = new MemoryAuthStorage();
  const postResponse = deferred<Response>();
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockImplementation(async (url, init) => {
      if (url.endsWith('/v1/auth/login')) {
        const body = JSON.parse(String(init.body));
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
      if (url.endsWith('/v1/posts') && init.method === 'POST') {
        if (init.headers.Authorization === 'Bearer access-a') {
          return postResponse.promise;
        }
        return jsonResponse(201, { id: 'should-not-happen' });
      }
      return jsonResponse(200, { ok: true });
    });
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);
  await session.login({
    email: 'umi@example.com',
    password: 'example-only-password', // gitleaks:allow
  });

  const authorizedClient = createAuthorizedApiClient(session, {
    serverUrl,
    fetchImpl: fetchMock,
  });

  const pendingPost = authorizedClient.request({
    method: 'POST',
    path: '/posts',
    body: { text: 'account A post' },
  });

  await session.logout();
  await session.login({
    email: 'sora@example.com',
    password: 'example-only-password', // gitleaks:allow
  });

  postResponse.resolve(
    jsonResponse(401, {
      code: 'unauthorized',
      message: '認証情報を確認してください。',
    }),
  );

  const postResult = await pendingPost;
  expect(postResult.isErr()).toBe(true);
  if (postResult.isErr()) {
    expect(postResult.error).toMatchObject({ reason: 'http', status: 401 });
  }
  const postCalls = fetchMock.mock.calls.filter((call) =>
    call[0].endsWith('/v1/posts'),
  );
  expect(postCalls).toHaveLength(1);
  expect(postCalls[0][1].headers.Authorization).toBe('Bearer access-a');
  const refreshCalls = fetchMock.mock.calls.filter((call) =>
    call[0].endsWith('/v1/auth/refresh'),
  );
  expect(refreshCalls).toHaveLength(0);
  expect(session.getSnapshot()).toEqual({
    status: 'signedIn',
    account: accountB,
  });
});

test('トークン更新中にログアウトしても更新結果で再ログイン状態に戻らない', async () => {
  const storage = new MemoryAuthStorage();
  const refreshResponse = deferred<Response>();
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
        return refreshResponse.promise;
      }
      if (url.endsWith('/v1/auth/logout')) {
        return new Response(null, { status: 204 });
      }
      return jsonResponse(200, { ok: true });
    });
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);
  await session.login({
    email: 'umi@example.com',
    password: 'example-only-password', // gitleaks:allow
  });

  const pendingRefresh = session.refreshAccessToken();
  await session.logout();

  refreshResponse.resolve(
    jsonResponse(
      200,
      sessionBody({
        access_token: 'access-new',
        refresh_token: 'refresh-new',
      }),
    ),
  );

  const refreshResult = await pendingRefresh;
  expect(refreshResult.isErr()).toBe(true);
  if (refreshResult.isErr()) {
    expect(refreshResult.error).toEqual({ reason: 'sessionChanged' });
  }
  expect(storage.session).toBeNull();
  expect(session.getSnapshot()).toEqual({ status: 'signedOut', account: null });
  expect(session.getAccessToken()).toBeNull();
});

test('ログアウト時に SecureStore 削除とサーバー失効の両方が失敗したらログイン状態を維持してエラーを返す', async () => {
  const storage = new MemoryAuthStorage();
  storage.clearError = new Error('keychain unavailable');
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockImplementation(async (url) => {
      if (url.endsWith('/v1/auth/login')) {
        return jsonResponse(
          200,
          sessionBody({
            access_token: 'access-a',
            refresh_token: 'refresh-a',
          }),
        );
      }
      if (url.endsWith('/v1/auth/logout')) {
        throw new TypeError('Network request failed');
      }
      return jsonResponse(200, { ok: true });
    });
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);
  await session.login({
    email: 'umi@example.com',
    password: 'example-only-password', // gitleaks:allow
  });

  const logoutResult = await session.logout();
  expect(logoutResult.isErr()).toBe(true);
  if (logoutResult.isErr()) {
    expect(logoutResult.error).toMatchObject({
      reason: 'logoutIncomplete',
      storageError: storage.clearError,
    });
  }
  expect(session.getSnapshot()).toEqual({ status: 'signedIn', account });
  expect(session.getAccessToken()).toBe('access-a');
  const logoutCalls = fetchMock.mock.calls.filter((call) =>
    call[0].endsWith('/v1/auth/logout'),
  );
  expect(logoutCalls).toHaveLength(1);
});

test('ログアウト時に SecureStore 削除に失敗してもサーバー失効に成功すればログアウト状態にする', async () => {
  const storage = new MemoryAuthStorage();
  storage.clearError = new Error('keychain unavailable');
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockImplementation(async (url) => {
      if (url.endsWith('/v1/auth/login')) {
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
      return jsonResponse(200, { ok: true });
    });
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);
  await session.login({
    email: 'umi@example.com',
    password: 'example-only-password', // gitleaks:allow
  });

  const logoutResult = await session.logout();
  expect(logoutResult.isErr()).toBe(true);
  if (logoutResult.isErr()) {
    expect(logoutResult.error).toEqual({
      reason: 'storageClearFailed',
      cause: storage.clearError,
    });
  }
  expect(session.getSnapshot()).toEqual({ status: 'signedOut', account: null });
  expect(session.getAccessToken()).toBeNull();
});

test('セッション復元中にログインした場合は復元結果でログイン済みセッションを上書きしない', async () => {
  const storage = new MemoryAuthStorage({ refreshToken: 'refresh-old' });
  const loadDeferred = deferred<StoredSession | null>();
  storage.pendingLoad = loadDeferred.promise;

  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockImplementation(async (url) => {
      if (url.endsWith('/v1/auth/login')) {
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
          account,
          access_token: 'access-a',
          refresh_token: 'refresh-a',
        }),
      );
    });
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);

  const restorePromise = session.restore();
  await session.login({
    email: 'sora@example.com',
    password: 'example-only-password', // gitleaks:allow
  });

  loadDeferred.resolve({ refreshToken: 'refresh-old' });
  await restorePromise;

  expect(storage.session).toEqual({ refreshToken: 'refresh-b' });
  expect(session.getSnapshot()).toEqual({
    status: 'signedIn',
    account: accountB,
  });
  expect(session.getAccessToken()).toBe('access-b');
  const refreshCalls = fetchMock.mock.calls.filter((call) =>
    call[0].endsWith('/v1/auth/refresh'),
  );
  expect(refreshCalls).toHaveLength(0);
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

  const authorizedClient = createAuthorizedApiClient(session, {
    serverUrl,
    fetchImpl: fetchMock,
  });

  const firstMe = await authorizedClient.request({
    method: 'GET',
    path: '/me',
  });
  expect(firstMe.isErr()).toBe(true);
  if (firstMe.isErr()) {
    expect(firstMe.error).toMatchObject({ reason: 'http', status: 401 });
  }
  expect(storage.session).toBeNull();
  expect(storage.clears).toBe(1);
  expect(session.getSnapshot()).toEqual({ status: 'signedOut', account: null });
  expect(session.getAccessToken()).toBeNull();

  await authorizedClient.request({ method: 'GET', path: '/me' });
  const refreshCalls = fetchMock.mock.calls.filter((call) =>
    call[0].endsWith('/v1/auth/refresh'),
  );
  expect(refreshCalls).toHaveLength(1);
  const meCalls = fetchMock.mock.calls.filter((call) =>
    call[0].endsWith('/v1/me'),
  );
  expect(meCalls[1][1].headers.Authorization).toBeUndefined();
});

test('AuthorizedApiClient は ApiClient の各メソッドでも 401 時にトークン更新して再試行する', async () => {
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
      return jsonResponse(201, {
        id: 'ride-1',
        status: 'recording',
        started_at: '2027-01-01T00:00:00Z',
        stops: [],
      });
    });
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);
  await session.login({
    email: 'umi@example.com',
    password: 'example-only-password', // gitleaks:allow
  });

  const authorizedClient = createAuthorizedApiClient(session, {
    serverUrl,
    fetchImpl: fetchMock,
  });

  const rideResult = await authorizedClient.startRide({
    started_at: '2027-01-01T00:00:00Z',
  });

  expect(rideResult.isOk()).toBe(true);
  if (rideResult.isOk()) {
    expect(rideResult.value.id).toBe('ride-1');
  }
  const rideCalls = fetchMock.mock.calls.filter((call) =>
    call[0].endsWith('/v1/rides'),
  );
  expect(rideCalls).toHaveLength(2);
  expect(rideCalls[0][1].headers['Idempotency-Key']).toBeTruthy();
  expect(rideCalls[1][1].headers['Idempotency-Key']).toBe(
    rideCalls[0][1].headers['Idempotency-Key'],
  );
  expect(rideCalls[1][1].headers.Authorization).toBe('Bearer access-new');
});

test('ログアウトで認証情報を消し、別アカウントへ切り替えられる', async () => {
  const storage = new MemoryAuthStorage();
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockImplementation(async (url, init) => {
      if (url.endsWith('/v1/auth/login')) {
        const body = JSON.parse(String(init.body));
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

  const logoutResult = await session.logout();

  expect(logoutResult.isOk()).toBe(true);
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

  expect(storage.session).toEqual({ refreshToken: 'refresh-b' });
  expect(session.getSnapshot()).toEqual({
    status: 'signedIn',
    account: accountB,
  });
});

test('更新したアカウントを保存内容と表示状態へ反映する', async () => {
  const storage = new MemoryAuthStorage();
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockResolvedValueOnce(jsonResponse(200, sessionBody()));
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);
  await session.login({
    email: 'umi@example.com',
    password: 'example-only-password', // gitleaks:allow
  });
  const updated = { ...account, display_name: 'うみライダー' };

  session.updateAccount(updated);

  expect(storage.session).toEqual({
    refreshToken: 'refresh-1',
  });
  expect(session.getSnapshot()).toEqual({
    status: 'signedIn',
    account: updated,
  });
  expect(session.getAccount()).toEqual(updated);
});

test('未ログイン時の updateAccount は保存も状態変更もしない', async () => {
  const storage = new MemoryAuthStorage();
  const fetchMock = jest.fn<Promise<Response>, [string, FetchInit]>();
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);

  await session.updateAccount({ ...account, display_name: 'うみライダー' });

  expect(fetchMock).not.toHaveBeenCalled();
  expect(storage.saves).toBe(0);
  expect(storage.session).toBeNull();
  expect(session.getSnapshot()).toEqual({ status: 'loading', account: null });
});

test('表示名の更新とトークン更新が並行しても新しいトークンを保存する', async () => {
  const storage = new MemoryAuthStorage();
  const updated = { ...account, display_name: 'うみライダー' };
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
        return jsonResponse(
          200,
          sessionBody({
            account: updated,
            access_token: 'access-new',
            refresh_token: 'refresh-new',
          }),
        );
      }
      throw new Error(`unexpected request: ${url}`);
    });
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);
  await session.login({
    email: 'umi@example.com',
    password: 'example-only-password', // gitleaks:allow
  });

  const [refreshResult] = await Promise.all([
    session.refreshAccessToken(),
    Promise.resolve(session.updateAccount(updated)),
  ]);

  expect(refreshResult.isOk() && refreshResult.value).toBe('access-new');
  expect(storage.session).toEqual({
    refreshToken: 'refresh-new',
  });
  expect(session.getAccessToken()).toBe('access-new');
  expect(session.getSnapshot().account).toEqual(updated);
});

test('端末の保存削除に失敗したら Err(StorageClearFailedError) を返し、メモリ上は未ログインにする', async () => {
  const storage = new MemoryAuthStorage();
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockResolvedValueOnce(jsonResponse(200, sessionBody()));
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);
  await session.login({
    email: 'umi@example.com',
    password: 'example-only-password', // gitleaks:allow
  });
  const clearError = new Error('clear failed');
  storage.clear = async () => {
    throw clearError;
  };

  const result = await session.clearLocalSession();

  expect(result.isErr()).toBe(true);
  if (result.isErr()) {
    expect(result.error).toEqual({
      reason: 'storageClearFailed',
      cause: clearError,
    });
  }
  expect(storage.session).not.toBeNull();
  expect(session.getSnapshot()).toEqual({ status: 'signedOut', account: null });
  expect(session.getAccessToken()).toBeNull();
});

test('端末の認証情報だけを消して未ログインに戻す', async () => {
  const storage = new MemoryAuthStorage();
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockResolvedValueOnce(jsonResponse(200, sessionBody()));
  const api = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, api);
  await session.login({
    email: 'umi@example.com',
    password: 'example-only-password', // gitleaks:allow
  });

  await session.clearLocalSession();

  expect(fetchMock.mock.calls).toHaveLength(1);
  expect(storage.session).toBeNull();
  expect(storage.clears).toBe(1);
  expect(session.getSnapshot()).toEqual({ status: 'signedOut', account: null });
  expect(session.getAccessToken()).toBeNull();
});
