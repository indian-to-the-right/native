import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { ScreenBody } from '@/components/ScreenBody';

test('ScreenBody は children を表示する', async () => {
  await render(
    <ScreenBody>
      <Text>テスト</Text>
    </ScreenBody>,
  );

  expect(screen.getByText('テスト')).toBeTruthy();
});
