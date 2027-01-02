import { authSession, authorizedApiClient } from '@/auth/instance';

import { AccountService } from './service';

export const accountService = new AccountService(
  authorizedApiClient,
  authSession,
);
