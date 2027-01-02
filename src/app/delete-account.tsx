import { Link, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  type AccountService,
  accountService as defaultAccountService,
} from '@/account';
import type { ApiError } from '@/api/errors';
import { useAuth } from '@/auth/AuthProvider';
import { ScreenBody } from '@/components/ScreenBody';

function formatDeleteAccountError(error: ApiError): string {
  if (error.reason === 'http' && error.retryAfterSeconds) {
    return `${error.retryAfterSeconds}秒後に再度お試しください。`;
  }
  return error.message;
}

type DeleteAccountScreenProps = {
  accountService?: AccountService;
};

export default function DeleteAccountScreen({
  accountService = defaultAccountService,
}: DeleteAccountScreenProps = {}) {
  const { status } = useAuth();
  const router = useRouter();
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [isDeleteCompleted, setIsDeleteCompleted] = useState(false);
  const [deleteError, setDeleteError] = useState<string | undefined>(undefined);
  const [localCleanupNotice, setLocalCleanupNotice] = useState<
    string | undefined
  >(undefined);
  const deleteInFlightRef = useRef(false);

  async function handleDeleteAccount() {
    if (deleteInFlightRef.current) {
      return;
    }
    deleteInFlightRef.current = true;
    setDeleteError(undefined);
    setLocalCleanupNotice(undefined);
    setIsDeletingAccount(true);
    const result = await accountService.deleteMyAccount();
    deleteInFlightRef.current = false;
    setIsDeletingAccount(false);

    if (result.isErr()) {
      setDeleteError(formatDeleteAccountError(result.error));
      return;
    }
    setIsDeleteCompleted(true);
    if (result.value.status === 'deletedWithLocalCleanupError') {
      setLocalCleanupNotice(
        '退会は完了しましたが、端末のログイン情報の削除に失敗しました。',
      );
      return;
    }
    router.dismissTo('/account');
  }

  function handleCancelDelete() {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/account');
  }

  return (
    <ScreenBody>
      {status === 'loading' ? <ActivityIndicator /> : null}
      {localCleanupNotice ? (
        <View style={styles.section}>
          <Text
            testID="delete-account-local-cleanup-error"
            style={styles.error}
          >
            {localCleanupNotice}
          </Text>
          <Link href="/account" asChild>
            <Pressable style={styles.cancelButton} accessibilityRole="link">
              <Text style={styles.cancelLabel}>アカウント画面へ戻る</Text>
            </Pressable>
          </Link>
        </View>
      ) : null}
      {status === 'signedOut' &&
      !isDeletingAccount &&
      !isDeleteCompleted &&
      !localCleanupNotice ? (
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
      {status === 'signedOut' &&
      (isDeletingAccount || isDeleteCompleted) &&
      !localCleanupNotice ? (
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
          {deleteError ? (
            <Text testID="delete-account-error" style={styles.error}>
              {deleteError}
            </Text>
          ) : null}
          <Pressable
            testID="delete-account-confirm"
            style={styles.deleteButton}
            onPress={handleDeleteAccount}
            disabled={isDeletingAccount}
            accessibilityRole="button"
            accessibilityLabel="退会を確定する"
          >
            {isDeletingAccount ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.deleteLabel}>退会する</Text>
            )}
          </Pressable>
          <Pressable
            testID="delete-account-cancel"
            style={styles.cancelButton}
            onPress={handleCancelDelete}
            disabled={isDeletingAccount}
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
