import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fontSize, radius, spacing } from '@/theme';

type LocationReasonModalProps = {
  visible: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function LocationReasonModal({
  visible,
  onCancel,
  onConfirm,
}: LocationReasonModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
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
              onPress={onCancel}
              accessibilityRole="button"
              accessibilityLabel="位置情報の利用をキャンセルする"
            >
              <Text style={styles.cancelLabel}>キャンセル</Text>
            </Pressable>
            <Pressable
              testID="location-reason-confirm"
              style={styles.confirmButton}
              onPress={onConfirm}
              accessibilityRole="button"
              accessibilityLabel="位置情報の利用を許可する"
            >
              <Text style={styles.confirmLabel}>許可する</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.xxl,
    backgroundColor: colors.modalOverlay,
  },
  modalCard: {
    gap: spacing.md,
    padding: spacing.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
  },
  modalTitle: {
    fontSize: fontSize.md,
    fontWeight: '700',
    color: colors.text,
  },
  modalBody: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  cancelButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.secondaryButtonBorder,
    backgroundColor: colors.secondaryButtonBackground,
  },
  cancelLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.secondaryButtonText,
  },
  confirmButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primaryButtonBackground,
  },
  confirmLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.primaryButtonText,
  },
});
