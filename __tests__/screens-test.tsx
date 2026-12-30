import { render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import MapScreen from '../src/app/(tabs)/index';
import { ScreenBody } from '@/components/ScreenBody';

test('ScreenBody は children を表示する', async () => {
  await render(
    <ScreenBody>
      <Text>テスト</Text>
    </ScreenBody>,
  );

  expect(screen.getByText('テスト')).toBeTruthy();
});

test('地図画面に地図のプレースホルダーを表示する', async () => {
  await render(<MapScreen />);

  expect(screen.getByText('地図')).toBeTruthy();
});
