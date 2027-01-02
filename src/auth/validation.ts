import type { LoginInput, RegisterInput } from '@/api/generated/types';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HANDLE_PATTERN = /^[a-z0-9_]{3,30}$/;

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

export function validateEmail(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return 'メールアドレスを入力してください。';
  }
  if (trimmed.length > 254 || !EMAIL_PATTERN.test(trimmed)) {
    return '正しいメールアドレスを入力してください。';
  }
  return undefined;
}

export function validatePassword(value: string): string | undefined {
  if (value.length < 12 || value.length > 128) {
    return 'パスワードは12文字以上128文字以下で入力してください。';
  }
  return undefined;
}

export function validateHandle(value: string): string | undefined {
  if (!HANDLE_PATTERN.test(value)) {
    return 'ユーザー名は英小文字・数字・アンダースコアで3〜30文字にしてください。';
  }
  return undefined;
}

export function validateDisplayName(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return '表示名を入力してください。';
  }
  if (trimmed.length > 40) {
    return '表示名は40文字以内で入力してください。';
  }
  return undefined;
}

export function validateLoginInput(input: LoginInput): FieldErrors<LoginInput> {
  const errors: FieldErrors<LoginInput> = {};
  const email = validateEmail(input.email);
  if (email) {
    errors.email = email;
  }
  const passwordError = validatePassword(input.password);
  if (passwordError) {
    errors.password = passwordError; // gitleaks:allow
  }
  return errors;
}

export function validateRegisterInput(
  input: RegisterInput,
): FieldErrors<RegisterInput> {
  const errors: FieldErrors<RegisterInput> = {};
  const email = validateEmail(input.email);
  if (email) {
    errors.email = email;
  }
  const passwordError = validatePassword(input.password);
  if (passwordError) {
    errors.password = passwordError; // gitleaks:allow
  }
  const handle = validateHandle(input.handle);
  if (handle) {
    errors.handle = handle;
  }
  const displayName = validateDisplayName(input.display_name);
  if (displayName) {
    errors.display_name = displayName;
  }
  return errors;
}
