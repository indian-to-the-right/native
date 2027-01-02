import type { PropsWithChildren } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { spacing } from '@/theme';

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
    gap: spacing.lg,
    padding: spacing.xxl,
  },
});
