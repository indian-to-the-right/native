import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import { ApiClient } from '@/api/client';
import { AuthProvider } from '@/auth/AuthProvider';
import { AuthSession } from '@/auth/session';
import type { AuthStorage } from '@/auth/storage';

import AccountScreen from '../src/app/(tabs)/account';
import FriendsScreen from '../src/app/friends';

const storage: AuthStorage = {
  load: async () => null,
  save: async () => {},
  clear: async () => {},
};
const authApi = new ApiClient({
  serverUrl: 'http://127.0.0.1:8000',
  fetchImpl: async () => new Response(null, { status: 204 }),
});
const session = new AuthSession(storage, authApi);

function AccountWithAuth() {
  return (
    <AuthProvider session={session}>
      <AccountScreen />
    </AuthProvider>
  );
}

test('アカウント画面から友だち管理へ遷移できる', async () => {
  await renderRouter(
    {
      account: AccountWithAuth,
      friends: FriendsScreen,
    },
    { initialUrl: '/account' },
  );

  await fireEvent.press(screen.getByText('友だち管理'));

  expect(screen).toHavePathname('/friends');
});
