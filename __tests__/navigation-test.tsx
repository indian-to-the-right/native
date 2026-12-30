import { fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';

import AccountScreen from '../src/app/(tabs)/account';
import FriendsScreen from '../src/app/friends';

test('アカウント画面から友だち管理へ遷移できる', async () => {
  await renderRouter(
    {
      account: AccountScreen,
      friends: FriendsScreen,
    },
    { initialUrl: '/account' },
  );

  await fireEvent.press(screen.getByText('友だち管理'));

  expect(screen).toHavePathname('/friends');
});
