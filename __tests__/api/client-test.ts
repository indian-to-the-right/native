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

  await client.request({ method: 'GET', path: '/me' });
  await client.request({
    method: 'GET',
    path: '/public/posts',
    query: { limit: 20 },
  });
  await client.request({
    method: 'POST',
    path: '/auth/login',
    body: { email: 'umi@example.com', password: 'secret-password' }, // gitleaks:allow
  });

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

test('422 の項目別メッセージと 429 の Retry-After を ApiError で返す', async () => {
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

  const validationError = await client
    .request({
      method: 'POST',
      path: '/auth/login',
      body: { email: 'bad', password: 'secret-password' }, // gitleaks:allow
    })
    .catch((error: unknown) => error);
  expect(validationError).toBeInstanceOf(ApiError);
  expect(validationError).toMatchObject({
    status: 422,
    code: 'validation_error',
    message: '入力内容を確認してください。',
    issues: [{ field: 'email', message: 'メールアドレスが正しくありません。' }],
  });

  const rateLimitError = await client
    .request({ method: 'GET', path: '/me' })
    .catch((error: unknown) => error);
  expect(rateLimitError).toMatchObject({
    status: 429,
    code: 'rate_limited',
    retryAfterSeconds: 30,
  });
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
  expect(result).toBeUndefined();

  const formData = new FormData();
  formData.append('file', 'image');
  const photo = await client.uploadPhoto(formData);
  expect(photo.id).toBe('photo-1');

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

  const photo = await client.getPublicPhoto('post-1', 'photo-1');

  expect(await photo.text()).toBe('abc');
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
    const error = await client
      .request({
        method: 'POST',
        path: '/me',
        body: { password: 'secret-password', track: [{ lat: 35.1 }] }, // gitleaks:allow
      })
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ApiError);
    expect(logSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
    expect(JSON.stringify(error)).not.toContain('secret-token');
    expect(JSON.stringify(error)).not.toContain('secret-password');
    expect(JSON.stringify(error)).not.toContain('35.1');
  } finally {
    logSpy.mockRestore();
    errorSpy.mockRestore();
  }
});

test('URL 未設定・通信失敗・不正レスポンスを ApiError として返す', async () => {
  const unconfiguredClient = new ApiClient({
    serverUrl: '',
    fetchImpl: jest.fn(),
  });
  const missingUrlError = await unconfiguredClient
    .request({ method: 'GET', path: '/me' })
    .catch((error: unknown) => error);
  expect(missingUrlError).toBeInstanceOf(ApiError);
  expect(missingUrlError).toMatchObject({
    status: 0,
    code: 'server_url_missing',
  });

  const networkFailClient = new ApiClient({
    serverUrl: 'http://127.0.0.1:8000',
    fetchImpl: jest.fn().mockRejectedValueOnce(new TypeError('Failed')),
  });
  const networkError = await networkFailClient
    .request({ method: 'GET', path: '/me' })
    .catch((error: unknown) => error);
  expect(networkError).toBeInstanceOf(ApiError);
  expect(networkError).toMatchObject({
    status: 0,
    code: 'network_error',
  });

  const invalidJsonClient = new ApiClient({
    serverUrl: 'http://127.0.0.1:8000',
    fetchImpl: jest.fn().mockResolvedValueOnce(
      new Response('{invalid-json', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  });
  const invalidJsonError = await invalidJsonClient
    .request({ method: 'GET', path: '/me' })
    .catch((error: unknown) => error);
  expect(invalidJsonError).toBeInstanceOf(ApiError);
  expect(invalidJsonError).toMatchObject({
    status: 200,
    code: 'invalid_response',
  });
});
