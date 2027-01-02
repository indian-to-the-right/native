import Constants from 'expo-constants';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, {
  type MapPressEvent,
  type MapViewProps,
  Marker,
  PROVIDER_GOOGLE,
} from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LocationReasonModal } from '@/components/map/LocationReasonModal';
import { LocationStatusPanel } from '@/components/map/LocationStatusPanel';
import { MapIcon } from '@/components/map/MapIcon';
import {
  type Coordinate,
  expoLocationService,
  type LocationService,
} from '@/location/location-service';
import { useCurrentLocation } from '@/location/use-current-location';
import { colors, fontSize, radius, spacing } from '@/theme';

const DEFAULT_MAP_REGION = {
  latitude: 36.2048,
  longitude: 138.2529,
  latitudeDelta: 8,
  longitudeDelta: 8,
};

type MapScreenProps = {
  locationService?: LocationService;
};

export default function MapScreen({
  locationService = expoLocationService,
}: MapScreenProps = {}) {
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapView>(null);
  const [selectedCoordinate, setSelectedCoordinate] =
    useState<Coordinate | null>(null);
  const [isLocationReasonVisible, setIsLocationReasonVisible] = useState(false);
  const {
    locationState,
    refreshLocationAccess,
    requestPermissionAndLocate,
    openAppSettings,
    openLocationSettings,
  } = useCurrentLocation(locationService);

  const configured = Constants.expoConfig?.extra?.googleMapsConfigured;
  const isGoogleMapsConfigured =
    Platform.OS === 'ios'
      ? configured?.ios === true
      : configured?.android === true;
  const mapProvider: MapViewProps['provider'] = isGoogleMapsConfigured
    ? PROVIDER_GOOGLE
    : undefined;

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
    void refreshLocationAccess();
  }

  async function handleConfirmLocationPermission() {
    setIsLocationReasonVisible(false);
    await requestPermissionAndLocate();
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
            pinColor={colors.mapCurrentMarker}
          />
        ) : null}
        {selectedCoordinate ? (
          <Marker
            testID="selected-location-marker"
            coordinate={selectedCoordinate}
            pinColor={colors.mapSelectedMarker}
          />
        ) : null}
      </MapView>
      {locationState.status === 'permissionRequired' ? (
        <Pressable
          testID="map-request-location-button"
          style={[
            styles.recenterButton,
            { bottom: insets.bottom + spacing.lg },
          ]}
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
          style={[
            styles.recenterButton,
            { bottom: insets.bottom + spacing.lg },
          ]}
          onPress={handleRecenter}
          accessibilityRole="button"
          accessibilityLabel="現在地に戻る"
        >
          <MapIcon ios="location.fill" android="my_location" />
          <Text style={styles.recenterLabel}>現在地に戻る</Text>
        </Pressable>
      ) : null}
      <LocationStatusPanel
        locationState={locationState}
        onRetry={() => void refreshLocationAccess()}
        onRequestPermission={() => setIsLocationReasonVisible(true)}
        onOpenAppSettings={() => void openAppSettings()}
        onOpenLocationSettings={() => void openLocationSettings()}
      />
      <LocationReasonModal
        visible={isLocationReasonVisible}
        onCancel={() => setIsLocationReasonVisible(false)}
        onConfirm={() => void handleConfirmLocationPermission()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  recenterButton: {
    position: 'absolute',
    right: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.secondaryButtonBackground,
    borderWidth: 1,
    borderColor: colors.secondaryButtonBorder,
  },
  recenterLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.secondaryButtonText,
  },
});
