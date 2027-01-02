import { err, ok, type Result, ResultAsync } from 'neverthrow';

import { getConfiguredServerUrl } from './config';
import {
  type ApiError,
  createInvalidResponseError,
  createNetworkError,
  createServerUrlMissingError,
  parseErrorBody,
} from './errors';
import type {
  CreatePostInput,
  CreatedPost,
  Photo,
  RecordingRide,
  StartRideInput,
} from './generated/types';
import { IdempotencyKeyStore } from './idempotency';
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

export type ApiRequestInterceptor = <T>(
  options: ApiRequestOptions,
  next: (options: ApiRequestOptions) => ResultAsync<T | undefined, ApiError>,
) => ResultAsync<T | undefined, ApiError>;

export type ApiClientOptions = {
  serverUrl?: string;
  fetchImpl?: FetchLike;
  idempotencyKeys?: IdempotencyKeyStore;
  interceptors?: ApiRequestInterceptor[];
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
  private readonly fetchImpl: FetchLike;
  private readonly idempotencyKeys: IdempotencyKeyStore;
  private readonly interceptors: readonly ApiRequestInterceptor[];

  constructor(options: ApiClientOptions = {}) {
    this.serverUrl = options.serverUrl;
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.idempotencyKeys = options.idempotencyKeys ?? new IdempotencyKeyStore();
    this.interceptors = options.interceptors ?? [];
  }

  request<T>(options: ApiRequestOptions): ResultAsync<T, ApiError> {
    return this.send<T>(options).andThen((value) =>
      value === undefined ? err(createInvalidResponseError()) : ok(value),
    );
  }

  requestNoContent(options: ApiRequestOptions): ResultAsync<void, ApiError> {
    return this.send<void>(options).map(() => undefined);
  }

  uploadPhoto(formData: FormData): ResultAsync<Photo, ApiError> {
    return this.request<Photo>({
      method: 'POST',
      path: '/photos',
      body: formData,
    });
  }

  getPhoto(photoId: string): ResultAsync<Blob, ApiError> {
    return this.request<Blob>({
      method: 'GET',
      path: `/photos/${encodeURIComponent(photoId)}`,
    });
  }

  getPublicPhoto(postId: string, photoId: string): ResultAsync<Blob, ApiError> {
    return this.request<Blob>({
      method: 'GET',
      path: `/public/posts/${encodeURIComponent(postId)}/photos/${encodeURIComponent(photoId)}`,
    });
  }

  startRide(input: StartRideInput): ResultAsync<RecordingRide, ApiError> {
    return this.postWithIdempotencyKey<RecordingRide>(
      'startRide',
      '/rides',
      input,
    );
  }

  createPost(input: CreatePostInput): ResultAsync<CreatedPost, ApiError> {
    return this.postWithIdempotencyKey<CreatedPost>(
      'createPost',
      '/posts',
      input,
    );
  }

  private send<T>(
    options: ApiRequestOptions,
  ): ResultAsync<T | undefined, ApiError> {
    const chain = this.interceptors.reduceRight<
      (current: ApiRequestOptions) => ResultAsync<T | undefined, ApiError>
    >(
      (next, interceptor) => (current) => interceptor(current, next),
      (current) => new ResultAsync(this.performFetch<T>(current)),
    );
    return chain(options);
  }

  private async performFetch<T>({
    method,
    path,
    query,
    body,
    headers,
    signal,
  }: ApiRequestOptions): Promise<Result<T | undefined, ApiError>> {
    const serverUrl = this.serverUrl ?? getConfiguredServerUrl();
    if (!serverUrl) {
      return err(createServerUrlMissingError());
    }

    const requestHeaders: Record<string, string> = {
      Accept: 'application/json',
      ...headers,
    };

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
      return err(createNetworkError());
    }

    if (!response.ok) {
      const errorBody = await readErrorBody(response);
      return err(
        parseErrorBody(
          response.status,
          errorBody,
          response.headers.get('Retry-After'),
        ),
      );
    }

    if (response.status === 204) {
      return ok(undefined);
    }

    const contentType = response.headers.get('Content-Type') ?? '';
    if (contentType.toLowerCase().startsWith('image/')) {
      return ok(asResponseType<T>(await response.blob()));
    }

    if (contentType.toLowerCase().includes('application/json')) {
      try {
        return ok(asResponseType<T>(await response.json()));
      } catch {
        return err(createInvalidResponseError(response.status));
      }
    }

    return ok(undefined);
  }

  private postWithIdempotencyKey<T>(
    operation: string,
    path: string,
    payload: unknown,
  ): ResultAsync<T, ApiError> {
    const idempotencyKey = this.idempotencyKeys.getKey(operation, payload);
    return this.request<T>({
      method: 'POST',
      path,
      body: payload,
      headers: { 'Idempotency-Key': idempotencyKey },
    }).map((result) => {
      this.idempotencyKeys.complete(operation, payload);
      return result;
    });
  }
}

export function createApiClient(options: ApiClientOptions = {}): ApiClient {
  return new ApiClient(options);
}
