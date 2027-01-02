import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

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
