import { DefaultTheme } from 'expo-router';

export const colors = {
  background: '#f8fafc',
  surface: '#ffffff',
  border: '#e2e8f0',
  borderStrong: '#cbd5e1',
  text: '#0f172a',
  textMuted: '#475569',
  textSubtle: '#64748b',
  textDisabled: '#94a3b8',
  primary: '#0f172a',
  primaryButtonBackground: '#0f172a',
  primaryButtonText: '#ffffff',
  secondaryButtonBackground: '#ffffff',
  secondaryButtonBorder: '#cbd5e1',
  secondaryButtonText: '#0f172a',
  dangerButtonBackground: '#b91c1c',
  dangerButtonText: '#ffffff',
  tabActive: '#0f172a',
  tabInactive: '#475569',
  tabIndicator: '#0f172a',
  link: '#2563eb',
  danger: '#b91c1c',
  dangerSurface: '#fff7f7',
  dangerBorder: '#fecaca',
  dangerText: '#7f1d1d',
  mapCurrentMarker: '#2563eb',
  mapSelectedMarker: '#dc2626',
  modalOverlay: 'rgba(15, 23, 42, 0.45)',
} as const;

/**
 * 余白設計方針（4pt スケール）:
 * - レイアウト・コンポーネント間の余白（padding / margin / gap / 配置オフセット）は spacing トークンを使う
 * - タップ領域の最小高さ（minHeight: 44 / 48 / 52）や borderWidth・アイコンサイズなどの部品寸法はコンポーネント側の数値で指定する
 */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const radius = {
  sm: 8,
  md: 10,
  lg: 12,
  xl: 14,
  pill: 999,
} as const;

export const fontSize = {
  xl: 24,
  lg: 22,
  md: 18,
  base: 16,
  sm: 15,
  xs: 14,
  xxs: 13,
} as const;

export const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    notification: colors.danger,
  },
};
