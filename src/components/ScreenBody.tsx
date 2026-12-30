import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

export function ScreenBody({ children }: PropsWithChildren) {
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    gap: 16,
    padding: 24,
  },
});
