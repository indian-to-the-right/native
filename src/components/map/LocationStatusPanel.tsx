import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { MapIcon } from '@/components/map/MapIcon';
import type { CurrentLocationState } from '@/location/location-service';

type LocationStatusPanelProps = {
  locationState: CurrentLocationState;
  onRetry: () => void;
  onRequestPermission: () => void;
  onOpenAppSettings: () => void;
  onOpenLocationSettings: () => void;
};

export function LocationStatusPanel({
  locationState,
  onRetry,
  onRequestPermission,
  onOpenAppSettings,
  onOpenLocationSettings,
}: LocationStatusPanelProps) {
  if (locationState.status === 'locating') {
    return (
      <View testID="location-status-locating" style={styles.statusPanel}>
        <View style={styles.statusRow}>
          <ActivityIndicator color="#0f172a" />
          <Text style={styles.statusText}>現在地を取得中</Text>
        </View>
      </View>
    );
  }

  if (locationState.status === 'unavailable') {
    return (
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
            onPress={onRetry}
            accessibilityRole="button"
            accessibilityLabel="現在地を再試行する"
          >
            <MapIcon ios="arrow.clockwise" android="refresh" />
            <Text style={styles.statusActionLabel}>再試行</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (locationState.status === 'permissionDenied') {
    return (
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
          {locationState.canAskAgain ? (
            <Pressable
              testID="location-request-again-button"
              style={styles.statusActionButton}
              onPress={onRequestPermission}
              accessibilityRole="button"
              accessibilityLabel="位置情報の許可を求める"
            >
              <MapIcon ios="location.fill" android="my_location" />
              <Text style={styles.statusActionLabel}>許可を求める</Text>
            </Pressable>
          ) : (
            <>
              <Pressable
                testID="location-open-settings-button"
                style={styles.statusActionButton}
                onPress={onOpenAppSettings}
                accessibilityRole="button"
                accessibilityLabel="設定を開く"
              >
                <MapIcon ios="gearshape" android="settings" />
                <Text style={styles.statusActionLabel}>設定を開く</Text>
              </Pressable>
              <Pressable
                testID="location-retry-button"
                style={styles.statusActionButton}
                onPress={onRetry}
                accessibilityRole="button"
                accessibilityLabel="現在地を再試行する"
              >
                <MapIcon ios="arrow.clockwise" android="refresh" />
                <Text style={styles.statusActionLabel}>再試行</Text>
              </Pressable>
            </>
          )}
        </View>
      </View>
    );
  }

  if (locationState.status === 'servicesDisabled') {
    return (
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
            onPress={onOpenLocationSettings}
            accessibilityRole="button"
            accessibilityLabel="位置情報の設定を開く"
          >
            <MapIcon ios="gearshape" android="settings" />
            <Text style={styles.statusActionLabel}>設定を開く</Text>
          </Pressable>
          <Pressable
            testID="location-retry-button"
            style={styles.statusActionButton}
            onPress={onRetry}
            accessibilityRole="button"
            accessibilityLabel="現在地を再試行する"
          >
            <MapIcon ios="arrow.clockwise" android="refresh" />
            <Text style={styles.statusActionLabel}>再試行</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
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
});
