import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
} from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { validateRegisterInput } from '@/auth/validation';
import { ScreenBody } from '@/components/ScreenBody';
import { colors, fontSize, radius, spacing } from '@/theme';

type FormErrors = {
  email?: string;
  password?: string;
  handle?: string;
  display_name?: string;
  form?: string;
};

export default function RegisterScreen() {
  const router = useRouter();
  const { register } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit() {
    const validationErrors = validateRegisterInput({
      email,
      password,
      handle,
      display_name: displayName,
    });
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    setIsSubmitting(true);
    const result = await register({
      email: email.trim(),
      password,
      handle,
      display_name: displayName.trim(),
    });
    setIsSubmitting(false);

    if (result.isOk()) {
      router.dismissTo('/account');
      return;
    }

    const error = result.error;
    if (error.reason === 'http') {
      const nextErrors: FormErrors = {};
      for (const issue of error.issues ?? []) {
        if (
          issue.field === 'email' ||
          issue.field === 'password' ||
          issue.field === 'handle' ||
          issue.field === 'display_name'
        ) {
          nextErrors[issue.field] = issue.message;
        }
      }
      if (Object.keys(nextErrors).length === 0) {
        if (error.status === 409) {
          const message =
            error.message ||
            'このメールアドレスまたはユーザー名はすでに使われています。';
          const code = error.code.toLowerCase();
          if (code.includes('email')) {
            nextErrors.email = message;
          } else if (code.includes('handle')) {
            nextErrors.handle = message;
          } else {
            nextErrors.email = message;
            nextErrors.handle = message;
          }
        } else if (error.retryAfterSeconds) {
          nextErrors.form = `${error.retryAfterSeconds}秒後に再度お試しください。`;
        } else {
          nextErrors.form = error.message;
        }
      }
      setErrors(nextErrors);
      return;
    }
    if (error.reason === 'storageSaveFailed') {
      setErrors({ form: '登録に失敗しました。' });
      return;
    }
    setErrors({ form: error.message });
  }

  return (
    <ScreenBody>
      <Text style={styles.heading}>新規登録</Text>
      <TextInput
        testID="register-email"
        style={styles.input}
        placeholder="メールアドレス"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        accessibilityLabel="メールアドレス"
      />
      {errors.email ? <Text style={styles.error}>{errors.email}</Text> : null}
      <TextInput
        testID="register-password"
        style={styles.input}
        placeholder="パスワード（12文字以上）"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoCapitalize="none"
        accessibilityLabel="パスワード"
      />
      {errors.password ? (
        <Text style={styles.error}>{errors.password}</Text>
      ) : null}
      <TextInput
        testID="register-handle"
        style={styles.input}
        placeholder="ユーザー名（英小文字・数字・_）"
        value={handle}
        onChangeText={setHandle}
        autoCapitalize="none"
        accessibilityLabel="ユーザー名"
      />
      {errors.handle ? <Text style={styles.error}>{errors.handle}</Text> : null}
      <TextInput
        testID="register-display-name"
        style={styles.input}
        placeholder="表示名"
        value={displayName}
        onChangeText={setDisplayName}
        accessibilityLabel="表示名"
      />
      {errors.display_name ? (
        <Text style={styles.error}>{errors.display_name}</Text>
      ) : null}
      {errors.form ? <Text style={styles.error}>{errors.form}</Text> : null}
      <Pressable
        testID="register-submit"
        style={styles.button}
        onPress={handleSubmit}
        disabled={isSubmitting}
        accessibilityRole="button"
        accessibilityLabel="登録する"
      >
        {isSubmitting ? (
          <ActivityIndicator color={colors.primaryButtonText} />
        ) : (
          <Text style={styles.buttonLabel}>登録</Text>
        )}
      </Pressable>
      <Link href="/login" style={styles.link}>
        <Text style={styles.link}>ログイン</Text>
      </Link>
    </ScreenBody>
  );
}

const styles = StyleSheet.create({
  heading: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    color: colors.text,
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
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: radius.md,
    backgroundColor: colors.primaryButtonBackground,
  },
  buttonLabel: {
    fontSize: fontSize.base,
    fontWeight: '600',
    color: colors.primaryButtonText,
  },
  link: {
    fontSize: fontSize.sm,
    color: colors.link,
  },
  error: {
    fontSize: fontSize.xxs,
    color: colors.danger,
  },
});
