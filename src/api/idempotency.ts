function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

function fallbackUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === 'x' ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function createIdempotencyKey(): string {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return fallbackUuid();
}

function normalizeValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(normalizeValue);
  }
  if (isRecord(value)) {
    return Object.keys(value)
      .sort()
      .reduce<Record<string, unknown>>((result, key) => {
        if (value[key] !== undefined) {
          result[key] = normalizeValue(value[key]);
        }
        return result;
      }, {});
  }
  return value;
}

export function serializeRequestPayload(payload: unknown): string {
  return JSON.stringify(normalizeValue(payload)) ?? 'undefined';
}

export class IdempotencyKeyStore {
  private readonly keys = new Map<string, string>();

  getKey(operation: string, payload: unknown): string {
    const cacheKey = JSON.stringify([
      operation,
      serializeRequestPayload(payload),
    ]);
    const existing = this.keys.get(cacheKey);
    if (existing) {
      return existing;
    }
    const key = createIdempotencyKey();
    this.keys.set(cacheKey, key);
    return key;
  }

  complete(operation: string, payload: unknown): void {
    const cacheKey = JSON.stringify([
      operation,
      serializeRequestPayload(payload),
    ]);
    this.keys.delete(cacheKey);
  }
}
