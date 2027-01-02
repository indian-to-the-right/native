import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, {
  type MapPressEvent,
  type MapViewProps,
  Marker,
  Polyline,
  PROVIDER_GOOGLE,
} from 'react-native-maps';

import { useAuth } from '@/auth/AuthProvider';
import { LocationReasonModal } from '@/components/map/LocationReasonModal';
import { LocationStatusPanel } from '@/components/map/LocationStatusPanel';
import { MapIcon } from '@/components/map/MapIcon';
import { RoutePlanner, type RoutePreview } from '@/components/map/RoutePlanner';
import {
  type Coordinate,
  expoLocationService,
  type LocationService,
} from '@/location/location-service';
import { useCurrentLocation } from '@/location/use-current-location';

const DEFAULT_MAP_REGION = {
  latitude: 36.2048,
  longitude: 138.2529,
  latitudeDelta: 8,
  longitudeDelta: 8,
};

type MapScreenProps = {
  locationService?: LocationService;
  canPlanRoute?: boolean;
  onLogin?: () => void;
};

export function MapScreen({
  locationService = expoLocationService,
  canPlanRoute = false,
  onLogin,
}: MapScreenProps = {}) {
  const mapRef = useRef<MapView>(null);
  const [selectedCoordinate, setSelectedCoordinate] =
    useState<Coordinate | null>(null);
  const [preview, setPreview] = useState<RoutePreview | null>(null);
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

  function handlePreviewChange(next: RoutePreview | null) {
    setPreview(next);
    if (next?.points) {
      mapRef.current?.fitToCoordinates(next.points, {
        edgePadding: { top: 245, right: 42, bottom: 80, left: 42 },
        animated: true,
      });
    } else if (next) {
      mapRef.current?.animateToRegion(
        {
          ...next.destination.location,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        },
        350,
      );
    }
  }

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
        {preview ? (
          <Marker
            coordinate={preview.destination.location}
            title={preview.destination.name}
            pinColor="#dc2626"
          />
        ) : null}
        {preview?.stopover ? (
          <Marker
            coordinate={preview.stopover.location}
            title={preview.stopover.name}
            pinColor="#ca8a04"
          />
        ) : null}
        {preview?.points ? (
          <Polyline
            coordinates={preview.points}
            strokeColor="#2563eb"
            strokeWidth={5}
          />
        ) : null}
      </MapView>
      {isGoogleMapsConfigured && canPlanRoute ? (
        <RoutePlanner
          origin={locationState.coordinate}
          preview={preview}
          onPreviewChange={handlePreviewChange}
        />
      ) : isGoogleMapsConfigured && onLogin ? (
        <Pressable
          accessibilityRole="button"
          onPress={onLogin}
          style={styles.loginButton}
        >
          <Text style={styles.recenterLabel}>目的地検索にはログイン</Text>
        </Pressable>
      ) : null}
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

export default function HomeMap() {
  const { account, status } = useAuth();
  return (
    <MapScreen
      key={account?.id ?? 'guest'}
      canPlanRoute={status === 'signedIn'}
      onLogin={status === 'signedOut' ? () => router.push('/login') : undefined}
    />
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loginButton: {
    position: 'absolute',
    top: 12,
    left: 12,
    padding: 12,
    backgroundColor: '#fff',
    borderRadius: 10,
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
});
