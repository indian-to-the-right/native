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

const mockAnimateToRegion = jest.fn();

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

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
        animateToRegion: mockAnimateToRegion,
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
  const MockMarker = (props: {
    testID?: string;
    coordinate?: MockCoordinate;
  }) =>
    React.createElement(View, {
      testID: props.testID,
      accessibilityValue: props.coordinate
        ? {
            text: `${props.coordinate.latitude},${props.coordinate.longitude}`,
          }
        : undefined,
    });
  return {
    __esModule: true,
    default: MockMapView,
    Marker: MockMarker,
    PROVIDER_GOOGLE: 'google',
  };
});

class FakeLocationService implements LocationService {
  servicesEnabled = true;
  foregroundPermission: LocationPermissionState = {
    status: 'undetermined',
    canAskAgain: true,
  };
  requestedPermission: LocationPermissionState = {
    status: 'undetermined',
    canAskAgain: true,
  };
  coordinate: Coordinate = { latitude: 35.6812, longitude: 139.7671 };
  locationError: Error | null = null;
  pendingCoordinate: Promise<Coordinate> | null = null;
  foregroundPermissionRequestCount = 0;
  currentCoordinateRequestCount = 0;
  openAppSettingsCount = 0;
  openLocationSettingsCount = 0;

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
    this.currentCoordinateRequestCount += 1;
    if (this.pendingCoordinate !== null) {
      return this.pendingCoordinate;
    }
    if (this.locationError) {
      throw this.locationError;
    }
    return this.coordinate;
  }

  async openAppSettings(): Promise<void> {
    this.openAppSettingsCount += 1;
  }

  async openLocationSettings(): Promise<void> {
    this.openLocationSettingsCount += 1;
  }
}

beforeEach(() => {
  mockAnimateToRegion.mockClear();
});

test('未許可では地図を表示し、説明に同意したときだけ位置情報の許可を求める', async () => {
  const locationService = new FakeLocationService();
  locationService.requestedPermission = {
    status: 'denied',
    canAskAgain: false,
  };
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

  await fireEvent.press(screen.getByTestId('location-open-settings-button'));
  expect(locationService.openAppSettingsCount).toBe(1);
  expect(locationService.openLocationSettingsCount).toBe(0);

  locationService.foregroundPermission = {
    status: 'granted',
    canAskAgain: true,
  };
  await fireEvent.press(screen.getByTestId('location-retry-button'));
  expect(await screen.findByTestId('current-location-marker')).toBeTruthy();
  expect(screen.getByText('現在地に戻る')).toBeTruthy();
});

test('拒否後も再度許可を求められる場合は設定画面ではなく許可の再要求を案内する', async () => {
  const locationService = new FakeLocationService();
  locationService.foregroundPermission = {
    status: 'denied',
    canAskAgain: true,
  };
  locationService.requestedPermission = {
    status: 'granted',
    canAskAgain: true,
  };
  await render(<MapScreen locationService={locationService} />);

  expect(
    await screen.findByText('位置情報の利用が許可されていません'),
  ).toBeTruthy();
  expect(screen.queryByTestId('location-open-settings-button')).toBeNull();

  await fireEvent.press(screen.getByTestId('location-request-again-button'));
  expect(screen.getByTestId('location-reason-dialog')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('location-reason-confirm'));

  expect(await screen.findByTestId('current-location-marker')).toBeTruthy();
  expect(locationService.foregroundPermissionRequestCount).toBe(1);
  expect(locationService.openAppSettingsCount).toBe(0);
});

test('許可したあと現在地を表示する', async () => {
  const locationService = new FakeLocationService();
  locationService.requestedPermission = {
    status: 'granted',
    canAskAgain: true,
  };
  await render(<MapScreen locationService={locationService} />);
  await screen.findByTestId('map-request-location-button');

  await fireEvent.press(screen.getByTestId('map-request-location-button'));
  await fireEvent.press(screen.getByTestId('location-reason-confirm'));

  expect(await screen.findByTestId('current-location-marker')).toBeTruthy();
  expect(locationService.foregroundPermissionRequestCount).toBe(1);
});

test('現在地に戻るを押すと現在地を再測定して地図を移動する', async () => {
  const locationService = new FakeLocationService();
  locationService.foregroundPermission = {
    status: 'granted',
    canAskAgain: true,
  };
  await render(<MapScreen locationService={locationService} />);
  expect(await screen.findByTestId('current-location-marker')).toBeTruthy();
  expect(locationService.currentCoordinateRequestCount).toBe(1);
  mockAnimateToRegion.mockClear();

  locationService.coordinate = { latitude: 35.7101, longitude: 139.8107 };
  await fireEvent.press(screen.getByTestId('map-recenter-button'));

  await waitFor(() => {
    expect(locationService.currentCoordinateRequestCount).toBe(2);
    expect(mockAnimateToRegion).toHaveBeenCalledWith(
      {
        latitude: 35.7101,
        longitude: 139.8107,
        latitudeDelta: 0.05,
        longitudeDelta: 0.05,
      },
      500,
    );
  });
  expect(
    screen.getByTestId('current-location-marker').props.accessibilityValue,
  ).toEqual({ text: '35.7101,139.8107' });
});

test('現在地と地図上の選択位置を別々のマーカーで表示する', async () => {
  const locationService = new FakeLocationService();
  locationService.foregroundPermission = {
    status: 'granted',
    canAskAgain: true,
  };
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
  locationService.foregroundPermission = {
    status: 'granted',
    canAskAgain: true,
  };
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
  locationService.foregroundPermission = {
    status: 'granted',
    canAskAgain: true,
  };
  locationService.locationError = new Error('location failed');
  await render(<MapScreen locationService={locationService} />);
  expect(await screen.findByText('現在地を取得できませんでした')).toBeTruthy();

  locationService.locationError = null;
  await fireEvent.press(screen.getByTestId('location-retry-button'));
  expect(await screen.findByTestId('current-location-marker')).toBeTruthy();
});

test('位置情報サービス停止を表示し、位置情報の設定を開く操作と再試行ができる', async () => {
  const locationService = new FakeLocationService();
  locationService.servicesEnabled = false;
  locationService.foregroundPermission = {
    status: 'granted',
    canAskAgain: true,
  };
  await render(<MapScreen locationService={locationService} />);
  expect(await screen.findByText('位置情報サービスがオフです')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('location-open-settings-button'));
  expect(locationService.openLocationSettingsCount).toBe(1);
  expect(locationService.openAppSettingsCount).toBe(0);

  locationService.servicesEnabled = true;
  await fireEvent.press(screen.getByTestId('location-retry-button'));
  expect(await screen.findByTestId('current-location-marker')).toBeTruthy();
});

test('アプリが active に戻ると権限状態を再確認する', async () => {
  const locationService = new FakeLocationService();
  locationService.foregroundPermission = {
    status: 'denied',
    canAskAgain: false,
  };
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

    locationService.foregroundPermission = {
      status: 'granted',
      canAskAgain: true,
    };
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
