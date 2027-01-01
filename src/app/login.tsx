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
          <ActivityIndicator color="#ffffff" />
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
    fontSize: 24,
    fontWeight: '700',
    color: '#0f172a',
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
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    borderRadius: 10,
    backgroundColor: '#0f172a',
  },
  buttonLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  link: {
    fontSize: 15,
    color: '#2563eb',
  },
  error: {
    fontSize: 13,
    color: '#b91c1c',
  },
});
