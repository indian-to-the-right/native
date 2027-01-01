export type QueryValue = string | number | boolean | null | undefined;

export function normalizeServerUrl(serverUrl: string): string {
  const trimmed = serverUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('SERVER_URL is not configured.');
  }
  return trimmed.replace(/\/v1$/, '');
}

export function buildApiUrl(
  serverUrl: string,
  path: string,
  query?: Record<string, QueryValue>,
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const apiPath = normalizedPath.replace(/^\/v1(?=\/|$)/, '');
  const url = `${normalizeServerUrl(serverUrl)}/v1${apiPath}`;
  const params = Object.entries(query ?? {}).flatMap(([key, value]) => {
    if (value === undefined || value === null) {
      return [];
    }
    return [`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`];
  });
  return params.length > 0 ? `${url}?${params.join('&')}` : url;
}
