import { type AndroidSymbol, type SFSymbol, SymbolView } from 'expo-symbols';

import { colors } from '@/theme';

type MapIconProps = {
  ios: SFSymbol;
  android: AndroidSymbol;
  color?: string;
};

export function MapIcon({ ios, android, color = colors.text }: MapIconProps) {
  return (
    <SymbolView
      name={{ ios, android, web: android }}
      tintColor={color}
      size={18}
    />
  );
}
