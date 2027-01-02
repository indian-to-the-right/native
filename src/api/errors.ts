import type { Error as ErrorBody, FieldError } from './generated/types';

export type ServerUrlMissingError = {
  readonly reason: 'serverUrlMissing';
  readonly message: string;
};

export type NetworkError = {
  readonly reason: 'network';
  readonly message: string;
};

export type InvalidResponseError = {
  readonly reason: 'invalidResponse';
  readonly status?: number;
  readonly message: string;
};

export type HttpError = {
  readonly reason: 'http';
  readonly status: number;
  readonly code: string;
  readonly message: string;
  readonly issues?: FieldError[];
  readonly retryAfterSeconds?: number;
};

export type ApiError =
  ServerUrlMissingError | NetworkError | InvalidResponseError | HttpError;

export function parseRetryAfter(
  value: string | null | undefined,
): number | undefined {
  if (!value) {
    return undefined;
  }
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return undefined;
  }
  const seconds = Number(trimmed);
  return Number.isSafeInteger(seconds) && seconds > 0 ? seconds : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

function isFieldError(value: unknown): value is FieldError {
  if (!isRecord(value)) {
    return false;
  }
  return typeof value.field === 'string' && typeof value.message === 'string';
}

function isErrorBody(value: unknown): value is ErrorBody {
  if (!isRecord(value)) {
    return false;
  }
  if (typeof value.code !== 'string' || typeof value.message !== 'string') {
    return false;
  }
  return (
    value.issues === undefined ||
    (Array.isArray(value.issues) && value.issues.every(isFieldError))
  );
}

const DEFAULT_NETWORK_ERROR_MESSAGE = '通信に失敗しました。';
const SERVER_URL_MISSING_MESSAGE = 'サーバーの URL が設定されていません。';
const INVALID_RESPONSE_MESSAGE = '応答を読み取れませんでした。';

export function createServerUrlMissingError(): ServerUrlMissingError {
  return {
    reason: 'serverUrlMissing',
    message: SERVER_URL_MISSING_MESSAGE,
  };
}

export function createNetworkError(): NetworkError {
  return {
    reason: 'network',
    message: DEFAULT_NETWORK_ERROR_MESSAGE,
  };
}

export function createInvalidResponseError(
  status?: number,
): InvalidResponseError {
  return {
    reason: 'invalidResponse',
    ...(status !== undefined ? { status } : {}),
    message: INVALID_RESPONSE_MESSAGE,
  };
}

export function parseErrorBody(
  status: number,
  body: unknown,
  retryAfterHeader?: string | null,
): HttpError {
  const retryAfterSeconds = parseRetryAfter(retryAfterHeader);
  if (isErrorBody(body)) {
    return {
      reason: 'http',
      status,
      code: body.code,
      message: body.message,
      issues: body.issues,
      retryAfterSeconds,
    };
  }
  return {
    reason: 'http',
    status,
    code: `http_${status}`,
    message: DEFAULT_NETWORK_ERROR_MESSAGE,
    retryAfterSeconds,
  };
}
