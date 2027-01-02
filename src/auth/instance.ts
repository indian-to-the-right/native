import { ApiClient } from '@/api/client';

import { createAuthorizedApiClient } from './authorized-client';
import { AuthSession } from './session';
import { createSecureAuthStorage } from './storage';

export const authApi = new ApiClient();

export const authSession = new AuthSession(createSecureAuthStorage(), authApi);

export const authorizedApiClient = createAuthorizedApiClient(authSession);
