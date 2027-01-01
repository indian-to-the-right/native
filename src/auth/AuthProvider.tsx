import {
  createContext,
  type PropsWithChildren,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';

import type { Account, LoginInput, RegisterInput } from '@/api/generated/types';

import { authSession } from './instance';
import type { AuthSession, AuthStatus } from './session';

type AuthContextValue = {
  status: AuthStatus;
  account: Account | null;
  login(input: LoginInput): Promise<void>;
  register(input: RegisterInput): Promise<void>;
  logout(): Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

type AuthProviderProps = PropsWithChildren<{
  session?: AuthSession;
}>;

export function AuthProvider({
  children,
  session = authSession,
}: AuthProviderProps) {
  const snapshot = useSyncExternalStore(session.subscribe, session.getSnapshot);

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
