import {
  type ApiClient,
  type ApiRequestOptions,
  requiresAuth,
} from '@/api/client';
import { ApiError } from '@/api/errors';

export class AuthorizedApiClient {
  constructor(
    private readonly client: ApiClient,
    private readonly refreshAccessToken: () => Promise<string | null>,
  ) {}

  async request<T>(options: ApiRequestOptions): Promise<T | undefined> {
    try {
      return await this.client.request<T>(options);
    } catch (error) {
      if (
        !(error instanceof ApiError) ||
        error.status !== 401 ||
        !requiresAuth(options.path)
      ) {
        throw error;
      }
      const refreshedToken = await this.refreshAccessToken().catch(() => null);
      if (!refreshedToken) {
        throw error;
      }
      return this.client.request<T>(options);
    }
  }
}
