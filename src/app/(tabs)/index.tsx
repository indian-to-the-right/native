import { StyleSheet, Text, View } from 'react-native';

import { ScreenBody } from '@/components/ScreenBody';

export default function MapScreen() {
  return (
    <ScreenBody>
      <View style={styles.mapPlaceholder}>
        <Text style={styles.mapPlaceholderText}>地図</Text>
      </View>
    </ScreenBody>
  );
}

const styles = StyleSheet.create({
  mapPlaceholder: {
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#e2e8f0',
  },
  mapPlaceholderText: {
    fontSize: 14,
    color: '#475569',
  },
});
