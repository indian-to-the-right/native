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
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  type AccountService,
  accountService as defaultAccountService,
} from '@/account';
import type { ApiError } from '@/api/errors';
import { useAuth } from '@/auth/AuthProvider';
import { validateDisplayName } from '@/auth/validation';
import { ScreenBody } from '@/components/ScreenBody';
import { colors, fontSize, radius, spacing } from '@/theme';

type DisplayNameErrors = {
  display_name?: string;
  form?: string;
};

function formatApiError(error: ApiError): string {
  if (error.reason === 'http' && error.retryAfterSeconds) {
    return `${error.retryAfterSeconds}秒後に再度お試しください。`;
  }
  return error.message;
}

type AccountScreenProps = {
  accountService?: AccountService;
};

export default function AccountScreen({
  accountService = defaultAccountService,
}: AccountScreenProps = {}) {
  const { status, account, logout } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [displayNameErrors, setDisplayNameErrors] = useState<DisplayNameErrors>(
    {},
  );
  const [accountLoadError, setAccountLoadError] = useState<string | undefined>(
    undefined,
  );
  const [logoutError, setLogoutError] = useState<string | undefined>(undefined);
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
    setAccountLoadError(undefined);
    setDisplayNameErrors({});
    const result = await accountService.getMyAccount();
    if (accountRequestId.current !== request) {
      return;
    }
    setIsLoadingAccount(false);
    if (result.isOk()) {
      setDisplayName(result.value.display_name);
      return;
    }
    setAccountLoadError(formatApiError(result.error));
  }, [accountService]);

  useEffect(() => {
    if (status !== 'signedIn') {
      accountRequestId.current += 1;
      setDisplayName('');
      setDisplayNameErrors({});
      setAccountLoadError(undefined);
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
    const result = await accountService.updateMyAccount({
      display_name: displayName.trim(),
    });
    displayNameSavingRef.current = false;
    setIsSavingDisplayName(false);
    if (
      accountRequestId.current !== request ||
      authStatusRef.current !== 'signedIn'
    ) {
      return;
    }
    if (result.isOk()) {
      setDisplayName(result.value.display_name);
      setIsEditingDisplayName(false);
      return;
    }
    const error = result.error;
    if (error.reason === 'http') {
      const nextErrors: DisplayNameErrors = {};
      for (const issue of error.issues ?? []) {
        if (issue.field === 'display_name') {
          nextErrors.display_name = issue.message;
        } else if (!nextErrors.form) {
          nextErrors.form = issue.message;
        }
      }
      if (!nextErrors.display_name && !nextErrors.form) {
        nextErrors.form = formatApiError(error);
      }
      setDisplayNameErrors(nextErrors);
      return;
    }
    setDisplayNameErrors({ form: error.message });
  }

  async function handleLogout() {
    if (logoutInFlightRef.current) {
      return;
    }
    setLogoutError(undefined);
    logoutInFlightRef.current = true;
    setIsLoggingOut(true);
    const result = await logout();
    logoutInFlightRef.current = false;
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
    <SafeAreaView
      style={styles.container}
      edges={Platform.OS === 'android' ? ['top'] : []}
    >
      <ScreenBody>
        {status === 'loading' ? <ActivityIndicator /> : null}
        {logoutError ? <Text style={styles.error}>{logoutError}</Text> : null}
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
            ) : null}
            <View style={styles.menu}>
              <Link href="/friends" asChild>
                <Pressable
                  testID="account-friends-link"
                  style={StyleSheet.flatten([styles.row, styles.rowLast])}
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
                {isLoggingOut ? (
                  <ActivityIndicator color={colors.text} />
                ) : null}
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
                <Text style={styles.error}>
                  {displayNameErrors.display_name}
                </Text>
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
                    <ActivityIndicator color={colors.primaryButtonText} />
                  ) : (
                    <Text style={styles.saveLabel}>保存</Text>
                  )}
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </ScreenBody>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  section: {
    gap: spacing.lg,
  },
  accountCard: {
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
  },
  name: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    color: colors.text,
  },
  editIcon: {
    fontSize: fontSize.base,
    color: colors.textSubtle,
  },
  description: {
    fontSize: fontSize.sm,
    color: colors.textMuted,
  },
  input: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    fontSize: fontSize.base,
    color: colors.text,
  },
  menu: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingHorizontal: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  rowLabel: {
    fontSize: fontSize.base,
    color: colors.text,
  },
  dangerLabel: {
    fontSize: fontSize.base,
    color: colors.danger,
  },
  chevron: {
    fontSize: 20,
    color: colors.textSubtle,
  },
  link: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  linkLabel: {
    fontSize: fontSize.base,
    fontWeight: '600',
    color: colors.text,
  },
  error: {
    fontSize: fontSize.xxs,
    color: colors.danger,
  },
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
  saveButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primaryButtonBackground,
  },
  saveLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    color: colors.primaryButtonText,
  },
});
