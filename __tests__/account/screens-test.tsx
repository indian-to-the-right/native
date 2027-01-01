import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { AccountService } from '@/account/service';
import { ApiClient, type FetchInit } from '@/api/client';
import type { Account, Session } from '@/api/generated/types';
import { AuthProvider } from '@/auth/AuthProvider';
import { AuthorizedApiClient } from '@/auth/authorized-client';
import { AuthSession } from '@/auth/session';
import type { AuthStorage, StoredSession } from '@/auth/storage';

import AccountScreen from '../../src/app/(tabs)/account';
import DeleteAccountScreen from '../../src/app/delete-account';

const serverUrl = 'http://127.0.0.1:8000';
const account: Account = {
  id: '8eec3cb7-e67d-440d-a911-000000000001',
  handle: 'umi_rider',
  display_name: 'うみ',
  email: 'umi@example.com',
};

class MemoryAuthStorage implements AuthStorage {
  session: StoredSession | null;

  constructor(initial: StoredSession | null = null) {
    this.session = initial;
  }

  async load(): Promise<StoredSession | null> {
    return this.session;
  }

  async save(session: StoredSession): Promise<void> {
    this.session = session;
  }

  async clear(): Promise<void> {
    this.session = null;
  }
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function sessionBody(overrides: Partial<Session> = {}): Session {
  return {
    account,
    access_token: 'access-1',
    token_type: 'Bearer',
    expires_in: 3600,
    refresh_token: 'refresh-1',
    ...overrides,
  };
}

async function createSignedInStack(
  handleRequest: (url: string, init: FetchInit) => Response | Promise<Response>,
) {
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockImplementation(async (url, init) => {
      if (url.endsWith('/v1/auth/refresh')) {
        return jsonResponse(200, sessionBody());
      }
      return handleRequest(url, init);
    });
  const storage = new MemoryAuthStorage({
    account,
    refreshToken: 'refresh-1',
  });
  const authApi = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, authApi);
  await session.restore();
  const mainClient = new ApiClient({
    serverUrl,
    fetchImpl: fetchMock,
    getAccessToken: () => session.getAccessToken(),
  });
  const authorizedClient = new AuthorizedApiClient(mainClient, () =>
    session.refreshAccessToken(),
  );
  const service = new AccountService(authorizedClient, session);
  return { fetchMock, storage, session, service };
}

function AccountRoute({
  service,
  session,
}: {
  service: AccountService;
  session: AuthSession;
}) {
  return (
    <AuthProvider session={session}>
      <AccountScreen service={service} />
    </AuthProvider>
  );
}

function DeleteAccountRoute({
  service,
  session,
}: {
  service: AccountService;
  session: AuthSession;
}) {
  return (
    <AuthProvider session={session}>
      <DeleteAccountScreen service={service} />
    </AuthProvider>
  );
}

async function renderAccountRoutes(
  service: AccountService,
  session: AuthSession,
) {
  await renderRouter(
    {
      account: () => <AccountRoute service={service} session={session} />,
      'delete-account': () => (
        <DeleteAccountRoute service={service} session={session} />
      ),
    },
    { initialUrl: '/account' },
  );
}

test('本人情報を表示し、表示名を変更すると再表示される', async () => {
  const state = { ...account };
  const { service, session, storage } = await createSignedInStack(
    async (url, init) => {
      if (url.endsWith('/v1/me') && init.method === 'GET') {
        return jsonResponse(200, state);
      }
      if (url.endsWith('/v1/me') && init.method === 'PATCH') {
        const body = JSON.parse(String(init.body));
        state.display_name = body.display_name;
        return jsonResponse(200, state);
      }
      throw new Error(`unexpected request: ${init.method} ${url}`);
    },
  );
  await renderAccountRoutes(service, session);

  expect(await screen.findByText('umi@example.com')).toBeTruthy();
  expect(screen.getByText('うみ')).toBeTruthy();
  expect(screen.getByText('@umi_rider')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('account-display-name'));
  expect(screen.getByTestId('profile-edit-dialog')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('表示名'), 'うみライダー');
  await fireEvent.press(screen.getByLabelText('表示名を保存する'));

  expect(await screen.findByText('うみライダー')).toBeTruthy();
  expect(screen.queryByTestId('profile-edit-dialog')).toBeNull();
  expect(storage.session?.account.display_name).toBe('うみライダー');
  expect(session.getSnapshot().account?.display_name).toBe('うみライダー');
});

test('表示名の空白だけや40文字超は保存しない', async () => {
  const patchCalls: string[] = [];
  const { service, session } = await createSignedInStack((url, init) => {
    if (url.endsWith('/v1/me') && init.method === 'GET') {
      return jsonResponse(200, account);
    }
    if (url.endsWith('/v1/me') && init.method === 'PATCH') {
      patchCalls.push(url);
      return jsonResponse(200, account);
    }
    throw new Error(`unexpected request: ${init.method} ${url}`);
  });
  await renderAccountRoutes(service, session);
  await screen.findByText('umi@example.com');
  await fireEvent.press(screen.getByTestId('account-display-name'));

  await fireEvent.changeText(screen.getByLabelText('表示名'), '   ');
  await fireEvent.press(screen.getByLabelText('表示名を保存する'));
  expect(await screen.findByText('表示名を入力してください。')).toBeTruthy();

  await fireEvent.changeText(screen.getByLabelText('表示名'), 'あ'.repeat(41));
  await fireEvent.press(screen.getByLabelText('表示名を保存する'));
  expect(
    await screen.findByText('表示名は40文字以内で入力してください。'),
  ).toBeTruthy();
  expect(patchCalls).toHaveLength(0);
  expect(screen.getByTestId('profile-edit-dialog')).toBeTruthy();
});

test('表示名の変更をキャンセルすると入力値を戻して閉じる', async () => {
  const patchCalls: string[] = [];
  const { service, session } = await createSignedInStack((url, init) => {
    if (url.endsWith('/v1/me') && init.method === 'GET') {
      return jsonResponse(200, account);
    }
    if (url.endsWith('/v1/me') && init.method === 'PATCH') {
      patchCalls.push(url);
      return jsonResponse(200, account);
    }
    throw new Error(`unexpected request: ${init.method} ${url}`);
  });
  await renderAccountRoutes(service, session);
  await screen.findByText('umi@example.com');

  await fireEvent.press(screen.getByTestId('account-display-name'));
  await fireEvent.changeText(screen.getByLabelText('表示名'), '変更途中');
  await fireEvent.press(screen.getByLabelText('表示名の変更をキャンセルする'));

  expect(screen.queryByTestId('profile-edit-dialog')).toBeNull();
  expect(patchCalls).toHaveLength(0);
  await fireEvent.press(screen.getByTestId('account-display-name'));
  expect(screen.getByLabelText('表示名').props.value).toBe('うみ');
});

test('退会確認をキャンセルするとログイン状態のままアカウント画面へ戻る', async () => {
  let deleteCalls = 0;
  const { service, session, storage } = await createSignedInStack(
    (url, init) => {
      if (url.endsWith('/v1/me') && init.method === 'GET') {
        return jsonResponse(200, account);
      }
      if (url.endsWith('/v1/me') && init.method === 'DELETE') {
        deleteCalls += 1;
        return new Response(null, { status: 204 });
      }
      throw new Error(`unexpected request: ${init.method} ${url}`);
    },
  );
  await renderAccountRoutes(service, session);
  await screen.findByText('umi@example.com');

  await fireEvent.press(screen.getByLabelText('退会する'));
  expect(screen).toHavePathname('/delete-account');
  expect(await screen.findByText('退会の確認')).toBeTruthy();
  expect(screen.getByText(/すべての端末からログアウト/)).toBeTruthy();
  expect(screen.getByText(/投稿、写真、走行記録、友だち関係/)).toBeTruthy();

  await fireEvent.press(screen.getByLabelText('退会をキャンセルする'));

  await waitFor(() => expect(screen).toHavePathname('/account'));
  expect(await screen.findByText('umi@example.com')).toBeTruthy();
  expect(deleteCalls).toBe(0);
  expect(storage.session).not.toBeNull();
  expect(session.getSnapshot().status).toBe('signedIn');
});

test('退会通信に失敗したら完了扱いにせず本人情報を残す', async () => {
  const { service, session, storage } = await createSignedInStack(
    (url, init) => {
      if (url.endsWith('/v1/me') && init.method === 'GET') {
        return jsonResponse(200, account);
      }
      if (url.endsWith('/v1/me') && init.method === 'DELETE') {
        throw new Error('network down');
      }
      throw new Error(`unexpected request: ${init.method} ${url}`);
    },
  );
  await renderAccountRoutes(service, session);
  await screen.findByText('umi@example.com');

  await fireEvent.press(screen.getByLabelText('退会する'));
  await screen.findByText('退会の確認');
  await fireEvent.press(screen.getByLabelText('退会を確定する'));

  expect(await screen.findByText('通信に失敗しました。')).toBeTruthy();
  expect(screen).toHavePathname('/delete-account');
  expect(storage.session).not.toBeNull();
  expect(session.getSnapshot().status).toBe('signedIn');

  await fireEvent.press(screen.getByLabelText('退会をキャンセルする'));
  await waitFor(() => expect(screen).toHavePathname('/account'));
  expect(await screen.findByText('umi@example.com')).toBeTruthy();
});

test('退会に成功したら本人情報を消し、戻っても表示しない', async () => {
  let deleteCalls = 0;
  const { service, session, storage } = await createSignedInStack(
    (url, init) => {
      if (url.endsWith('/v1/me') && init.method === 'GET') {
        return jsonResponse(200, account);
      }
      if (url.endsWith('/v1/me') && init.method === 'DELETE') {
        deleteCalls += 1;
        return new Response(null, { status: 204 });
      }
      throw new Error(`unexpected request: ${init.method} ${url}`);
    },
  );
  await renderAccountRoutes(service, session);
  await screen.findByText('umi@example.com');

  await fireEvent.press(screen.getByLabelText('退会する'));
  await screen.findByText('退会の確認');
  await fireEvent.press(screen.getByLabelText('退会を確定する'));

  await waitFor(() => expect(screen).toHavePathname('/account'));
  expect(await screen.findByText('ログインしていません。')).toBeTruthy();
  expect(screen.queryByText('umi@example.com')).toBeNull();
  expect(screen.queryByText('@umi_rider')).toBeNull();
  expect(screen.queryByText('うみ')).toBeNull();
  expect(deleteCalls).toBe(1);
  expect(storage.session).toBeNull();
  expect(session.getSnapshot()).toEqual({ status: 'signedOut', account: null });
});
