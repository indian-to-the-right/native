import { Tabs } from 'expo-router';
import { type AndroidSymbol, type SFSymbol, SymbolView } from 'expo-symbols';
import type { ColorValue } from 'react-native';

import { colors } from '@/theme';

type TabIconProps = {
  focused: boolean;
  color: ColorValue;
  size: number;
  ios: { default: SFSymbol; selected: SFSymbol };
  android: AndroidSymbol;
};

function TabIcon({ focused, color, size, ios, android }: TabIconProps) {
  return (
    <SymbolView
      name={{
        ios: focused ? ios.selected : ios.default,
        android,
        web: android,
      }}
      tintColor={color}
      size={size}
    />
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerTintColor: colors.text,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textDisabled,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: '地図',
          tabBarIcon: ({ focused, color, size }) => (
            <TabIcon
              focused={focused}
              color={color}
              size={size}
              ios={{ default: 'map', selected: 'map.fill' }}
              android="map"
            />
          ),
        }}
      />
      <Tabs.Screen
        name="timeline"
        options={{
          title: 'タイムライン',
          href: '/timeline/friend',
          tabBarIcon: ({ focused, color, size }) => (
            <TabIcon
              focused={focused}
              color={color}
              size={size}
              ios={{ default: 'person.2', selected: 'person.2.fill' }}
              android="group"
            />
          ),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: 'アカウント',
          tabBarIcon: ({ focused, color, size }) => (
            <TabIcon
              focused={focused}
              color={color}
              size={size}
              ios={{
                default: 'person.crop.circle',
                selected: 'person.crop.circle.fill',
              }}
              android="account_circle"
            />
          ),
        }}
      />
    </Tabs>
  );
}
