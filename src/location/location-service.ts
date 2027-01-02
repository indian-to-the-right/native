import { PermissionStatus } from 'expo';
import * as Location from 'expo-location';
import { Linking, Platform } from 'react-native';

export type Coordinate = {
  latitude: number;
  longitude: number;
};

export type LocationPermissionStatus = 'granted' | 'denied' | 'undetermined';

export type LocationPermissionState = {
  status: LocationPermissionStatus;
  canAskAgain: boolean;
};

export type CurrentLocationState =
  | { status: 'initializing'; coordinate: null }
  | { status: 'permissionRequired'; coordinate: null }
  | { status: 'permissionDenied'; coordinate: null; canAskAgain: boolean }
  | { status: 'servicesDisabled'; coordinate: null }
  | { status: 'locating'; coordinate: null }
  | { status: 'available'; coordinate: Coordinate }
  | { status: 'unavailable'; coordinate: null };

export type LocationService = {
  areLocationServicesEnabled(): Promise<boolean>;
  getForegroundPermission(): Promise<LocationPermissionState>;
  requestForegroundPermission(): Promise<LocationPermissionState>;
  getCurrentCoordinate(): Promise<Coordinate>;
  openAppSettings(): Promise<void>;
  openLocationSettings(): Promise<void>;
};

const LOCATION_TIMEOUT_MS = 15000;
const ANDROID_LOCATION_SOURCE_SETTINGS_ACTION =
  'android.settings.LOCATION_SOURCE_SETTINGS';

function toLocationPermissionState(
  permission: Pick<Location.PermissionResponse, 'status' | 'canAskAgain'>,
): LocationPermissionState {
  if (permission.status === PermissionStatus.GRANTED) {
    return { status: 'granted', canAskAgain: permission.canAskAgain };
  }
  if (permission.status === PermissionStatus.DENIED) {
    return { status: 'denied', canAskAgain: permission.canAskAgain };
  }
  return { status: 'undetermined', canAskAgain: permission.canAskAgain };
}

export const expoLocationService: LocationService = {
  async areLocationServicesEnabled() {
    return Location.hasServicesEnabledAsync();
  },
  async getForegroundPermission() {
    const permission = await Location.getForegroundPermissionsAsync();
    return toLocationPermissionState(permission);
  },
  async requestForegroundPermission() {
    const permission = await Location.requestForegroundPermissionsAsync();
    return toLocationPermissionState(permission);
  },
  async getCurrentCoordinate() {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    try {
      const position = await Promise.race([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(() => {
            reject(new Error('location_timeout'));
          }, LOCATION_TIMEOUT_MS);
        }),
      ]);
      return {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
    } finally {
      if (timeoutId !== undefined) {
        clearTimeout(timeoutId);
      }
    }
  },
  async openAppSettings() {
    await Linking.openSettings();
  },
  async openLocationSettings() {
    if (Platform.OS === 'android') {
      try {
        await Linking.sendIntent(ANDROID_LOCATION_SOURCE_SETTINGS_ACTION);
        return;
      } catch {
        // Fall back to app settings if the location settings intent cannot be opened.
      }
    }
    // iOS has no public URL scheme for system Location Services settings.
    await Linking.openSettings();
  },
};
