import { ApiClient, type FetchInit } from '@/api/client';
import { ApiError } from '@/api/errors';

test('本人向け API は Bearer トークンを付け、公開 API と認証 API には付けない', async () => {
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 'account-1' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ items: [], next_cursor: null }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ access_token: 'token-next' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  const client = new ApiClient({
    serverUrl: 'http://127.0.0.1:8000',
    getAccessToken: () => 'token-123',
    fetchImpl: fetchMock,
  });

  expect((await client.request({ method: 'GET', path: '/me' })).isOk()).toBe(
    true,
  );
  expect(
    (
      await client.request({
        method: 'GET',
        path: '/public/posts',
        query: { limit: 20 },
      })
    ).isOk(),
  ).toBe(true);
  expect(
    (
      await client.request({
        method: 'POST',
        path: '/auth/login',
        body: { email: 'umi@example.com', password: 'secret-password' }, // gitleaks:allow
      })
    ).isOk(),
  ).toBe(true);

  expect(fetchMock.mock.calls[0][0]).toBe('http://127.0.0.1:8000/v1/me');
  expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe(
    'Bearer token-123',
  );
  expect(fetchMock.mock.calls[1][0]).toBe(
    'http://127.0.0.1:8000/v1/public/posts?limit=20',
  );
  expect(fetchMock.mock.calls[1][1].headers.Authorization).toBeUndefined();
  expect(fetchMock.mock.calls[2][0]).toBe(
    'http://127.0.0.1:8000/v1/auth/login',
  );
  expect(fetchMock.mock.calls[2][1].headers.Authorization).toBeUndefined();
  expect(fetchMock.mock.calls[2][1].headers['Content-Type']).toBe(
    'application/json',
  );
});

test('422 の項目別メッセージと 429 の Retry-After を Err(ApiError) で返す', async () => {
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          code: 'validation_error',
          message: '入力内容を確認してください。',
          issues: [
            { field: 'email', message: 'メールアドレスが正しくありません。' },
          ],
        }),
        { status: 422, headers: { 'Content-Type': 'application/json' } },
      ),
    )
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          code: 'rate_limited',
          message: '少し待ってください。',
        }),
        {
          status: 429,
          headers: {
            'Content-Type': 'application/json',
            'Retry-After': '30',
          },
        },
      ),
    );
  const client = new ApiClient({
    serverUrl: 'http://127.0.0.1:8000',
    getAccessToken: () => 'token-123',
    fetchImpl: fetchMock,
  });

  const validationResult = await client.request({
    method: 'POST',
    path: '/auth/login',
    body: { email: 'bad', password: 'secret-password' }, // gitleaks:allow
  });
  expect(validationResult.isErr()).toBe(true);
  if (validationResult.isErr()) {
    expect(validationResult.error).toBeInstanceOf(ApiError);
    expect(validationResult.error).toMatchObject({
      status: 422,
      code: 'validation_error',
      message: '入力内容を確認してください。',
      issues: [
        { field: 'email', message: 'メールアドレスが正しくありません。' },
      ],
    });
  }

  const rateLimitResult = await client.request({ method: 'GET', path: '/me' });
  expect(rateLimitResult.isErr()).toBe(true);
  if (rateLimitResult.isErr()) {
    expect(rateLimitResult.error).toMatchObject({
      status: 429,
      code: 'rate_limited',
      retryAfterSeconds: 30,
    });
  }
});

test('204 は本文なしで返し、multipart は Content-Type を固定しない', async () => {
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          id: 'photo-1',
          content_type: 'image/jpeg',
          width_px: 1440,
          height_px: 1080,
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    );
  const client = new ApiClient({
    serverUrl: 'http://127.0.0.1:8000',
    getAccessToken: () => 'token-123',
    fetchImpl: fetchMock,
  });

  const result = await client.request({
    method: 'POST',
    path: '/auth/logout',
    body: { refresh_token: 'refresh-token' },
  });
  expect(result.isOk()).toBe(true);
  if (result.isOk()) {
    expect(result.value).toBeUndefined();
  }

  const formData = new FormData();
  formData.append('file', 'image');
  const photoResult = await client.uploadPhoto(formData);
  expect(photoResult.isOk()).toBe(true);
  if (photoResult.isOk()) {
    expect(photoResult.value.id).toBe('photo-1');
  }

  const uploadInit = fetchMock.mock.calls[1][1];
  expect(uploadInit.body).toBe(formData);
  expect(uploadInit.headers['Content-Type']).toBeUndefined();
});

test('画像レスポンスは Blob として返し、公開写真には認証を付けない', async () => {
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockResolvedValue(
      new Response(new Blob(['abc'], { type: 'image/jpeg' }), {
        headers: { 'Content-Type': 'image/jpeg' },
      }),
    );
  const client = new ApiClient({
    serverUrl: 'http://127.0.0.1:8000',
    getAccessToken: () => 'token-123',
    fetchImpl: fetchMock,
  });

  const photoResult = await client.getPublicPhoto('post-1', 'photo-1');
  expect(photoResult.isOk()).toBe(true);
  if (photoResult.isOk()) {
    expect(await photoResult.value.text()).toBe('abc');
  }

  expect(fetchMock.mock.calls[0][0]).toBe(
    'http://127.0.0.1:8000/v1/public/posts/post-1/photos/photo-1',
  );
  expect(fetchMock.mock.calls[0][1].headers.Authorization).toBeUndefined();
});

test('秘密情報や送信内容をログに出さない', async () => {
  const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          code: 'unauthorized',
          message: '認証情報を確認してください。',
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      ),
    );
  const client = new ApiClient({
    serverUrl: 'http://127.0.0.1:8000',
    getAccessToken: () => 'secret-token',
    fetchImpl: fetchMock,
  });

  try {
    const result = await client.request({
      method: 'POST',
      path: '/me',
      body: { password: 'secret-password', track: [{ lat: 35.1 }] }, // gitleaks:allow
    });

    expect(result.isErr()).toBe(true);
    if (result.isErr()) {
      expect(result.error).toBeInstanceOf(ApiError);
      expect(JSON.stringify(result.error)).not.toContain('secret-token');
      expect(JSON.stringify(result.error)).not.toContain('secret-password');
      expect(JSON.stringify(result.error)).not.toContain('35.1');
    }
    expect(logSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  } finally {
    logSpy.mockRestore();
    errorSpy.mockRestore();
  }
});

test('URL 未設定・通信失敗・不正レスポンスを Err(ApiError) として返す', async () => {
  const unconfiguredClient = new ApiClient({
    serverUrl: '',
    fetchImpl: jest.fn(),
  });
  const missingUrlResult = await unconfiguredClient.request({
    method: 'GET',
    path: '/me',
  });
  expect(missingUrlResult.isErr()).toBe(true);
  if (missingUrlResult.isErr()) {
    expect(missingUrlResult.error).toBeInstanceOf(ApiError);
    expect(missingUrlResult.error).toMatchObject({
      status: 0,
      code: 'server_url_missing',
    });
  }

  const networkFailClient = new ApiClient({
    serverUrl: 'http://127.0.0.1:8000',
    fetchImpl: jest.fn().mockRejectedValueOnce(new TypeError('Failed')),
  });
  const networkResult = await networkFailClient.request({
    method: 'GET',
    path: '/me',
  });
  expect(networkResult.isErr()).toBe(true);
  if (networkResult.isErr()) {
    expect(networkResult.error).toBeInstanceOf(ApiError);
    expect(networkResult.error).toMatchObject({
      status: 0,
      code: 'network_error',
    });
  }

  const invalidJsonClient = new ApiClient({
    serverUrl: 'http://127.0.0.1:8000',
    fetchImpl: jest.fn().mockResolvedValueOnce(
      new Response('{invalid-json', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  });
  const invalidJsonResult = await invalidJsonClient.request({
    method: 'GET',
    path: '/me',
  });
  expect(invalidJsonResult.isErr()).toBe(true);
  if (invalidJsonResult.isErr()) {
    expect(invalidJsonResult.error).toBeInstanceOf(ApiError);
    expect(invalidJsonResult.error).toMatchObject({
      status: 200,
      code: 'invalid_response',
    });
  }
});

test('interceptors でリクエストヘッダー加工やエラー時の再試行を差し込める', async () => {
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ code: 'unauthorized', message: '401' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

  const client = new ApiClient({
    serverUrl: 'http://127.0.0.1:8000',
    fetchImpl: fetchMock,
    interceptors: [
      (options, next) =>
        next({
          ...options,
          headers: { ...options.headers, 'X-Attempt': '1' },
        }).orElse((error) =>
          error.status === 401
            ? next({
                ...options,
                headers: { ...options.headers, 'X-Attempt': '2' },
              })
            : next(options),
        ),
    ],
  });

  const result = await client.request<{ ok: boolean }>({
    method: 'GET',
    path: '/me',
  });
  expect(result.isOk()).toBe(true);
  if (result.isOk()) {
    expect(result.value).toEqual({ ok: true });
  }
  expect(fetchMock.mock.calls[0][1].headers['X-Attempt']).toBe('1');
  expect(fetchMock.mock.calls[1][1].headers['X-Attempt']).toBe('2');
});
