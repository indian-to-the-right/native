import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MapIcon } from '@/components/map/MapIcon';
import type { CurrentLocationState } from '@/location/location-service';
import { colors, fontSize, radius, spacing } from '@/theme';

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
  const insets = useSafeAreaInsets();
  const panelStyle = [styles.statusPanel, { top: insets.top + spacing.lg }];

  if (locationState.status === 'locating') {
    return (
      <View testID="location-status-locating" style={panelStyle}>
        <View style={styles.statusRow}>
          <ActivityIndicator color={colors.text} />
          <Text style={styles.statusText}>現在地を取得中</Text>
        </View>
      </View>
    );
  }

  if (locationState.status === 'unavailable') {
    return (
      <View testID="location-status-unavailable" style={panelStyle}>
        <View style={styles.statusRow}>
          <MapIcon
            ios="exclamationmark.circle.fill"
            android="error"
            color={colors.danger}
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
      <View testID="location-status-denied" style={panelStyle}>
        <View style={styles.statusRow}>
          <MapIcon
            ios="exclamationmark.triangle.fill"
            android="warning"
            color={colors.danger}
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
      <View testID="location-status-services-disabled" style={panelStyle}>
        <View style={styles.statusRow}>
          <MapIcon
            ios="exclamationmark.triangle.fill"
            android="warning"
            color={colors.danger}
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
    left: spacing.lg,
    right: spacing.lg,
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  statusText: {
    fontSize: fontSize.xs,
    color: colors.text,
  },
  statusActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  statusActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.secondaryButtonBorder,
    backgroundColor: colors.secondaryButtonBackground,
  },
  statusActionLabel: {
    fontSize: fontSize.xs,
    fontWeight: '600',
    color: colors.secondaryButtonText,
  },
});
