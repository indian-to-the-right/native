import { type AndroidSymbol, type SFSymbol, SymbolView } from 'expo-symbols';

type MapIconProps = {
  ios: SFSymbol;
  android: AndroidSymbol;
  color?: string;
};

export function MapIcon({ ios, android, color = '#0f172a' }: MapIconProps) {
  return (
    <SymbolView
      name={{ ios, android, web: android }}
      tintColor={color}
      size={18}
    />
  );
}
