import { act, fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { AccountService } from '@/account/service';
import { ApiClient, type FetchInit } from '@/api/client';
import type { Account, Session } from '@/api/generated/types';
import { AuthProvider } from '@/auth/AuthProvider';
import { createAuthorizedApiClient } from '@/auth/authorized-client';
import { AuthSession } from '@/auth/session';
import type { AuthStorage } from '@/auth/storage';

import TabLayout from '../src/app/(tabs)/_layout';
import AccountScreen from '../src/app/(tabs)/account';
import TimelineLayout from '../src/app/(tabs)/timeline/_layout';
import FriendsScreen from '../src/app/friends';

const serverUrl = 'http://127.0.0.1:8000';
const account: Account = {
  id: '8eec3cb7-e67d-440d-a911-000000000001',
  handle: 'umi_rider',
  display_name: 'うみ',
  email: 'umi@example.com',
};

function createJsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function AccountRoute({
  accountService,
  session,
}: {
  accountService: AccountService;
  session: AuthSession;
}) {
  return (
    <AuthProvider session={session}>
      <AccountScreen accountService={accountService} />
    </AuthProvider>
  );
}

test('アカウント画面から友だち管理へ遷移できる', async () => {
  const fetchMock = jest
    .fn<Promise<Response>, [string, FetchInit]>()
    .mockImplementation(async (url) => {
      if (url.endsWith('/v1/auth/refresh')) {
        const session: Session = {
          account,
          access_token: 'access-1',
          token_type: 'Bearer',
          expires_in: 3600,
          refresh_token: 'refresh-1',
        };
        return createJsonResponse(200, session);
      }
      if (url.endsWith('/v1/me')) {
        return createJsonResponse(200, account);
      }
      return new Response(null, { status: 204 });
    });
  const storage: AuthStorage = {
    load: async () => ({ refreshToken: 'refresh-1' }),
    save: async () => {},
    clear: async () => {},
  };
  const authApi = new ApiClient({ serverUrl, fetchImpl: fetchMock });
  const session = new AuthSession(storage, authApi);
  await session.restore();
  const authorizedClient = createAuthorizedApiClient(session, {
    serverUrl,
    fetchImpl: fetchMock,
  });
  const accountService = new AccountService(authorizedClient, session);

  await renderRouter(
    {
      account: () => (
        <AccountRoute accountService={accountService} session={session} />
      ),
      friends: FriendsScreen,
    },
    { initialUrl: '/account' },
  );

  await fireEvent.press(await screen.findByText('友だち管理'));

  expect(screen).toHavePathname('/friends');
});

test('ボトムタブで地図・タイムライン・アカウント間を遷移できる', async () => {
  await renderRouter(
    {
      '(tabs)/_layout': TabLayout,
      '(tabs)/index': () => <Text testID="tab-map-screen">地図画面</Text>,
      '(tabs)/timeline/_layout': TimelineLayout,
      '(tabs)/timeline/friend': () => (
        <Text testID="tab-timeline-friend">友達タイムライン</Text>
      ),
      '(tabs)/timeline/public': () => (
        <Text testID="tab-timeline-public">一般タイムライン</Text>
      ),
      '(tabs)/account': () => (
        <Text testID="tab-account-screen">アカウント画面</Text>
      ),
    },
    { initialUrl: '/' },
  );

  expect(screen).toHavePathname('/');
  expect(screen.getByTestId('tab-map-screen')).toBeTruthy();

  await act(() => {
    router.navigate('/timeline/friend');
  });
  expect(await screen.findByTestId('tab-timeline-friend')).toBeTruthy();
  expect(screen).toHavePathname('/timeline/friend');

  await fireEvent.press(await screen.findByRole('tab', { name: '一般' }));
  expect(await screen.findByTestId('tab-timeline-public')).toBeTruthy();
  expect(screen).toHavePathname('/timeline/public');

  await fireEvent.press(await screen.findByRole('tab', { name: '友達' }));
  expect(await screen.findByTestId('tab-timeline-friend')).toBeTruthy();
  expect(screen).toHavePathname('/timeline/friend');

  await act(() => {
    router.navigate('/account');
  });
  expect(await screen.findByTestId('tab-account-screen')).toBeTruthy();
  expect(screen).toHavePathname('/account');

  await act(() => {
    router.navigate('/');
  });
  expect(await screen.findByTestId('tab-map-screen')).toBeTruthy();
  expect(screen).toHavePathname('/');
});
