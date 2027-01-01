import { ApiClient } from '@/api/client';

import { AuthorizedApiClient } from './authorized-client';
import { AuthSession } from './session';
import { createSecureAuthStorage } from './storage';

export const authApi = new ApiClient();

export const authSession = new AuthSession(createSecureAuthStorage(), authApi);

const apiClient = new ApiClient({
  getAccessToken: () => authSession.getAccessToken(),
});

export const authorizedApiClient = new AuthorizedApiClient(apiClient, () =>
  authSession.refreshAccessToken(),
);
