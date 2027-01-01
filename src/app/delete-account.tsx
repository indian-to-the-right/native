import { Link, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { type AccountService, accountService } from '@/account';
import { ApiError } from '@/api/errors';
import { useAuth } from '@/auth/AuthProvider';
import { ScreenBody } from '@/components/ScreenBody';

function deleteErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.retryAfterSeconds) {
      return `${error.retryAfterSeconds}秒後に再度お試しください。`;
    }
    return error.message;
  }
  return '退会に失敗しました。';
}

type DeleteAccountScreenProps = {
  service?: AccountService;
};

export default function DeleteAccountScreen({
  service = accountService,
}: DeleteAccountScreenProps = {}) {
  const { status } = useAuth();
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isDeletingRef = useRef(false);

  async function handleDelete() {
    if (isDeletingRef.current) {
      return;
    }
    isDeletingRef.current = true;
    setError(null);
    setIsDeleting(true);
    try {
      await service.deleteMyAccount();
      setIsCompleted(true);
      router.dismissTo('/account');
    } catch (caught) {
      setError(deleteErrorMessage(caught));
    } finally {
      isDeletingRef.current = false;
      setIsDeleting(false);
    }
  }

  function handleCancel() {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/account');
  }

  return (
    <ScreenBody>
      {status === 'loading' ? <ActivityIndicator /> : null}
      {status === 'signedOut' && !isDeleting && !isCompleted ? (
        <View style={styles.section}>
          <Text style={styles.description}>
            退会できるアカウントがありません。
          </Text>
          <Link href="/account" asChild>
            <Pressable style={styles.cancelButton} accessibilityRole="link">
              <Text style={styles.cancelLabel}>アカウント画面へ戻る</Text>
            </Pressable>
          </Link>
        </View>
      ) : null}
      {status === 'signedOut' && (isDeleting || isCompleted) ? (
        <ActivityIndicator />
      ) : null}
      {status === 'signedIn' ? (
        <View style={styles.section}>
          <Text testID="delete-account-heading" style={styles.heading}>
            退会の確認
          </Text>
          <View style={styles.notice}>
            <Text style={styles.noticeItem}>
              すべての端末からログアウトされます
            </Text>
            <Text style={styles.noticeItem}>
              投稿、写真、走行記録、友だち関係、友だち申請が削除されます
            </Text>
            <Text style={styles.noticeItem}>元に戻せません</Text>
          </View>
          {error ? (
            <Text testID="delete-account-error" style={styles.error}>
              {error}
            </Text>
          ) : null}
          <Pressable
            testID="delete-account-confirm"
            style={styles.deleteButton}
            onPress={handleDelete}
            disabled={isDeleting}
            accessibilityRole="button"
            accessibilityLabel="退会を確定する"
          >
            {isDeleting ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.deleteLabel}>退会する</Text>
            )}
          </Pressable>
          <Pressable
            testID="delete-account-cancel"
            style={styles.cancelButton}
            onPress={handleCancel}
            disabled={isDeleting}
            accessibilityRole="button"
            accessibilityLabel="退会をキャンセルする"
          >
            <Text style={styles.cancelLabel}>キャンセル</Text>
          </Pressable>
        </View>
      ) : null}
    </ScreenBody>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 16,
  },
  heading: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0f172a',
  },
  description: {
    fontSize: 15,
    color: '#475569',
  },
  notice: {
    gap: 8,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fecaca',
    backgroundColor: '#fff7f7',
  },
  noticeItem: {
    fontSize: 15,
    color: '#7f1d1d',
  },
  error: {
    fontSize: 13,
    color: '#b91c1c',
  },
  deleteButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: 10,
    backgroundColor: '#b91c1c',
  },
  deleteLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  cancelButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  cancelLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0f172a',
  },
});
