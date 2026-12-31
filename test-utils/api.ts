import {
  ApiClient,
  type FetchInit,
  type FetchLike,
  type FetchResponse,
} from '@/api/client';

export type FetchMock = jest.Mock<Promise<FetchResponse>, [string, FetchInit]>;

type MockResponseInit = {
  status?: number;
  headers?: Record<string, string>;
  body?: unknown;
  blob?: Blob;
};

export function createFetchMock(): FetchMock {
  return jest.fn<Promise<FetchResponse>, [string, FetchInit]>();
}

export function mockResponse({
  status = 200,
  headers = { 'Content-Type': 'application/json' },
  body,
  blob,
}: MockResponseInit): FetchResponse {
  const normalizedHeaders = Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]),
  );
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => normalizedHeaders[name.toLowerCase()] ?? null,
    },
    json: async () => body,
    blob: async () => blob ?? new Blob(),
  };
}

export function createClient(
  fetchImpl: FetchLike,
  getAccessToken: () => string | null = () => 'token-123',
): ApiClient {
  return new ApiClient({
    serverUrl: 'http://127.0.0.1:8000',
    getAccessToken,
    fetchImpl,
  });
}

export function requestInit(fetchMock: FetchMock, index = 0): FetchInit {
  return fetchMock.mock.calls[index][1];
}
