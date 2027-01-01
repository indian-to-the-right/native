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
  link: '#2563eb',
  danger: '#b91c1c',
  dangerSurface: '#fff7f7',
  dangerBorder: '#fecaca',
  dangerText: '#7f1d1d',
  mapCurrentMarker: '#2563eb',
  mapSelectedMarker: '#dc2626',
  modalOverlay: 'rgba(15, 23, 42, 0.45)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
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
