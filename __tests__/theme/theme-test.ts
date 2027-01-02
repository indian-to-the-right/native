import { colors, spacing } from '@/theme';

function relativeLuminance(hex: string): number {
  const normalized = hex.replace('#', '');
  const r = Number.parseInt(normalized.slice(0, 2), 16) / 255;
  const g = Number.parseInt(normalized.slice(2, 4), 16) / 255;
  const b = Number.parseInt(normalized.slice(4, 6), 16) / 255;
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function contrastRatio(foreground: string, background: string): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('theme tokens', () => {
  test('未選択タブは選択中・無効状態と区別され、WCAG AA (4.5:1) を満たす', () => {
    expect(colors.tabInactive).not.toBe(colors.tabActive);
    expect(colors.tabInactive).not.toBe(colors.textDisabled);
    expect(
      contrastRatio(colors.tabActive, colors.surface),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(colors.tabInactive, colors.surface),
    ).toBeGreaterThanOrEqual(4.5);
  });

  test('テキスト・リンク・ボタンの色は背景に対して WCAG AA (4.5:1) を満たす', () => {
    const pairs: [string, string][] = [
      [colors.text, colors.surface],
      [colors.text, colors.background],
      [colors.textMuted, colors.surface],
      [colors.textSubtle, colors.surface],
      [colors.link, colors.surface],
      [colors.danger, colors.surface],
      [colors.dangerText, colors.dangerSurface],
      [colors.primaryButtonText, colors.primaryButtonBackground],
      [colors.secondaryButtonText, colors.secondaryButtonBackground],
      [colors.dangerButtonText, colors.dangerButtonBackground],
    ];

    for (const [fg, bg] of pairs) {
      expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('spacing トークンは 4pt スケールで単調増加している', () => {
    const values = Object.values(spacing);
    for (const value of values) {
      expect(value % 4).toBe(0);
    }
    for (let i = 1; i < values.length; i += 1) {
      expect(values[i]).toBeGreaterThan(values[i - 1]);
    }
  });
});
