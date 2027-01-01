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

import { type AccountService, accountService } from '@/account';
import { ApiError } from '@/api/errors';
import type { Account } from '@/api/generated/types';
import { useAuth } from '@/auth/AuthProvider';
import { validateDisplayName } from '@/auth/validation';
import { ScreenBody } from '@/components/ScreenBody';

type ProfileErrors = {
  display_name?: string;
  form?: string;
};

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.retryAfterSeconds) {
      return `${error.retryAfterSeconds}秒後に再度お試しください。`;
    }
    return error.message;
  }
  return fallback;
}

type AccountScreenProps = {
  service?: AccountService;
};

export default function AccountScreen({
  service = accountService,
}: AccountScreenProps = {}) {
  const { status, logout } = useAuth();
  const [profile, setProfile] = useState<Account | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);
  const [isEditingDisplayName, setIsEditingDisplayName] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | undefined>(undefined);
  const requestId = useRef(0);
  const savingRef = useRef(false);
  const loggingOutRef = useRef(false);
  const statusRef = useRef(status);
  statusRef.current = status;

  const loadProfile = useCallback(async () => {
    const request = requestId.current + 1;
    requestId.current = request;
    setIsLoadingProfile(true);
    setLoadError(null);
    setErrors({});
    try {
      const loaded = await service.getMyAccount();
      if (requestId.current !== request) {
        return;
      }
      setProfile(loaded);
      setDisplayName(loaded.display_name);
    } catch (error) {
      if (requestId.current !== request) {
        return;
      }
      setProfile(null);
      setDisplayName('');
      setLoadError(errorMessage(error, '本人情報の読み込みに失敗しました。'));
    } finally {
      if (requestId.current === request) {
        setIsLoadingProfile(false);
      }
    }
  }, [service]);

  useEffect(() => {
    if (status !== 'signedIn') {
      requestId.current += 1;
      setProfile(null);
      setDisplayName('');
      setErrors({});
      setLoadError(null);
      setIsLoadingProfile(false);
      setIsEditingDisplayName(false);
      setIsSaving(false);
      setIsLoggingOut(false);
      savingRef.current = false;
      loggingOutRef.current = false;
      return;
    }
    void loadProfile();
    return () => {
      requestId.current += 1;
    };
  }, [loadProfile, status]);

  function openDisplayNameDialog() {
    if (!profile) {
      return;
    }
    setDisplayName(profile.display_name);
    setErrors({});
    setIsEditingDisplayName(true);
  }

  function closeDisplayNameDialog() {
    if (savingRef.current) {
      return;
    }
    if (profile) {
      setDisplayName(profile.display_name);
    }
    setErrors({});
    setIsEditingDisplayName(false);
  }

  async function handleSaveDisplayName() {
    if (savingRef.current) {
      return;
    }
    const validationError = validateDisplayName(displayName);
    if (validationError) {
      setErrors({ display_name: validationError });
      return;
    }
    setErrors({});
    savingRef.current = true;
    setIsSaving(true);
    const request = requestId.current + 1;
    requestId.current = request;
    try {
      const updated = await service.updateMyAccount({
        display_name: displayName.trim(),
      });
      if (requestId.current !== request || statusRef.current !== 'signedIn') {
        return;
      }
      setProfile(updated);
      setDisplayName(updated.display_name);
      setIsEditingDisplayName(false);
    } catch (error) {
      if (requestId.current !== request) {
        return;
      }
      if (error instanceof ApiError) {
        const nextErrors: ProfileErrors = {};
        for (const issue of error.issues ?? []) {
          if (issue.field === 'display_name') {
            nextErrors.display_name = issue.message;
          } else if (!nextErrors.form) {
            nextErrors.form = issue.message;
          }
        }
        if (!nextErrors.display_name && !nextErrors.form) {
          nextErrors.form = errorMessage(error, '表示名の保存に失敗しました。');
        }
        setErrors(nextErrors);
      } else {
        setErrors({ form: '表示名の保存に失敗しました。' });
      }
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  async function handleLogout() {
    if (loggingOutRef.current) {
      return;
    }
    setLogoutError(undefined);
    loggingOutRef.current = true;
    setIsLoggingOut(true);
    const result = await logout();
    loggingOutRef.current = false;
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
        <View style={styles.section}>
          {isLoadingProfile && !profile ? <ActivityIndicator /> : null}
          {loadError ? (
            <>
              <Text style={styles.error}>{loadError}</Text>
              <Pressable
                testID="account-reload"
                style={styles.link}
                onPress={() => void loadProfile()}
                accessibilityRole="button"
                accessibilityLabel="本人情報を再読み込みする"
              >
                <Text style={styles.linkLabel}>再読み込み</Text>
              </Pressable>
            </>
          ) : null}
          {profile ? (
            <>
              <View style={styles.profileCard}>
                <Pressable
                  testID="account-display-name"
                  onPress={openDisplayNameDialog}
                  accessibilityRole="button"
                  accessibilityLabel="表示名を変更"
                  style={styles.nameRow}
                >
                  <Text testID="account-display-name-text" style={styles.name}>
                    {profile.display_name}
                  </Text>
                  <Text style={styles.editIcon}>✎</Text>
                </Pressable>
                <Text testID="account-handle" style={styles.description}>
                  @{profile.handle}
                </Text>
                <Text testID="account-email" style={styles.description}>
                  {profile.email}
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
          <View testID="profile-edit-dialog" style={styles.modalCard}>
            <Text style={styles.modalTitle}>表示名を変更</Text>
            <TextInput
              testID="profile-edit-input"
              style={styles.input}
              value={displayName}
              onChangeText={setDisplayName}
              onSubmitEditing={handleSaveDisplayName}
              returnKeyType="done"
              autoCapitalize="none"
              accessibilityLabel="表示名"
            />
            {errors.display_name ? (
              <Text style={styles.error}>{errors.display_name}</Text>
            ) : null}
            {errors.form ? (
              <Text style={styles.error}>{errors.form}</Text>
            ) : null}
            <View style={styles.modalActions}>
              <Pressable
                testID="profile-edit-cancel"
                style={styles.cancelButton}
                onPress={closeDisplayNameDialog}
                disabled={isSaving}
                accessibilityRole="button"
                accessibilityLabel="表示名の変更をキャンセルする"
              >
                <Text style={styles.cancelLabel}>キャンセル</Text>
              </Pressable>
              <Pressable
                testID="profile-edit-save"
                style={styles.saveButton}
                onPress={handleSaveDisplayName}
                disabled={isSaving}
                accessibilityRole="button"
                accessibilityLabel="表示名を保存する"
              >
                {isSaving ? (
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
  profileCard: {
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
