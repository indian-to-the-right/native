import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';

import { ScreenBody } from '@/components/ScreenBody';

export default function AccountScreen() {
  return (
    <ScreenBody>
      <Link href="/friends" asChild>
        <Pressable style={styles.link} accessibilityRole="link">
          <Text style={styles.linkLabel}>友だち管理</Text>
          <Text style={styles.linkHint}>友だちの検索・申請・承認</Text>
        </Pressable>
      </Link>
    </ScreenBody>
  );
}

const styles = StyleSheet.create({
  link: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  linkLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
  },
  linkHint: {
    marginTop: 4,
    fontSize: 13,
    color: '#64748b',
  },
});
