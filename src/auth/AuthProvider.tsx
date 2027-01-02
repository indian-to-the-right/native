import { useSelector } from '@xstate/react';
import type { Result, ResultAsync } from 'neverthrow';
import {
  createContext,
  type PropsWithChildren,
  useContext,
  useEffect,
  useMemo,
} from 'react';

import type { ApiError } from '@/api/errors';
import type { Account, LoginInput, RegisterInput } from '@/api/generated/types';

import { authSession } from './instance';
import {
  type AuthSession,
  type AuthStatus,
  type LogoutIncompleteError,
  type StorageClearFailedError,
  type StorageSaveFailedError,
  selectAuthSnapshot,
} from './session';

type AuthContextValue = {
  status: AuthStatus;
  account: Account | null;
  login(
    input: LoginInput,
  ): ResultAsync<void, ApiError | StorageSaveFailedError>;
  register(
    input: RegisterInput,
  ): ResultAsync<void, ApiError | StorageSaveFailedError>;
  logout(): Promise<
    Result<void, StorageClearFailedError | LogoutIncompleteError>
  >;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type AuthProviderProps = PropsWithChildren<{
  session?: AuthSession;
}>;

export function AuthProvider({
  children,
  session = authSession,
}: AuthProviderProps) {
  const snapshot = useSelector(
    session.actor,
    selectAuthSnapshot,
    (prev, next) =>
      prev.status === next.status && prev.account === next.account,
  );

  useEffect(() => {
    void session.restore();
  }, [session]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status: snapshot.status,
      account: snapshot.account,
      login: (input) => session.login(input),
      register: (input) => session.register(input),
      logout: () => session.logout(),
    }),
    [snapshot, session],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('AuthProvider の中で使用してください。');
  }
  return value;
}
