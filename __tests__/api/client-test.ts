import { ApiError } from '@/api/errors';
import {
  createClient,
  createFetchMock,
  mockResponse,
  requestInit,
} from '../../test-utils/api';

test('本人向け API は Bearer トークンを付け、公開 API と認証 API には付けない', async () => {
  const fetchMock = createFetchMock()
    .mockResolvedValueOnce(mockResponse({ body: { id: 'account-1' } }))
    .mockResolvedValueOnce(
      mockResponse({ body: { items: [], next_cursor: null } }),
    )
    .mockResolvedValueOnce(
      mockResponse({ status: 200, body: { access_token: 'token-next' } }),
    );
  const client = createClient(fetchMock);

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

  const meHeaders = requestInit(fetchMock, 0).headers;
  const publicHeaders = requestInit(fetchMock, 1).headers;
  const loginHeaders = requestInit(fetchMock, 2).headers;

  expect(fetchMock.mock.calls[0][0]).toBe('http://127.0.0.1:8000/v1/me');
  expect(meHeaders.Authorization).toBe('Bearer token-123');
  expect(fetchMock.mock.calls[1][0]).toBe(
    'http://127.0.0.1:8000/v1/public/posts?limit=20',
  );
  expect(publicHeaders.Authorization).toBeUndefined();
  expect(fetchMock.mock.calls[2][0]).toBe(
    'http://127.0.0.1:8000/v1/auth/login',
  );
  expect(loginHeaders.Authorization).toBeUndefined();
  expect(loginHeaders['Content-Type']).toBe('application/json');
});

test('422 の項目別メッセージと 429 の Retry-After を ApiError で返す', async () => {
  const fetchMock = createFetchMock()
    .mockResolvedValueOnce(
      mockResponse({
        status: 422,
        body: {
          code: 'validation_error',
          message: '入力内容を確認してください。',
          issues: [
            { field: 'email', message: 'メールアドレスが正しくありません。' },
          ],
        },
      }),
    )
    .mockResolvedValueOnce(
      mockResponse({
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': '30',
        },
        body: { code: 'rate_limited', message: '少し待ってください。' },
      }),
    );
  const client = createClient(fetchMock);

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
  const fetchMock = createFetchMock()
    .mockResolvedValueOnce(mockResponse({ status: 204, headers: {} }))
    .mockResolvedValueOnce(
      mockResponse({
        status: 201,
        body: {
          id: 'photo-1',
          content_type: 'image/jpeg',
          width_px: 1440,
          height_px: 1080,
        },
      }),
    );
  const client = createClient(fetchMock);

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

  const uploadInit = requestInit(fetchMock, 1);
  expect(uploadInit.body).toBe(formData);
  expect(uploadInit.headers['Content-Type']).toBeUndefined();
});

test('画像レスポンスは Blob として返し、公開写真には認証を付けない', async () => {
  const imageBlob = new Blob(['abc']);
  const fetchMock = createFetchMock().mockResolvedValue(
    mockResponse({
      headers: { 'Content-Type': 'image/jpeg' },
      blob: imageBlob,
    }),
  );
  const client = createClient(fetchMock);

  const photo = await client.getPublicPhoto('post-1', 'photo-1');

  expect(photo).toBe(imageBlob);
  expect(fetchMock.mock.calls[0][0]).toBe(
    'http://127.0.0.1:8000/v1/public/posts/post-1/photos/photo-1',
  );
  expect(requestInit(fetchMock).headers.Authorization).toBeUndefined();
});

test('秘密情報や送信内容をログに出さない', async () => {
  const logSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
  const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  const fetchMock = createFetchMock().mockResolvedValueOnce(
    mockResponse({
      status: 401,
      body: { code: 'unauthorized', message: '認証情報を確認してください。' },
    }),
  );
  const client = createClient(fetchMock, () => 'secret-token');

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
