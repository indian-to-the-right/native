import Constants from 'expo-constants';
import { type AndroidSymbol, type SFSymbol, SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, {
  type MapPressEvent,
  type MapViewProps,
  Marker,
  PROVIDER_GOOGLE,
} from 'react-native-maps';

import {
  type Coordinate,
  type CurrentLocationState,
  expoLocationService,
  type LocationService,
} from '@/location/location-service';

const DEFAULT_MAP_REGION = {
  latitude: 36.2048,
  longitude: 138.2529,
  latitudeDelta: 8,
  longitudeDelta: 8,
};

type MapScreenProps = {
  locationService?: LocationService;
};

type MapIconProps = {
  ios: SFSymbol;
  android: AndroidSymbol;
  color?: string;
};

function MapIcon({ ios, android, color = '#0f172a' }: MapIconProps) {
  return (
    <SymbolView
      name={{ ios, android, web: android }}
      tintColor={color}
      size={18}
    />
  );
}

export default function MapScreen({
  locationService = expoLocationService,
}: MapScreenProps = {}) {
  const mapRef = useRef<MapView>(null);
  const [selectedCoordinate, setSelectedCoordinate] =
    useState<Coordinate | null>(null);
  const [isLocationReasonVisible, setIsLocationReasonVisible] = useState(false);
  const [locationState, setLocationState] = useState<CurrentLocationState>({
    status: 'initializing',
    coordinate: null,
  });
  const locationRequestIdRef = useRef(0);
  const permissionRequestInFlightRef = useRef(false);

  const configured = Constants.expoConfig?.extra?.googleMapsConfigured;
  const isGoogleMapsConfigured =
    Platform.OS === 'ios'
      ? configured?.ios === true
      : configured?.android === true;
  const mapProvider: MapViewProps['provider'] = isGoogleMapsConfigured
    ? PROVIDER_GOOGLE
    : undefined;

  const locateCurrentPosition = useCallback(async () => {
    const requestId = locationRequestIdRef.current + 1;
    locationRequestIdRef.current = requestId;
    setLocationState({ status: 'locating', coordinate: null });
    try {
      const coordinate = await locationService.getCurrentCoordinate();
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      setLocationState({ status: 'available', coordinate });
    } catch {
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      setLocationState({ status: 'unavailable', coordinate: null });
    }
  }, [locationService]);

  const refreshLocationAccess = useCallback(async () => {
    const requestId = locationRequestIdRef.current + 1;
    locationRequestIdRef.current = requestId;
    try {
      const servicesEnabled =
        await locationService.areLocationServicesEnabled();
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      if (!servicesEnabled) {
        setLocationState({ status: 'servicesDisabled', coordinate: null });
        return;
      }
      const permission = await locationService.getForegroundPermission();
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      if (permission === 'denied') {
        setLocationState({ status: 'permissionDenied', coordinate: null });
        return;
      }
      if (permission !== 'granted') {
        setLocationState({ status: 'permissionRequired', coordinate: null });
        return;
      }
      await locateCurrentPosition();
    } catch {
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      setLocationState({ status: 'unavailable', coordinate: null });
    }
  }, [locationService, locateCurrentPosition]);

  const requestPermissionAndLocate = useCallback(async () => {
    if (permissionRequestInFlightRef.current) {
      return;
    }
    permissionRequestInFlightRef.current = true;
    const requestId = locationRequestIdRef.current + 1;
    locationRequestIdRef.current = requestId;
    try {
      const servicesEnabled =
        await locationService.areLocationServicesEnabled();
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      if (!servicesEnabled) {
        setLocationState({ status: 'servicesDisabled', coordinate: null });
        return;
      }
      const permission = await locationService.requestForegroundPermission();
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      if (permission === 'granted') {
        await locateCurrentPosition();
        return;
      }
      if (permission === 'denied') {
        setLocationState({ status: 'permissionDenied', coordinate: null });
        return;
      }
      setLocationState({ status: 'permissionRequired', coordinate: null });
    } catch {
      if (locationRequestIdRef.current !== requestId) {
        return;
      }
      setLocationState({ status: 'unavailable', coordinate: null });
    } finally {
      permissionRequestInFlightRef.current = false;
    }
  }, [locationService, locateCurrentPosition]);

  useEffect(() => {
    void refreshLocationAccess();
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && !permissionRequestInFlightRef.current) {
        void refreshLocationAccess();
      }
    });
    return () => {
      locationRequestIdRef.current += 1;
      subscription?.remove();
    };
  }, [refreshLocationAccess]);

  useEffect(() => {
    if (locationState.status === 'available') {
      const { coordinate } = locationState;
      mapRef.current?.animateToRegion(
        {
          latitude: coordinate.latitude,
          longitude: coordinate.longitude,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        },
        500,
      );
    }
  }, [locationState]);

  function handleMapPress(event: MapPressEvent) {
    setSelectedCoordinate(event.nativeEvent.coordinate);
  }

  function handleRecenter() {
    if (locationState.status === 'available') {
      const { coordinate } = locationState;
      mapRef.current?.animateToRegion(
        {
          latitude: coordinate.latitude,
          longitude: coordinate.longitude,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        },
        500,
      );
    }
  }

  async function handleConfirmLocationPermission() {
    setIsLocationReasonVisible(false);
    await requestPermissionAndLocate();
  }

  async function handleOpenSettings() {
    try {
      await locationService.openSystemSettings();
    } catch {
      // Opening Settings can fail without changing location state.
    }
  }

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        testID="map-view"
        style={StyleSheet.absoluteFill}
        provider={mapProvider}
        initialRegion={DEFAULT_MAP_REGION}
        onPress={handleMapPress}
      >
        {locationState.status === 'available' ? (
          <Marker
            testID="current-location-marker"
            coordinate={locationState.coordinate}
            pinColor="#2563eb"
          />
        ) : null}
        {selectedCoordinate ? (
          <Marker
            testID="selected-location-marker"
            coordinate={selectedCoordinate}
            pinColor="#dc2626"
          />
        ) : null}
      </MapView>
      {locationState.status === 'permissionRequired' ? (
        <Pressable
          testID="map-request-location-button"
          style={styles.recenterButton}
          onPress={() => setIsLocationReasonVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="現在地を使う"
        >
          <MapIcon ios="location.fill" android="my_location" />
          <Text style={styles.recenterLabel}>現在地を使う</Text>
        </Pressable>
      ) : null}
      {locationState.status === 'available' ? (
        <Pressable
          testID="map-recenter-button"
          style={styles.recenterButton}
          onPress={handleRecenter}
          accessibilityRole="button"
          accessibilityLabel="現在地に戻る"
        >
          <MapIcon ios="location.fill" android="my_location" />
          <Text style={styles.recenterLabel}>現在地に戻る</Text>
        </Pressable>
      ) : null}
      {locationState.status === 'locating' ? (
        <View testID="location-status-locating" style={styles.statusPanel}>
          <View style={styles.statusRow}>
            <ActivityIndicator color="#0f172a" />
            <Text style={styles.statusText}>現在地を取得中</Text>
          </View>
        </View>
      ) : null}
      {locationState.status === 'unavailable' ? (
        <View testID="location-status-unavailable" style={styles.statusPanel}>
          <View style={styles.statusRow}>
            <MapIcon
              ios="exclamationmark.circle.fill"
              android="error"
              color="#b91c1c"
            />
            <Text style={styles.statusText}>現在地を取得できませんでした</Text>
          </View>
          <View style={styles.statusActions}>
            <Pressable
              testID="location-retry-button"
              style={styles.statusActionButton}
              onPress={() => void refreshLocationAccess()}
              accessibilityRole="button"
              accessibilityLabel="現在地を再試行する"
            >
              <MapIcon ios="arrow.clockwise" android="refresh" />
              <Text style={styles.statusActionLabel}>再試行</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {locationState.status === 'permissionDenied' ? (
        <View testID="location-status-denied" style={styles.statusPanel}>
          <View style={styles.statusRow}>
            <MapIcon
              ios="exclamationmark.triangle.fill"
              android="warning"
              color="#b91c1c"
            />
            <Text style={styles.statusText}>
              位置情報の利用が許可されていません
            </Text>
          </View>
          <View style={styles.statusActions}>
            <Pressable
              testID="location-open-settings-button"
              style={styles.statusActionButton}
              onPress={() => void handleOpenSettings()}
              accessibilityRole="button"
              accessibilityLabel="設定を開く"
            >
              <MapIcon ios="gearshape" android="settings" />
              <Text style={styles.statusActionLabel}>設定を開く</Text>
            </Pressable>
            <Pressable
              testID="location-retry-button"
              style={styles.statusActionButton}
              onPress={() => void refreshLocationAccess()}
              accessibilityRole="button"
              accessibilityLabel="現在地を再試行する"
            >
              <MapIcon ios="arrow.clockwise" android="refresh" />
              <Text style={styles.statusActionLabel}>再試行</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {locationState.status === 'servicesDisabled' ? (
        <View
          testID="location-status-services-disabled"
          style={styles.statusPanel}
        >
          <View style={styles.statusRow}>
            <MapIcon
              ios="exclamationmark.triangle.fill"
              android="warning"
              color="#b91c1c"
            />
            <Text style={styles.statusText}>位置情報サービスがオフです</Text>
          </View>
          <View style={styles.statusActions}>
            <Pressable
              testID="location-open-settings-button"
              style={styles.statusActionButton}
              onPress={() => void handleOpenSettings()}
              accessibilityRole="button"
              accessibilityLabel="設定を開く"
            >
              <MapIcon ios="gearshape" android="settings" />
              <Text style={styles.statusActionLabel}>設定を開く</Text>
            </Pressable>
            <Pressable
              testID="location-retry-button"
              style={styles.statusActionButton}
              onPress={() => void refreshLocationAccess()}
              accessibilityRole="button"
              accessibilityLabel="現在地を再試行する"
            >
              <MapIcon ios="arrow.clockwise" android="refresh" />
              <Text style={styles.statusActionLabel}>再試行</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      <Modal
        visible={isLocationReasonVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsLocationReasonVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View testID="location-reason-dialog" style={styles.modalCard}>
            <Text style={styles.modalTitle}>現在地を使う</Text>
            <Text style={styles.modalBody}>
              現在地を地図に表示し、走行記録を残すために位置情報を使います。
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                testID="location-reason-cancel"
                style={styles.cancelButton}
                onPress={() => setIsLocationReasonVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="位置情報の利用をキャンセルする"
              >
                <Text style={styles.cancelLabel}>キャンセル</Text>
              </Pressable>
              <Pressable
                testID="location-reason-confirm"
                style={styles.confirmButton}
                onPress={() => void handleConfirmLocationPermission()}
                accessibilityRole="button"
                accessibilityLabel="位置情報の利用を許可する"
              >
                <Text style={styles.confirmLabel}>許可する</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  recenterButton: {
    position: 'absolute',
    right: 16,
    bottom: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
  },
  recenterLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0f172a',
  },
  statusPanel: {
    position: 'absolute',
    top: 16,
    left: 16,
    right: 16,
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  statusText: {
    fontSize: 14,
    color: '#0f172a',
  },
  statusActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  statusActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  statusActionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  modalCard: {
    gap: 12,
    padding: 20,
    borderRadius: 14,
    backgroundColor: '#ffffff',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0f172a',
  },
  modalBody: {
    fontSize: 15,
    color: '#475569',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  cancelButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  cancelLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0f172a',
  },
  confirmButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: '#0f172a',
  },
  confirmLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
  },
});
