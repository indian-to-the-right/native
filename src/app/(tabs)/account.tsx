import { Link } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { ScreenBody } from '@/components/ScreenBody';

export default function AccountScreen() {
  const { status, account, logout } = useAuth();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | undefined>(undefined);

  async function handleLogout() {
    setLogoutError(undefined);
    setIsLoggingOut(true);
    const result = await logout();
    setIsLoggingOut(false);
    if (result.isErr()) {
      setLogoutError(
        result.error.reason === 'logoutIncomplete'
          ? 'ログアウトを完了できませんでした。通信環境を確認して再度お試しください。'
          : '端末のログイン情報の削除に失敗しました。',
      );
    }
  }

  return (
    <ScreenBody>
      {status === 'loading' ? <ActivityIndicator /> : null}
      {logoutError ? <Text style={styles.error}>{logoutError}</Text> : null}
      {status === 'signedOut' ? (
        <View style={styles.section}>
          <Text style={styles.description}>ログインしていません。</Text>
          <Link href="/login" asChild>
            <Pressable style={styles.link} accessibilityRole="link">
              <Text style={styles.linkLabel}>ログイン</Text>
            </Pressable>
          </Link>
          <Link href="/register" asChild>
            <Pressable style={styles.link} accessibilityRole="link">
              <Text style={styles.linkLabel}>新規登録</Text>
            </Pressable>
          </Link>
        </View>
      ) : null}
      {status === 'signedIn' && account ? (
        <View style={styles.section}>
          <Text style={styles.name}>{account.display_name}</Text>
          <Text style={styles.description}>@{account.handle}</Text>
          <Text style={styles.description}>{account.email}</Text>
          <Pressable
            style={styles.logoutButton}
            onPress={handleLogout}
            disabled={isLoggingOut}
            accessibilityRole="button"
            accessibilityLabel="ログアウトする"
          >
            {isLoggingOut ? (
              <ActivityIndicator color="#b91c1c" />
            ) : (
              <Text style={styles.logoutLabel}>ログアウト</Text>
            )}
          </Pressable>
        </View>
      ) : null}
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
  section: {
    gap: 8,
  },
  name: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0f172a',
  },
  description: {
    fontSize: 15,
    color: '#475569',
  },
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
  logoutButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    marginTop: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fecaca',
    backgroundColor: '#fff7f7',
  },
  logoutLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#b91c1c',
  },
  error: {
    fontSize: 13,
    color: '#b91c1c',
  },
});
