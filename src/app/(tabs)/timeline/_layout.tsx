import { TopTabs } from 'expo-router/js-top-tabs';

import { colors, fontSize } from '@/theme';

export const unstable_settings = {
  anchor: 'friend',
};

export default function TimelineLayout() {
  return (
    <TopTabs
      screenOptions={{
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.textDisabled,
        tabBarIndicatorStyle: { backgroundColor: colors.text },
        tabBarLabelStyle: {
          fontSize: fontSize.xs,
          fontWeight: '600',
        },
        tabBarStyle: { backgroundColor: colors.surface },
      }}
    >
      <TopTabs.Screen name="friend" options={{ title: '友達' }} />
      <TopTabs.Screen name="public" options={{ title: '一般' }} />
    </TopTabs>
  );
}
