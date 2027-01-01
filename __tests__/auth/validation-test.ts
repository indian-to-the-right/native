import {
  validateDisplayName,
  validateEmail,
  validateHandle,
  validateLoginInput,
  validatePassword,
  validateRegisterInput,
} from '@/auth/validation';

test('登録フォームの入力値を項目ごとに検証する', () => {
  expect(
    validateRegisterInput({
      email: 'umi@example.com',
      password: 'example-only-password', // gitleaks:allow
      handle: 'umi_rider',
      display_name: 'うみ',
    }),
  ).toEqual({}); // gitleaks:allow

  expect(
    validateRegisterInput({
      email: 'bad',
      password: 'short', // gitleaks:allow
      handle: 'Umi Rider',
      display_name: ' ',
    }),
  ).toEqual({
    // gitleaks:allow
    email: '正しいメールアドレスを入力してください。',
    password: 'パスワードは12文字以上128文字以下で入力してください。', // gitleaks:allow
    handle:
      'ユーザー名は英小文字・数字・アンダースコアで3〜30文字にしてください。',
    display_name: '表示名を入力してください。',
  });
});

test('ログインフォームの入力値を検証する', () => {
  expect(
    validateLoginInput({
      email: 'umi@example.com',
      password: 'example-only-password', // gitleaks:allow
    }),
  ).toEqual({}); // gitleaks:allow

  expect(validateLoginInput({ email: '', password: '' })).toEqual({
    // gitleaks:allow
    // gitleaks:allow
    email: 'メールアドレスを入力してください。',
    password: 'パスワードは12文字以上128文字以下で入力してください。', // gitleaks:allow
  });
});

test('個別のバリデーションは境界値を受け入れる', () => {
  expect(validateEmail(`${'a'.repeat(242)}@example.com`)).toBeUndefined();
  expect(validatePassword('a'.repeat(12))).toBeUndefined();
  expect(validatePassword('a'.repeat(128))).toBeUndefined();
  expect(validateHandle('abc')).toBeUndefined();
  expect(validateHandle('a'.repeat(30))).toBeUndefined();
  expect(validateDisplayName('あ'.repeat(40))).toBeUndefined();
  expect(validateDisplayName('あ'.repeat(41))).toBe(
    '表示名は40文字以内で入力してください。',
  );
  expect(validateDisplayName('   ')).toBe('表示名を入力してください。');
});
