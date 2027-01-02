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
import { validateLoginInput } from '@/auth/validation';
import { ScreenBody } from '@/components/ScreenBody';
import { colors, fontSize, radius, spacing } from '@/theme';

type FormErrors = {
  email?: string;
  password?: string;
  form?: string;
};

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit() {
    const validationErrors = validateLoginInput({ email, password });
    if (validationErrors.email || validationErrors.password) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    setIsSubmitting(true);
    const result = await login({ email: email.trim(), password });
    setIsSubmitting(false);

    if (result.isOk()) {
      router.dismissTo('/account');
      return;
    }

    const error = result.error;
    if (error.reason === 'http') {
      const nextErrors: FormErrors = {};
      for (const issue of error.issues ?? []) {
        if (issue.field === 'email' || issue.field === 'password') {
          nextErrors[issue.field] = issue.message;
        } else {
          nextErrors.form = issue.message;
        }
      }
      if (!nextErrors.email && !nextErrors.password && !nextErrors.form) {
        nextErrors.form = error.retryAfterSeconds
          ? `${error.retryAfterSeconds}秒後に再度お試しください。`
          : error.message;
      }
      setErrors(nextErrors);
      return;
    }
    if (error.reason === 'storageSaveFailed') {
      setErrors({ form: 'ログインに失敗しました。' });
      return;
    }
    setErrors({ form: error.message });
  }

  return (
    <ScreenBody>
      <Text style={styles.heading}>ログイン</Text>
      <TextInput
        testID="login-email"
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
        testID="login-password"
        style={styles.input}
        placeholder="パスワード"
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={() => {
          void handleSubmit();
        }}
        returnKeyType="done"
        secureTextEntry
        autoCapitalize="none"
        accessibilityLabel="パスワード"
      />
      {errors.password ? (
        <Text style={styles.error}>{errors.password}</Text>
      ) : null}
      {errors.form ? <Text style={styles.error}>{errors.form}</Text> : null}
      <Pressable
        testID="login-submit"
        style={styles.button}
        onPress={handleSubmit}
        disabled={isSubmitting}
        accessibilityRole="button"
        accessibilityLabel="ログインする"
      >
        {isSubmitting ? (
          <ActivityIndicator color={colors.primaryButtonText} />
        ) : (
          <Text style={styles.buttonLabel}>ログイン</Text>
        )}
      </Pressable>
      <Link href="/register" style={styles.link}>
        <Text style={styles.link}>新規登録</Text>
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
