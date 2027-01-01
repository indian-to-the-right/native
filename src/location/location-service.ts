import { PermissionStatus } from 'expo';
import * as Location from 'expo-location';
import { Linking } from 'react-native';

export type Coordinate = {
  latitude: number;
  longitude: number;
};

export type LocationPermissionState = 'granted' | 'denied' | 'undetermined';

export type CurrentLocationState =
  | { status: 'initializing'; coordinate: null }
  | { status: 'permissionRequired'; coordinate: null }
  | { status: 'permissionDenied'; coordinate: null }
  | { status: 'servicesDisabled'; coordinate: null }
  | { status: 'locating'; coordinate: null }
  | { status: 'available'; coordinate: Coordinate }
  | { status: 'unavailable'; coordinate: null };

export type LocationService = {
  areLocationServicesEnabled(): Promise<boolean>;
  getForegroundPermission(): Promise<LocationPermissionState>;
  requestForegroundPermission(): Promise<LocationPermissionState>;
  getCurrentCoordinate(): Promise<Coordinate>;
  openSystemSettings(): Promise<void>;
};

const LOCATION_TIMEOUT_MS = 15000;

export const expoLocationService: LocationService = {
  async areLocationServicesEnabled() {
    return Location.hasServicesEnabledAsync();
  },
  async getForegroundPermission() {
    const permission = await Location.getForegroundPermissionsAsync();
    if (permission.status === PermissionStatus.GRANTED) {
      return 'granted';
    }
    if (permission.status === PermissionStatus.DENIED) {
      return 'denied';
    }
    return 'undetermined';
  },
  async requestForegroundPermission() {
    const permission = await Location.requestForegroundPermissionsAsync();
    if (permission.status === PermissionStatus.GRANTED) {
      return 'granted';
    }
    if (permission.status === PermissionStatus.DENIED) {
      return 'denied';
    }
    return 'undetermined';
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
  async openSystemSettings() {
    await Linking.openSettings();
  },
};
