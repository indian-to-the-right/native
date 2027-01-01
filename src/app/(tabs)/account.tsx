import { Link } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  type AccountService,
  accountService as defaultAccountService,
} from '@/account';
import { ApiError } from '@/api/errors';
import type { Account } from '@/api/generated/types';
import { useAuth } from '@/auth/AuthProvider';
import { validateDisplayName } from '@/auth/validation';
import { ScreenBody } from '@/components/ScreenBody';

type DisplayNameErrors = {
  display_name?: string;
  form?: string;
};

function formatAccountError(error: unknown, fallbackMessage: string): string {
  if (error instanceof ApiError) {
    if (error.retryAfterSeconds) {
      return `${error.retryAfterSeconds}秒後に再度お試しください。`;
    }
    return error.message;
  }
  return fallbackMessage;
}

type AccountScreenProps = {
  accountService?: AccountService;
};

export default function AccountScreen({
  accountService = defaultAccountService,
}: AccountScreenProps = {}) {
  const { status, logout } = useAuth();
  const [account, setAccount] = useState<Account | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [displayNameErrors, setDisplayNameErrors] = useState<DisplayNameErrors>(
    {},
  );
  const [accountLoadError, setAccountLoadError] = useState<string | null>(null);
  const [isLoadingAccount, setIsLoadingAccount] = useState(false);
  const [isEditingDisplayName, setIsEditingDisplayName] = useState(false);
  const [isSavingDisplayName, setIsSavingDisplayName] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const accountRequestId = useRef(0);
  const displayNameSavingRef = useRef(false);
  const logoutInFlightRef = useRef(false);
  const authStatusRef = useRef(status);
  authStatusRef.current = status;

  const loadAccount = useCallback(async () => {
    const request = accountRequestId.current + 1;
    accountRequestId.current = request;
    setIsLoadingAccount(true);
    setAccountLoadError(null);
    setDisplayNameErrors({});
    try {
      const loadedAccount = await accountService.getMyAccount();
      if (accountRequestId.current !== request) {
        return;
      }
      setAccount(loadedAccount);
      setDisplayName(loadedAccount.display_name);
    } catch (error) {
      if (accountRequestId.current !== request) {
        return;
      }
      setAccount(null);
      setDisplayName('');
      setAccountLoadError(
        formatAccountError(error, '本人情報の読み込みに失敗しました。'),
      );
    } finally {
      if (accountRequestId.current === request) {
        setIsLoadingAccount(false);
      }
    }
  }, [accountService]);

  useEffect(() => {
    if (status !== 'signedIn') {
      accountRequestId.current += 1;
      setAccount(null);
      setDisplayName('');
      setDisplayNameErrors({});
      setAccountLoadError(null);
      setIsLoadingAccount(false);
      setIsEditingDisplayName(false);
      setIsSavingDisplayName(false);
      setIsLoggingOut(false);
      displayNameSavingRef.current = false;
      logoutInFlightRef.current = false;
      return;
    }
    void loadAccount();
    return () => {
      accountRequestId.current += 1;
    };
  }, [loadAccount, status]);

  function openDisplayNameDialog() {
    if (!account) {
      return;
    }
    setDisplayName(account.display_name);
    setDisplayNameErrors({});
    setIsEditingDisplayName(true);
  }

  function closeDisplayNameDialog() {
    if (displayNameSavingRef.current) {
      return;
    }
    if (account) {
      setDisplayName(account.display_name);
    }
    setDisplayNameErrors({});
    setIsEditingDisplayName(false);
  }

  async function handleSaveDisplayName() {
    if (displayNameSavingRef.current) {
      return;
    }
    const validationError = validateDisplayName(displayName);
    if (validationError) {
      setDisplayNameErrors({ display_name: validationError });
      return;
    }
    setDisplayNameErrors({});
    displayNameSavingRef.current = true;
    setIsSavingDisplayName(true);
    const request = accountRequestId.current + 1;
    accountRequestId.current = request;
    try {
      const updatedAccount = await accountService.updateMyAccount({
        display_name: displayName.trim(),
      });
      if (
        accountRequestId.current !== request ||
        authStatusRef.current !== 'signedIn'
      ) {
        return;
      }
      setAccount(updatedAccount);
      setDisplayName(updatedAccount.display_name);
      setIsEditingDisplayName(false);
    } catch (error) {
      if (accountRequestId.current !== request) {
        return;
      }
      if (error instanceof ApiError) {
        const nextErrors: DisplayNameErrors = {};
        for (const issue of error.issues ?? []) {
          if (issue.field === 'display_name') {
            nextErrors.display_name = issue.message;
          } else if (!nextErrors.form) {
            nextErrors.form = issue.message;
          }
        }
        if (!nextErrors.display_name && !nextErrors.form) {
          nextErrors.form = formatAccountError(
            error,
            '表示名の保存に失敗しました。',
          );
        }
        setDisplayNameErrors(nextErrors);
      } else {
        setDisplayNameErrors({ form: '表示名の保存に失敗しました。' });
      }
    } finally {
      displayNameSavingRef.current = false;
      setIsSavingDisplayName(false);
    }
  }

  async function handleLogout() {
    if (logoutInFlightRef.current) {
      return;
    }
    logoutInFlightRef.current = true;
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      logoutInFlightRef.current = false;
      setIsLoggingOut(false);
    }
  }

  return (
    <ScreenBody>
      {status === 'loading' ? <ActivityIndicator /> : null}
      {status === 'signedOut' ? (
        <View style={styles.section}>
          <Text testID="account-signed-out" style={styles.description}>
            ログインしていません。
          </Text>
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
      {status === 'signedIn' ? (
        <View testID="account-signed-in" style={styles.section}>
          {isLoadingAccount && !account ? <ActivityIndicator /> : null}
          {accountLoadError ? (
            <>
              <Text testID="account-load-error" style={styles.error}>
                {accountLoadError}
              </Text>
              <Pressable
                testID="account-reload"
                style={styles.link}
                onPress={() => void loadAccount()}
                accessibilityRole="button"
                accessibilityLabel="本人情報を再読み込みする"
              >
                <Text style={styles.linkLabel}>再読み込み</Text>
              </Pressable>
            </>
          ) : null}
          {account ? (
            <>
              <View style={styles.accountCard}>
                <Pressable
                  testID="account-display-name"
                  onPress={openDisplayNameDialog}
                  accessibilityRole="button"
                  accessibilityLabel="表示名を変更"
                  style={styles.nameRow}
                >
                  <Text testID="account-display-name-text" style={styles.name}>
                    {account.display_name}
                  </Text>
                  <Text style={styles.editIcon}>✎</Text>
                </Pressable>
                <Text testID="account-handle" style={styles.description}>
                  @{account.handle}
                </Text>
                <Text testID="account-email" style={styles.description}>
                  {account.email}
                </Text>
              </View>
              <View style={styles.menu}>
                <Link href="/friends" asChild>
                  <Pressable
                    testID="account-friends-link"
                    style={styles.row}
                    accessibilityRole="link"
                  >
                    <Text style={styles.rowLabel}>友だち管理</Text>
                    <Text style={styles.chevron}>›</Text>
                  </Pressable>
                </Link>
              </View>
              <View style={styles.menu}>
                <Pressable
                  testID="account-logout"
                  style={styles.row}
                  onPress={handleLogout}
                  disabled={isLoggingOut}
                  accessibilityRole="button"
                  accessibilityLabel="ログアウトする"
                >
                  <Text style={styles.rowLabel}>ログアウト</Text>
                  {isLoggingOut ? <ActivityIndicator color="#0f172a" /> : null}
                </Pressable>
                <Link href="/delete-account" asChild>
                  <Pressable
                    testID="account-delete-link"
                    style={StyleSheet.flatten([styles.row, styles.rowLast])}
                    accessibilityRole="link"
                    accessibilityLabel="退会する"
                  >
                    <Text style={styles.dangerLabel}>退会する</Text>
                  </Pressable>
                </Link>
              </View>
            </>
          ) : null}
        </View>
      ) : null}
      <Modal
        visible={isEditingDisplayName}
        transparent
        animationType="fade"
        onRequestClose={closeDisplayNameDialog}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View testID="account-display-name-dialog" style={styles.modalCard}>
            <Text style={styles.modalTitle}>表示名を変更</Text>
            <TextInput
              testID="account-display-name-input"
              style={styles.input}
              value={displayName}
              onChangeText={setDisplayName}
              onSubmitEditing={handleSaveDisplayName}
              returnKeyType="done"
              autoCapitalize="none"
              accessibilityLabel="表示名"
            />
            {displayNameErrors.display_name ? (
              <Text style={styles.error}>{displayNameErrors.display_name}</Text>
            ) : null}
            {displayNameErrors.form ? (
              <Text style={styles.error}>{displayNameErrors.form}</Text>
            ) : null}
            <View style={styles.modalActions}>
              <Pressable
                testID="account-display-name-cancel"
                style={styles.cancelButton}
                onPress={closeDisplayNameDialog}
                disabled={isSavingDisplayName}
                accessibilityRole="button"
                accessibilityLabel="表示名の変更をキャンセルする"
              >
                <Text style={styles.cancelLabel}>キャンセル</Text>
              </Pressable>
              <Pressable
                testID="account-display-name-save"
                style={styles.saveButton}
                onPress={handleSaveDisplayName}
                disabled={isSavingDisplayName}
                accessibilityRole="button"
                accessibilityLabel="表示名を保存する"
              >
                {isSavingDisplayName ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.saveLabel}>保存</Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScreenBody>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 16,
  },
  accountCard: {
    gap: 4,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'flex-start',
  },
  name: {
    fontSize: 22,
    fontWeight: '700',
    color: '#0f172a',
  },
  editIcon: {
    fontSize: 16,
    color: '#64748b',
  },
  description: {
    fontSize: 15,
    color: '#475569',
  },
  input: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    fontSize: 16,
    color: '#0f172a',
  },
  menu: {
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e2e8f0',
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  rowLabel: {
    fontSize: 16,
    color: '#0f172a',
  },
  dangerLabel: {
    fontSize: 16,
    color: '#b91c1c',
  },
  chevron: {
    fontSize: 20,
    color: '#94a3b8',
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
  error: {
    fontSize: 13,
    color: '#b91c1c',
  },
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
  saveButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: 10,
    backgroundColor: '#0f172a',
  },
  saveLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
  },
});
