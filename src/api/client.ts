import { getConfiguredServerUrl } from './config';
import { ApiError, parseErrorBody } from './errors';
import { IdempotencyKeyStore } from './idempotency';
import type {
  CreatePostInput,
  CreatedPost,
  Photo,
  RecordingRide,
  StartRideInput,
} from './generated/types';
import { buildApiUrl, type QueryValue } from './url';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type FetchHeaders = {
  get(name: string): string | null;
};

export type FetchResponse = {
  ok: boolean;
  status: number;
  headers: FetchHeaders;
  json(): Promise<unknown>;
  blob(): Promise<Blob>;
};

export type FetchInit = {
  method: HttpMethod;
  headers: Record<string, string>;
  body?: string | FormData;
  signal?: AbortSignal;
};

export type FetchLike = (
  url: string,
  init: FetchInit,
) => Promise<FetchResponse>;

export type ApiRequestOptions = {
  method: HttpMethod;
  path: string;
  query?: Record<string, QueryValue>;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
};

export type ApiClientOptions = {
  serverUrl?: string;
  getAccessToken?: () => string | null | Promise<string | null>;
  fetchImpl?: FetchLike;
  idempotencyKeys?: IdempotencyKeyStore;
};

const UNAUTHENTICATED_PATHS = new Set([
  '/auth/register',
  '/auth/login',
  '/auth/refresh',
  '/auth/logout',
]);

export function requiresAuth(path: string): boolean {
  const normalizedPath = (path.startsWith('/') ? path : `/${path}`).replace(
    /^\/v1(?=\/|$)/,
    '',
  );
  return (
    !normalizedPath.startsWith('/public/') &&
    !UNAUTHENTICATED_PATHS.has(normalizedPath)
  );
}

function asResponseType<T>(value: unknown): T {
  // biome-ignore lint/nursery/noUnsafeTypeAssertion: OpenAPI の生成型に合わせて応答を返す
  return value as T;
}

async function readErrorBody(response: FetchResponse): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

export class ApiClient {
  private readonly serverUrl?: string;
  private readonly getAccessToken: () => string | null | Promise<string | null>;
  private readonly fetchImpl: FetchLike;
  private readonly idempotencyKeys: IdempotencyKeyStore;

  constructor(options: ApiClientOptions = {}) {
    this.serverUrl = options.serverUrl;
    this.getAccessToken = options.getAccessToken ?? (() => null);
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.idempotencyKeys = options.idempotencyKeys ?? new IdempotencyKeyStore();
  }

  async request<T>({
    method,
    path,
    query,
    body,
    headers,
    signal,
  }: ApiRequestOptions): Promise<T | undefined> {
    const serverUrl = this.serverUrl ?? getConfiguredServerUrl();
    if (!serverUrl) {
      throw new ApiError({
        status: 0,
        code: 'server_url_missing',
        message: 'サーバーの URL が設定されていません。',
      });
    }

    const requestHeaders: Record<string, string> = {
      Accept: 'application/json',
      ...headers,
    };

    if (requiresAuth(path)) {
      const accessToken = await this.getAccessToken();
      if (accessToken) {
        requestHeaders.Authorization = `Bearer ${accessToken}`;
      }
    }

    const init: FetchInit = {
      method,
      headers: requestHeaders,
    };
    if (signal) {
      init.signal = signal;
    }

    if (typeof FormData !== 'undefined' && body instanceof FormData) {
      init.body = body;
    } else if (body !== undefined) {
      requestHeaders['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }

    let response: FetchResponse;
    try {
      response = await this.fetchImpl(
        buildApiUrl(serverUrl, path, query),
        init,
      );
    } catch {
      throw new ApiError({
        status: 0,
        code: 'network_error',
        message: '通信に失敗しました。',
      });
    }

    if (!response.ok) {
      const errorBody = await readErrorBody(response);
      throw parseErrorBody(
        response.status,
        errorBody,
        response.headers.get('Retry-After'),
      );
    }

    if (response.status === 204) {
      return undefined;
    }

    const contentType = response.headers.get('Content-Type') ?? '';
    if (contentType.toLowerCase().startsWith('image/')) {
      return asResponseType<T>(await response.blob());
    }

    if (contentType.toLowerCase().includes('application/json')) {
      try {
        return asResponseType<T>(await response.json());
      } catch {
        throw new ApiError({
          status: response.status,
          code: 'invalid_response',
          message: '応答を読み取れませんでした。',
        });
      }
    }

    return undefined;
  }

  async uploadPhoto(formData: FormData): Promise<Photo> {
    const result = await this.request<Photo>({
      method: 'POST',
      path: '/photos',
      body: formData,
    });
    return this.requireResult(result);
  }

  async getPhoto(photoId: string): Promise<Blob> {
    const result = await this.request<Blob>({
      method: 'GET',
      path: `/photos/${encodeURIComponent(photoId)}`,
    });
    return this.requireResult(result);
  }

  async getPublicPhoto(postId: string, photoId: string): Promise<Blob> {
    const result = await this.request<Blob>({
      method: 'GET',
      path: `/public/posts/${encodeURIComponent(postId)}/photos/${encodeURIComponent(photoId)}`,
    });
    return this.requireResult(result);
  }

  async startRide(input: StartRideInput): Promise<RecordingRide> {
    return this.postWithIdempotencyKey<RecordingRide>(
      'startRide',
      '/rides',
      input,
    );
  }

  async createPost(input: CreatePostInput): Promise<CreatedPost> {
    return this.postWithIdempotencyKey<CreatedPost>(
      'createPost',
      '/posts',
      input,
    );
  }

  private async postWithIdempotencyKey<T>(
    operation: string,
    path: string,
    payload: unknown,
  ): Promise<T> {
    const idempotencyKey = this.idempotencyKeys.getKey(operation, payload);
    const result = await this.request<T>({
      method: 'POST',
      path,
      body: payload,
      headers: { 'Idempotency-Key': idempotencyKey },
    });
    this.idempotencyKeys.complete(operation, payload);
    return this.requireResult(result);
  }

  private requireResult<T>(result: T | undefined): T {
    if (result === undefined) {
      throw new ApiError({
        status: 0,
        code: 'invalid_response',
        message: '応答を読み取れませんでした。',
      });
    }
    return result;
  }
}

export function createApiClient(options: ApiClientOptions = {}): ApiClient {
  return new ApiClient(options);
}
