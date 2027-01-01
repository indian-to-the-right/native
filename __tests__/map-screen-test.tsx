import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import type {
  Coordinate,
  LocationPermissionState,
  LocationService,
} from '@/location/location-service';

import MapScreen from '../src/app/(tabs)/index';

jest.mock('react-native-maps', () => {
  const React = require('react');
  const { Pressable, View } = require('react-native');
  type MockCoordinate = { latitude: number; longitude: number };
  type MockMapViewProps = {
    testID?: string;
    children?: React.ReactNode;
    onPress?: (event: { nativeEvent: { coordinate: MockCoordinate } }) => void;
  };
  const MockMapView = React.forwardRef(
    (props: MockMapViewProps, ref: React.Ref<unknown>) => {
      React.useImperativeHandle(ref, () => ({
        animateToRegion: () => undefined,
      }));
      return React.createElement(
        Pressable,
        {
          testID: props.testID,
          onPress: () =>
            props.onPress?.({
              nativeEvent: {
                coordinate: { latitude: 35.1, longitude: 139.1 },
              },
            }),
        },
        React.createElement(View, null, props.children),
      );
    },
  );
  const MockMarker = (props: { testID?: string }) =>
    React.createElement(View, { testID: props.testID });
  return {
    __esModule: true,
    default: MockMapView,
    Marker: MockMarker,
    PROVIDER_GOOGLE: 'google',
  };
});

class FakeLocationService implements LocationService {
  servicesEnabled = true;
  foregroundPermission: LocationPermissionState = 'undetermined';
  requestedPermission: LocationPermissionState = 'undetermined';
  coordinate: Coordinate = { latitude: 35.6812, longitude: 139.7671 };
  locationError: Error | null = null;
  pendingCoordinate: Promise<Coordinate> | null = null;
  foregroundPermissionRequestCount = 0;
  openSettingsCount = 0;

  async areLocationServicesEnabled(): Promise<boolean> {
    return this.servicesEnabled;
  }

  async getForegroundPermission(): Promise<LocationPermissionState> {
    return this.foregroundPermission;
  }

  async requestForegroundPermission(): Promise<LocationPermissionState> {
    this.foregroundPermissionRequestCount += 1;
    this.foregroundPermission = this.requestedPermission;
    return this.foregroundPermission;
  }

  async getCurrentCoordinate(): Promise<Coordinate> {
    if (this.pendingCoordinate) {
      return this.pendingCoordinate;
    }
    if (this.locationError) {
      throw this.locationError;
    }
    return this.coordinate;
  }

  async openSystemSettings(): Promise<void> {
    this.openSettingsCount += 1;
  }
}

test('未許可では地図を表示し、説明に同意したときだけ位置情報の許可を求める', async () => {
  const locationService = new FakeLocationService();
  locationService.requestedPermission = 'denied';
  await render(<MapScreen locationService={locationService} />);
  await screen.findByTestId('map-view');
  const requestButton = await screen.findByTestId(
    'map-request-location-button',
  );

  await fireEvent.press(requestButton);
  expect(screen.getByTestId('location-reason-dialog')).toBeTruthy();
  expect(
    screen.getByText(
      '現在地を地図に表示し、走行記録を残すために位置情報を使います。',
    ),
  ).toBeTruthy();
  expect(locationService.foregroundPermissionRequestCount).toBe(0);

  await fireEvent.press(screen.getByTestId('location-reason-cancel'));
  expect(screen.queryByTestId('location-reason-dialog')).toBeNull();
  expect(locationService.foregroundPermissionRequestCount).toBe(0);

  await fireEvent.press(
    await screen.findByTestId('map-request-location-button'),
  );
  await fireEvent.press(screen.getByTestId('location-reason-confirm'));
  await waitFor(() => {
    expect(locationService.foregroundPermissionRequestCount).toBe(1);
  });
  expect(
    await screen.findByText('位置情報の利用が許可されていません'),
  ).toBeTruthy();
  expect(screen.getByTestId('map-view')).toBeTruthy();

  locationService.foregroundPermission = 'granted';
  await fireEvent.press(screen.getByTestId('location-retry-button'));
  expect(await screen.findByTestId('current-location-marker')).toBeTruthy();
  expect(screen.getByText('現在地に戻る')).toBeTruthy();
});

test('許可したあと現在地を表示する', async () => {
  const locationService = new FakeLocationService();
  locationService.requestedPermission = 'granted';
  await render(<MapScreen locationService={locationService} />);
  await screen.findByTestId('map-request-location-button');

  await fireEvent.press(screen.getByTestId('map-request-location-button'));
  await fireEvent.press(screen.getByTestId('location-reason-confirm'));

  expect(await screen.findByTestId('current-location-marker')).toBeTruthy();
  expect(locationService.foregroundPermissionRequestCount).toBe(1);
});

test('現在地と地図上の選択位置を別々のマーカーで表示する', async () => {
  const locationService = new FakeLocationService();
  locationService.foregroundPermission = 'granted';
  await render(<MapScreen locationService={locationService} />);

  expect(await screen.findByTestId('current-location-marker')).toBeTruthy();
  expect(screen.queryByTestId('selected-location-marker')).toBeNull();

  await fireEvent.press(screen.getByTestId('map-view'));

  expect(screen.getByTestId('current-location-marker')).toBeTruthy();
  expect(screen.getByTestId('selected-location-marker')).toBeTruthy();
  expect(screen.getByTestId('map-recenter-button')).toBeTruthy();
});

test('測位中を表示し、取得完了で現在地を表示する', async () => {
  const locationService = new FakeLocationService();
  locationService.foregroundPermission = 'granted';
  let resolveCoordinate: (coordinate: Coordinate) => void = () => undefined;
  locationService.pendingCoordinate = new Promise<Coordinate>((resolve) => {
    resolveCoordinate = resolve;
  });
  await render(<MapScreen locationService={locationService} />);
  expect(await screen.findByTestId('location-status-locating')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('map-view'));
  expect(screen.getByTestId('location-status-locating')).toBeTruthy();
  resolveCoordinate(locationService.coordinate);
  expect(await screen.findByTestId('current-location-marker')).toBeTruthy();
});

test('位置を取得できないときは表示して再試行できる', async () => {
  const locationService = new FakeLocationService();
  locationService.foregroundPermission = 'granted';
  locationService.locationError = new Error('location failed');
  await render(<MapScreen locationService={locationService} />);
  expect(await screen.findByText('現在地を取得できませんでした')).toBeTruthy();

  locationService.locationError = null;
  await fireEvent.press(screen.getByTestId('location-retry-button'));
  expect(await screen.findByTestId('current-location-marker')).toBeTruthy();
});

test('位置情報サービス停止を表示し、設定を開く操作と再試行ができる', async () => {
  const locationService = new FakeLocationService();
  locationService.servicesEnabled = false;
  locationService.foregroundPermission = 'granted';
  await render(<MapScreen locationService={locationService} />);
  expect(await screen.findByText('位置情報サービスがオフです')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('location-open-settings-button'));
  expect(locationService.openSettingsCount).toBe(1);

  locationService.servicesEnabled = true;
  await fireEvent.press(screen.getByTestId('location-retry-button'));
  expect(await screen.findByTestId('current-location-marker')).toBeTruthy();
});

test('アプリが active に戻ると権限状態を再確認する', async () => {
  const locationService = new FakeLocationService();
  locationService.foregroundPermission = 'denied';
  let handleAppStateChange: ((nextState: AppStateStatus) => void) | null = null;
  const addEventListenerSpy = jest
    .spyOn(AppState, 'addEventListener')
    .mockImplementation((_eventType, listener) => {
      handleAppStateChange = listener;
      return { remove: jest.fn() };
    });
  try {
    const { unmount } = await render(
      <MapScreen locationService={locationService} />,
    );
    expect(
      await screen.findByText('位置情報の利用が許可されていません'),
    ).toBeTruthy();

    locationService.foregroundPermission = 'granted';
    await act(async () => {
      handleAppStateChange?.('active');
    });
    await waitFor(() => {
      expect(screen.getByTestId('current-location-marker')).toBeTruthy();
    });
    await unmount();
  } finally {
    addEventListenerSpy.mockRestore();
  }
});
