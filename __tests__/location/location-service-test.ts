import { PermissionStatus } from 'expo';
import * as Location from 'expo-location';
import { Linking, Platform } from 'react-native';

import { expoLocationService } from '@/location/location-service';

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  hasServicesEnabledAsync: jest.fn(),
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('getForegroundPermission は status と canAskAgain を返す', async () => {
  jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValue({
    status: PermissionStatus.DENIED,
    canAskAgain: true,
    expires: 'never',
    granted: false,
  });

  await expect(expoLocationService.getForegroundPermission()).resolves.toEqual({
    status: 'denied',
    canAskAgain: true,
  });
});

test('requestForegroundPermission は status と canAskAgain を返す', async () => {
  jest.mocked(Location.requestForegroundPermissionsAsync).mockResolvedValue({
    status: PermissionStatus.DENIED,
    canAskAgain: false,
    expires: 'never',
    granted: false,
  });

  await expect(
    expoLocationService.requestForegroundPermission(),
  ).resolves.toEqual({
    status: 'denied',
    canAskAgain: false,
  });
});

test('openAppSettings はアプリ設定を開く', async () => {
  const openSettingsSpy = jest
    .spyOn(Linking, 'openSettings')
    .mockResolvedValue();

  await expoLocationService.openAppSettings();

  expect(openSettingsSpy).toHaveBeenCalledTimes(1);
});

test('openLocationSettings は Android で位置情報サービス設定のインテントを開く', async () => {
  const originalOs = Platform.OS;
  Object.defineProperty(Platform, 'OS', {
    value: 'android',
    configurable: true,
  });
  const sendIntentSpy = jest.spyOn(Linking, 'sendIntent').mockResolvedValue();
  const openSettingsSpy = jest
    .spyOn(Linking, 'openSettings')
    .mockResolvedValue();

  try {
    await expoLocationService.openLocationSettings();

    expect(sendIntentSpy).toHaveBeenCalledWith(
      'android.settings.LOCATION_SOURCE_SETTINGS',
    );
    expect(openSettingsSpy).not.toHaveBeenCalled();
  } finally {
    Object.defineProperty(Platform, 'OS', {
      value: originalOs,
      configurable: true,
    });
  }
});

test('openLocationSettings は Android でインテント失敗時にアプリ設定へフォールバックする', async () => {
  const originalOs = Platform.OS;
  Object.defineProperty(Platform, 'OS', {
    value: 'android',
    configurable: true,
  });
  const sendIntentSpy = jest
    .spyOn(Linking, 'sendIntent')
    .mockRejectedValue(new Error('intent failed'));
  const openSettingsSpy = jest
    .spyOn(Linking, 'openSettings')
    .mockResolvedValue();

  try {
    await expoLocationService.openLocationSettings();

    expect(sendIntentSpy).toHaveBeenCalledWith(
      'android.settings.LOCATION_SOURCE_SETTINGS',
    );
    expect(openSettingsSpy).toHaveBeenCalledTimes(1);
  } finally {
    Object.defineProperty(Platform, 'OS', {
      value: originalOs,
      configurable: true,
    });
  }
});

test('openLocationSettings は iOS でアプリ設定を開く', async () => {
  const originalOs = Platform.OS;
  Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
  const sendIntentSpy = jest.spyOn(Linking, 'sendIntent').mockResolvedValue();
  const openSettingsSpy = jest
    .spyOn(Linking, 'openSettings')
    .mockResolvedValue();

  try {
    await expoLocationService.openLocationSettings();

    expect(sendIntentSpy).not.toHaveBeenCalled();
    expect(openSettingsSpy).toHaveBeenCalledTimes(1);
  } finally {
    Object.defineProperty(Platform, 'OS', {
      value: originalOs,
      configurable: true,
    });
  }
});
