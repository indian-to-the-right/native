import { buildApiUrl, normalizeServerUrl } from '@/api/url';

test('SERVER_URL に /v1 が含まれても重複しない', () => {
  expect(buildApiUrl('http://127.0.0.1:8000', '/auth/login')).toBe(
    'http://127.0.0.1:8000/v1/auth/login',
  );
  expect(
    buildApiUrl('http://127.0.0.1:8000/v1', '/public/posts', {
      limit: 20,
      cursor: undefined,
    }),
  ).toBe('http://127.0.0.1:8000/v1/public/posts?limit=20');
  expect(buildApiUrl('http://127.0.0.1:8000/', '/v1/me')).toBe(
    'http://127.0.0.1:8000/v1/me',
  );
});

test('normalizeServerUrl は末尾のスラッシュと /v1 を除く', () => {
  expect(normalizeServerUrl('http://127.0.0.1:8000/v1/')).toBe(
    'http://127.0.0.1:8000',
  );
});
