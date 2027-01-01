import type { Error as ErrorBody, FieldError } from './generated/types';

type ApiErrorInit = {
  status: number;
  code: string;
  message: string;
  issues?: FieldError[];
  retryAfterSeconds?: number;
};

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly issues?: FieldError[];
  readonly retryAfterSeconds?: number;

  constructor({
    status,
    code,
    message,
    issues,
    retryAfterSeconds,
  }: ApiErrorInit) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.issues = issues;
    this.retryAfterSeconds = retryAfterSeconds;
  }

  get isValidationError(): boolean {
    return this.status === 422 || this.code === 'validation_error';
  }
}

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

export function createServerUrlMissingError(): ApiError {
  return new ApiError({
    status: 0,
    code: 'server_url_missing',
    message: SERVER_URL_MISSING_MESSAGE,
  });
}

export function createNetworkError(): ApiError {
  return new ApiError({
    status: 0,
    code: 'network_error',
    message: DEFAULT_NETWORK_ERROR_MESSAGE,
  });
}

export function createInvalidResponseError(status = 0): ApiError {
  return new ApiError({
    status,
    code: 'invalid_response',
    message: INVALID_RESPONSE_MESSAGE,
  });
}

export function parseErrorBody(
  status: number,
  body: unknown,
  retryAfterHeader?: string | null,
): ApiError {
  const retryAfterSeconds = parseRetryAfter(retryAfterHeader);
  if (isErrorBody(body)) {
    return new ApiError({
      status,
      code: body.code,
      message: body.message,
      issues: body.issues,
      retryAfterSeconds,
    });
  }
  return new ApiError({
    status,
    code: `http_${status}`,
    message: DEFAULT_NETWORK_ERROR_MESSAGE,
    retryAfterSeconds,
  });
}
